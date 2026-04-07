/**
 * Minimal console logger shared across the CLI. Keeps output consistent
 * and makes dry-run previews visually distinct from real operations.
 */

export interface LoggerOptions {
  verbose?: boolean;
  dryRun?: boolean;
  /** Override output streams, mainly for tests. */
  stdout?: NodeJS.WritableStream;
  stderr?: NodeJS.WritableStream;
}

export interface Logger {
  info(message: string): void;
  warn(message: string): void;
  error(message: string, err?: unknown): void;
  debug(message: string): void;
  /** Report a planned or completed move from one path to another. */
  move(from: string, to: string): void;
  readonly dryRun: boolean;
}

function timestamp(): string {
  return new Date().toISOString().slice(11, 19);
}

function formatError(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const verbose = options.verbose ?? false;
  const dryRun = options.dryRun ?? false;
  const out = options.stdout ?? process.stdout;
  const errOut = options.stderr ?? process.stderr;

  const write = (stream: NodeJS.WritableStream, level: string, message: string): void => {
    stream.write(`[${timestamp()}] ${level.padEnd(5)} ${message}\n`);
  };

  return {
    dryRun,
    info(message) {
      write(out, 'INFO', message);
    },
    warn(message) {
      write(errOut, 'WARN', message);
    },
    error(message, err) {
      const suffix = err === undefined ? '' : `: ${formatError(err)}`;
      write(errOut, 'ERROR', `${message}${suffix}`);
      if (verbose && err instanceof Error && err.stack) {
        errOut.write(`${err.stack}\n`);
      }
    },
    debug(message) {
      if (verbose) {
        write(out, 'DEBUG', message);
      }
    },
    move(from, to) {
      const label = dryRun ? 'PLAN' : 'MOVE';
      write(out, label, `${from} -> ${to}`);
    },
  };
}
