#!/usr/bin/env node
/**
 * screenshotsorter
 *
 * Watches a folder for new screenshots and handles each one in four steps:
 * 1. Runs local OCR on the image.
 * 2. Builds a descriptive kebab-case file name from the detected text.
 * 3. Picks a subfolder from keyword routing rules.
 * 4. Moves the file into <outputDir>/[ruleFolder]/YYYY/MM.
 */
import { promises as fs, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import chokidar from 'chokidar';
import { createWorker, type Worker } from 'tesseract.js';

interface RoutingRule {
	keywords: string[];
	folder: string;
}

interface Config {
	watchDir: string;
	outputDir: string;
	extensions: string[];
	namePattern: string;
	maxWords: number;
	language: string;
	rules: RoutingRule[];
}

interface CliOptions {
	configPath?: string;
	watchDir?: string;
	dryRun: boolean;
	once: boolean;
}

const DEFAULT_CONFIG_FILE = 'screenshotsorter.config.json';

const DEFAULT_CONFIG: Config = {
	watchDir: '~/Desktop',
	outputDir: '~/Pictures/Screenshots',
	extensions: ['.png', '.jpg', '.jpeg'],
	namePattern: '^(Screenshot|Screen Shot)',
	maxWords: 6,
	language: 'eng',
	rules: [],
};

/** Common filler words that make poor file names. */
const STOP_WORDS = new Set([
	'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can', 'had', 'her',
	'was', 'one', 'our', 'out', 'has', 'have', 'his', 'how', 'its', 'may', 'new', 'now',
	'see', 'way', 'who', 'did', 'get', 'got', 'let', 'say', 'she', 'too', 'use', 'with',
	'this', 'that', 'from', 'they', 'will', 'would', 'there', 'their', 'what', 'about',
	'which', 'when', 'your', 'into', 'than', 'then', 'them', 'these', 'some', 'were',
	'been', 'more', 'also', 'just', 'only', 'other', 'http', 'https', 'www', 'com',
]);

const HELP_TEXT = `Usage: screenshotsorter [options]

Options:
  -c, --config <path>  Path to JSON config (default: ./${DEFAULT_CONFIG_FILE} if present)
  -w, --watch <dir>    Folder to watch (overrides config.watchDir)
  -n, --dry-run        Preview renames without moving files
      --once           Process existing screenshots and exit instead of watching
  -h, --help           Show this help
`;

function expandHome(p: string): string {
	return p === '~' || p.startsWith('~/') ? path.join(os.homedir(), p.slice(1)) : p;
}

function parseArgs(argv: string[]): CliOptions {
	const opts: CliOptions = { dryRun: false, once: false };
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		switch (arg) {
			case '-n':
			case '--dry-run':
				opts.dryRun = true;
				break;
			case '--once':
				opts.once = true;
				break;
			case '-c':
			case '--config':
				opts.configPath = requireValue(argv, ++i, arg);
				break;
			case '-w':
			case '--watch':
				opts.watchDir = requireValue(argv, ++i, arg);
				break;
			case '-h':
			case '--help':
				process.stdout.write(HELP_TEXT);
				process.exit(0);
				break;
			default:
				throw new Error(`Unknown argument: ${arg}\n\n${HELP_TEXT}`);
		}
	}
	return opts;
}

function requireValue(argv: string[], index: number, flag: string): string {
	const value = argv[index];
	if (!value || value.startsWith('-')) {
		throw new Error(`Option ${flag} requires a value`);
	}
	return value;
}

/** Merges defaults, the JSON config file, and CLI overrides, then normalizes paths. */
async function loadConfig(opts: CliOptions): Promise<Config> {
	let fileConfig: Partial<Config> = {};
	const configPath = opts.configPath ?? (existsSync(DEFAULT_CONFIG_FILE) ? DEFAULT_CONFIG_FILE : undefined);

	if (configPath) {
		const raw = await fs.readFile(expandHome(configPath), 'utf8');
		fileConfig = JSON.parse(raw) as Partial<Config>;
	}

	const config: Config = { ...DEFAULT_CONFIG, ...fileConfig };
	if (opts.watchDir) config.watchDir = opts.watchDir;

	config.watchDir = path.resolve(expandHome(config.watchDir));
	config.outputDir = path.resolve(expandHome(config.outputDir));
	config.extensions = config.extensions.map((e) => e.toLowerCase());
	return config;
}

/**
 * Turns raw OCR output into a short kebab-case slug.
 * It drops stop words, pure numbers, and likely OCR noise (words with no vowels).
 */
export function toKebabSlug(text: string, maxWords: number): string {
	const words = text
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.split(/[^a-z0-9]+/)
		.filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w) && /[aeiouy]/.test(w));

	const slug = [...new Set(words)].slice(0, maxWords).join('-').slice(0, 80).replace(/-+$/, '');
	return slug || 'screenshot';
}

/** Returns the first rule with a keyword that appears in the OCR text. */
export function matchRule(text: string, rules: RoutingRule[]): RoutingRule | undefined {
	const haystack = text.toLowerCase().replace(/\s+/g, ' ');
	return rules.find((rule) => rule.keywords.some((k) => haystack.includes(k.toLowerCase())));
}

