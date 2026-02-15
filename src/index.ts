#!/usr/bin/env node
import { loadConfig, ConfigError, Config } from './config';

interface CliOptions {
  configPath?: string;
  dryRun?: boolean;
  help: boolean;
}

const USAGE = `Usage: screenshotsorter [options]

Options:
  -c, --config <path>  Path to JSON config (default: ~/.screenshotsorter.json)
  -n, --dry-run        Preview renames without moving any files
  -h, --help           Show this help message
`;

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { help: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '-c':
      case '--config': {
        const value = argv[i + 1];
        if (!value || value.startsWith('-')) {
          throw new Error(`${arg} requires a path argument`);
        }
        options.configPath = value;
        i++;
        break;
      }
      case '-n':
      case '--dry-run':
        options.dryRun = true;
        break;
      case '-h':
      case '--help':
        options.help = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}

function describeConfig(config: Config): string {
  const lines = [
    `  watching:   ${config.watchDir}`,
    `  output:     ${config.outputDir}`,
    `  extensions: ${config.extensions.join(', ')}`,
    `  dry run:    ${config.dryRun ? 'yes' : 'no'}`,
    `  rules:      ${config.rules.length}`,
  ];
  for (const rule of config.rules) {
    lines.push(`    [${rule.keywords.join(', ')}] -> ${rule.destination}`);
  }
  return lines.join('\n');
}

async function main(): Promise<void> {
  let options: CliOptions;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${(err as Error).message}\n`);
    console.error(USAGE);
    process.exit(1);
  }

  if (options.help) {
    console.log(USAGE);
    return;
  }

  const config = await loadConfig(options.configPath);
  if (options.dryRun !== undefined) {
    config.dryRun = options.dryRun;
  }

  console.log('screenshotsorter starting with config:');
  console.log(describeConfig(config));
}

main().catch((err) => {
  if (err instanceof ConfigError) {
    console.error(`Config error: ${err.message}`);
  } else {
    console.error(err);
  }
  process.exit(1);
});
