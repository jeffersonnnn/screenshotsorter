/**
 * Minimal, dependency-free argument parsing for the screenshotsorter CLI.
 * Kept separate from index.ts so the entrypoint only handles startup.
 */

export interface CliOptions {
  configPath: string | null;
  watchDir: string | null;
  dryRun: boolean;
  once: boolean;
  verbose: boolean;
  help: boolean;
}

export class CliError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CliError';
  }
}

export const HELP_TEXT = `Usage: screenshotsorter [options]

Options:
  -c, --config <path>   Path to a screenshotsorter JSON config file
  -w, --watch <dir>     Folder to watch (overrides config)
  -n, --dry-run         Preview renames without moving files
      --once            Process existing files and exit instead of watching
  -v, --verbose         Enable debug logging
  -h, --help            Show this help message
`;

function takeValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (value === undefined || value.startsWith('-')) {
    throw new CliError(`Option ${flag} requires a value`);
  }
  return value;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    configPath: null,
    watchDir: null,
    dryRun: false,
    once: false,
    verbose: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i];
    const eq = raw.indexOf('=');
    const flag = raw.startsWith('--') && eq !== -1 ? raw.slice(0, eq) : raw;
    const inline = raw.startsWith('--') && eq !== -1 ? raw.slice(eq + 1) : undefined;

    switch (flag) {
      case '-c':
      case '--config':
        options.configPath = inline ?? takeValue(argv, i++, flag);
        break;
      case '-w':
      case '--watch':
        options.watchDir = inline ?? takeValue(argv, i++, flag);
        break;
      case '-n':
      case '--dry-run':
        options.dryRun = true;
        break;
      case '--once':
        options.once = true;
        break;
      case '-v':
      case '--verbose':
        options.verbose = true;
        break;
      case '-h':
      case '--help':
        options.help = true;
        break;
      default:
        throw new CliError(`Unknown option: ${raw}`);
    }
  }

  return options;
}