/** Uses the date in the file name when present, otherwise the file timestamps. */
async function resolveDate(filePath: string): Promise<Date> {
	const match = /(\d{4})-(\d{2})-(\d{2})/.exec(path.basename(filePath));
	if (match) {
		return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
	}
	const stat = await fs.stat(filePath);
	return stat.birthtimeMs > 0 ? stat.birthtime : stat.mtime;
}

/** Moves a file, falling back to copy + delete when crossing devices. */
async function moveFile(src: string, dest: string): Promise<void> {
	await fs.mkdir(path.dirname(dest), { recursive: true });
	try {
		await fs.rename(src, dest);
	} catch (err) {
		if ((err as NodeJS.ErrnoException).code !== 'EXDEV') throw err;
		await fs.copyFile(src, dest);
		await fs.unlink(src);
	}
}

class ScreenshotSorter {
	private queue: Promise<void> = Promise.resolve();
	/** Destinations claimed this session, so dry runs also avoid collisions. */
	private reserved = new Set<string>();
	private namePattern: RegExp;

	constructor(
		private readonly config: Config,
		private readonly worker: Worker,
		private readonly dryRun: boolean,
	) {
		this.namePattern = new RegExp(config.namePattern, 'i');
	}

	isScreenshot(filePath: string): boolean {
		const ext = path.extname(filePath).toLowerCase();
		return this.config.extensions.includes(ext) && this.namePattern.test(path.basename(filePath));
	}

	/** Processes files one at a time so a single OCR worker can be shared. */
	enqueue(filePath: string): Promise<void> {
		if (!this.isScreenshot(filePath)) return this.queue;
		this.queue = this.queue
			.then(() => this.process(filePath))
			.catch((err: unknown) => {
				console.error(`[error] ${path.basename(filePath)}: ${(err as Error).message}`);
			});
		return this.queue;
	}

	idle(): Promise<void> {
		return this.queue;
	}

	private async process(filePath: string): Promise<void> {
		if (!existsSync(filePath)) return;

		const { data } = await this.worker.recognize(filePath);
		const slug = toKebabSlug(data.text, this.config.maxWords);
		const rule = matchRule(data.text, this.config.rules);
		const date = await resolveDate(filePath);

		const yyyy = String(date.getFullYear());
		const mm = String(date.getMonth() + 1).padStart(2, '0');
		const destDir = path.join(this.config.outputDir, rule?.folder ?? '', yyyy, mm);
		const dest = this.uniqueDestination(destDir, slug, path.extname(filePath).toLowerCase());

		const label = this.dryRun ? '[dry-run]' : '[move]';
		console.log(`${label} ${path.basename(filePath)} -> ${path.relative(this.config.outputDir, dest)}`);

		if (!this.dryRun) await moveFile(filePath, dest);
	}

	/** Adds -2, -3, ... to the name until it is free on disk and in this session. */
	private uniqueDestination(dir: string, base: string, ext: string): string {
		for (let n = 1; ; n++) {
			const candidate = path.join(dir, n === 1 ? `${base}${ext}` : `${base}-${n}${ext}`);
			if (!this.reserved.has(candidate) && !existsSync(candidate)) {
				this.reserved.add(candidate);
				return candidate;
			}
		}
	}
}

async function main(): Promise<void> {
	const opts = parseArgs(process.argv.slice(2));
	const config = await loadConfig(opts);

	if (!existsSync(config.watchDir)) {
		throw new Error(`Watch folder does not exist: ${config.watchDir}`);
	}

	console.log(`Loading OCR engine (${config.language})...`);
	const worker = await createWorker(config.language);
	const sorter = new ScreenshotSorter(config, worker, opts.dryRun);

	if (opts.once) {
		const entries = await fs.readdir(config.watchDir);
		for (const entry of entries) {
			void sorter.enqueue(path.join(config.watchDir, entry));
		}
		await sorter.idle();
		await worker.terminate();
		return;
	}

	const watcher = chokidar.watch(config.watchDir, {
		depth: 0,
		ignoreInitial: true,
		// Wait until the OS has finished writing the screenshot to disk.
		awaitWriteFinish: { stabilityThreshold: 1500, pollInterval: 200 },
	});

	watcher.on('add', (filePath) => void sorter.enqueue(filePath));
	watcher.on('error', (err) => console.error(`[watch] ${String(err)}`));
	console.log(`Watching ${config.watchDir}${opts.dryRun ? ' (dry run)' : ''}. Press Ctrl+C to stop.`);

	const shutdown = async (): Promise<void> => {
		console.log('\nShutting down...');
		await watcher.close();
		await sorter.idle();
		await worker.terminate();
		process.exit(0);
	};
	process.on('SIGINT', () => void shutdown());
	process.on('SIGTERM', () => void shutdown());
}

main().catch((err: unknown) => {
	console.error((err as Error).message);
	process.exit(1);
});
