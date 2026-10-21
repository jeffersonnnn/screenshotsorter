# screenshotsorter

A CLI script that automatically renames and files desktop screenshots into
dated folders based on their visible content.

## Features

- Watches a configurable folder for new screenshot files using chokidar
- Runs local OCR via tesseract.js to generate descriptive kebab-case filenames
- Moves files into `YYYY/MM` directory structures with collision-safe naming
- Dry-run mode that previews renames before applying them
- Simple JSON config for keyword-based routing rules (e.g. `invoice` goes to `receipts`)
- Undo recent moves from the journal
- Backfill existing screenshots in one pass

## Requirements

- Node.js (see `.nvmrc`)

## Install

```sh
npm install
npm run build
```

## Quick start

```sh
cp screenshotsorter.config.example.json screenshotsorter.config.json
# edit watchDir and archiveDir
npx screenshotsorter watch --dry-run
```

Once the preview looks right, drop `--dry-run` to start moving files.

## Documentation

- [CLI reference](docs/cli.md) - commands, flags and exit codes
- [Configuration](docs/configuration.md) - every config option and its default
- [Routing rules](docs/routing-rules.md) - sending files to folders by keyword
- [Processing pipeline](docs/pipeline.md) - what happens to each file, stage by stage

## Development

```sh
npm test        # vitest
npm run lint    # eslint
npm run format  # prettier
```

## License

MIT
