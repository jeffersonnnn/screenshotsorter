# screenshotsorter

A CLI script that automatically renames and files desktop screenshots into
dated folders based on their visible content.

## Features

- Watches a configurable folder for new screenshot files using chokidar
- Runs local OCR via tesseract.js to generate descriptive kebab-case filenames
- Moves files into `YYYY/MM` directory structures with collision-safe naming
- Dry-run mode that previews renames before applying them
- Keyword-based routing rules, e.g. `invoice` goes to the `receipts` folder
- Journal-backed `undo` for reverting recent moves
- `backfill` command for sorting screenshots that already exist

## Requirements

- Node.js (see `.nvmrc`)

OCR runs entirely on your machine; no images leave your computer.

## Installation

```sh
npm install
npm run build
npm link
```

## Quick start

```sh
cp screenshotsorter.config.example.json screenshotsorter.config.json
# edit watchDir / outputDir / rules
screenshotsorter --dry-run
screenshotsorter
```

## Documentation

- [CLI usage](docs/cli.md) - commands, flags, and exit codes
- [Configuration reference](docs/configuration.md) - every config key and its default
- [Routing rules](docs/routing-rules.md) - how keyword rules are matched

## Development

```sh
npm run lint
npm test
```

Tests use vitest and live in `test/`.

## License

MIT
