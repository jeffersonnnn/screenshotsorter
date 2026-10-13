import { format } from 'node:util';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

export interface LogStream {
  write(chunk: string): unknown;
  isTTY?: boolean;
}

export interface LoggerOptions {
  level?: LogLevel;
  /** Force color on or off. When omitted, color is detected from env and TTY. */
  color?: boolean;
  /** Prefix each line with a HH:MM:SS timestamp. */
  timestamps?: boolean;
  stdout?: LogStream;
  stderr?: LogStream;
  env?: NodeJS.ProcessEnv;
}

export interface Logger {
  readonly level: LogLevel;
  setLevel(level: LogLevel): void;
  isEnabled(level: LogLevel): boolean;
  debug(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
  success(...args: unknown[]): void;
}

const ANSI = {
  reset: '\x1b[0m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
} as const;

type Tone = keyof Omit<typeof ANSI, 'reset'>;

export function isLogLevel(value: unknown): value is LogLevel {
  return typeof value === 'string' && value in LEVEL_ORDER;
}

/**
 * Decide whether ANSI colors should be emitted for a stream.
 * Follows the https://no-color.org convention and honours FORCE_COLOR.
 */
export function shouldUseColor(stream: LogStream, env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== '') return false;
  if (env.FORCE_COLOR !== undefined && env.FORCE_COLOR !== '0') return true;
  return Boolean(stream.isTTY);
}

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

function clock(date: Date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const env = options.env ?? process.env;
  const timestamps = options.timestamps ?? false;
  let level: LogLevel = options.level ?? 'info';

  const colorOut = options.color ?? shouldUseColor(stdout, env);
  const colorErr = options.color ?? shouldUseColor(stderr, env);

  const paint = (enabled: boolean, tone: Tone, text: string): string =>
    enabled ? `${ANSI[tone]}${text}${ANSI.reset}` : text;

  const isEnabled = (target: LogLevel): boolean =>
    target !== 'silent' && LEVEL_ORDER[target] >= LEVEL_ORDER[level];

  const emit = (
    target: Exclude<LogLevel, 'silent'>,
    stream: LogStream,
    useColor: boolean,
    tag: string,
    tone: Tone,
    args: unknown[],
  ): void => {
    if (!isEnabled(target)) return;
    const body = format(...args);
    const prefix = [
      timestamps ? paint(useColor, 'dim', clock()) : '',
      tag ? paint(useColor, tone, tag) : '',
    ]
      .filter(Boolean)
      .join(' ');
    const text = target === 'debug' ? paint(useColor, 'dim', body) : body;
    stream.write(prefix ? `${prefix} ${text}\n` : `${text}\n`);
  };

  return {
    get level() {
      return level;
    },
    setLevel(next: LogLevel) {
      level = next;
    },
    isEnabled,
    debug: (...args) => emit('debug', stderr, colorErr, 'debug', 'dim', args),
    info: (...args) => emit('info', stdout, colorOut, '', 'cyan', args),
    warn: (...args) => emit('warn', stderr, colorErr, 'warn', 'yellow', args),
    error: (...args) => emit('error', stderr, colorErr, 'error', 'red', args),
    success: (...args) => emit('info', stdout, colorOut, '\u2713', 'green', args),
  };
}

export const logger: Logger = createLogger({
  level: isLogLevel(process.env.SCREENSHOTSORTER_LOG_LEVEL)
    ? process.env.SCREENSHOTSORTER_LOG_LEVEL
    : 'info',
});

export function setVerbose(verbose: boolean): void {
  logger.setLevel(verbose ? 'debug' : 'info');
}
