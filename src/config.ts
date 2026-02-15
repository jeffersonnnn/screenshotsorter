import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface RoutingRule {
  /** Case-insensitive keywords; a rule matches if any keyword appears in the OCR text. */
  keywords: string[];
  /** Destination folder, relative to outputDir unless absolute. */
  destination: string;
}

export interface Config {
  watchDir: string;
  outputDir: string;
  extensions: string[];
  dryRun: boolean;
  rules: RoutingRule[];
}

export const DEFAULT_CONFIG_PATH = path.join(
  os.homedir(),
  '.screenshotsorter.json'
);

export const DEFAULT_CONFIG: Config = {
  watchDir: path.join(os.homedir(), 'Desktop'),
  outputDir: path.join(os.homedir(), 'Pictures', 'Screenshots'),
  extensions: ['.png', '.jpg', '.jpeg'],
  dryRun: false,
  rules: [],
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

function expandHome(p: string): string {
  if (p === '~') return os.homedir();
  if (p.startsWith('~/') || p.startsWith('~\\')) {
    return path.join(os.homedir(), p.slice(2));
  }
  return p;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function validateRules(value: unknown): RoutingRule[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new ConfigError('"rules" must be an array');
  }

  return value.map((raw, index) => {
    if (typeof raw !== 'object' || raw === null) {
      throw new ConfigError(`rules[${index}] must be an object`);
    }
    const rule = raw as Record<string, unknown>;
    if (!isStringArray(rule.keywords) || rule.keywords.length === 0) {
      throw new ConfigError(
        `rules[${index}].keywords must be a non-empty array of strings`
      );
    }
    if (typeof rule.destination !== 'string' || rule.destination.trim() === '') {
      throw new ConfigError(
        `rules[${index}].destination must be a non-empty string`
      );
    }
    return {
      keywords: rule.keywords.map((k) => k.toLowerCase().trim()).filter(Boolean),
      destination: expandHome(rule.destination.trim()),
    };
  });
}

function normalizeExtensions(exts: string[]): string[] {
  return exts.map((e) => {
    const lower = e.toLowerCase().trim();
    return lower.startsWith('.') ? lower : `.${lower}`;
  });
}

export function parseConfig(raw: unknown): Config {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ConfigError('Config root must be a JSON object');
  }
  const obj = raw as Record<string, unknown>;

  const pickString = (key: keyof Config, fallback: string): string => {
    const v = obj[key];
    if (v === undefined) return fallback;
    if (typeof v !== 'string') {
      throw new ConfigError(`"${key}" must be a string`);
    }
    return expandHome(v);
  };

  let extensions = DEFAULT_CONFIG.extensions;
  if (obj.extensions !== undefined) {
    if (!isStringArray(obj.extensions)) {
      throw new ConfigError('"extensions" must be an array of strings');
    }
    extensions = normalizeExtensions(obj.extensions);
  }

  if (obj.dryRun !== undefined && typeof obj.dryRun !== 'boolean') {
    throw new ConfigError('"dryRun" must be a boolean');
  }

  return {
    watchDir: path.resolve(pickString('watchDir', DEFAULT_CONFIG.watchDir)),
    outputDir: path.resolve(pickString('outputDir', DEFAULT_CONFIG.outputDir)),
    extensions,
    dryRun: (obj.dryRun as boolean | undefined) ?? DEFAULT_CONFIG.dryRun,
    rules: validateRules(obj.rules),
  };
}

/**
 * Load config from disk. If the file is missing and no explicit path was
 * given, defaults are returned so the tool works out of the box.
 */
export async function loadConfig(configPath?: string): Promise<Config> {
  const target = path.resolve(expandHome(configPath ?? DEFAULT_CONFIG_PATH));

  let contents: string;
  try {
    contents = await fs.readFile(target, 'utf8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' && configPath === undefined) {
      return { ...DEFAULT_CONFIG, rules: [] };
    }
    throw new ConfigError(`Unable to read config at ${target}: ${(err as Error).message}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch (err) {
    throw new ConfigError(`Invalid JSON in ${target}: ${(err as Error).message}`);
  }

  return parseConfig(parsed);
}
