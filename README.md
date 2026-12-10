# screenshotsorter

A small CLI that watches your screenshot folder, reads each new image with local OCR, gives it a descriptive kebab-case filename, and files it into dated `YYYY/MM` folders. Nothing leaves your machine. OCR runs locally through tesseract.js.

```
~/Desktop/Screenshot 2024-03-14 at 09.12.44.png
  -> ~/Pictures/Screenshots/2024/03/invoice-acme-corp-march.png
```

## Features

- **Folder watching.** Uses chokidar to pick up new screenshots. Files are only processed once they stop changing (see `settle`).
- **Local OCR naming.** tesseract.js extracts visible text. The most meaningful keywords become a kebab-case filename.
- **Dated folders.** Files move into `YYYY/MM`. The date comes from the screenshot's own timestamp when it can be parsed, and from file metadata otherwise.
- **Collision-safe moves.** Existing files are never overwritten. A numeric suffix is appended instead (`report-2.png`).
- **Keyword routing.** JSON rules send matching screenshots to dedicated folders, so a screenshot containing `invoice` can go to `receipts/`.
- **Dry run.** Prints a preview of every rename without touching the disk.
- **Duplicate detection.** Byte-identical screenshots are skipped.
- **Journal and undo.** Every move is recorded, so a run can be reverted.
- **Backfill.** Sorts screenshots that already exist in the watched folder.

## Requirements

- Node.js 18+ (see `.nvmrc`)
- The first run downloads the tesseract language data (about 10 MB). After that it is cached.

## Installation

```bash
npm install
npm run build
npm link   # optional: exposes the `screenshotsorter` command globally
```

## Quick start

```bash
cp screenshotsorter.config.example.json screenshotsorter.config.json
# edit watchDir / outputDir to taste

screenshotsorter --dry-run     # preview what would happen
screenshotsorter               # start watching
screenshotsorter backfill      # sort screenshots already in the folder
screenshotsorter undo          # revert the most recent run
```

## Configuration

A minimal config:

```json
{
  "watchDir": "~/Desktop",
  "outputDir": "~/Pictures/Screenshots",
  "language": "eng",
  "maxNameWords": 6,
  "rules": [
    { "keywords": ["invoice", "receipt"], "folder": "receipts" },
    { "keywords": ["error", "exception"], "folder": "bugs" }
  ]
}
```

The full set of options is in [docs/configuration.md](docs/configuration.md). Rule matching and precedence are covered in [docs/routing-rules.md](docs/routing-rules.md).

## Documentation

| Topic | File |
| --- | --- |
| CLI commands and flags | [docs/cli.md](docs/cli.md) |
| Configuration reference | [docs/configuration.md](docs/configuration.md) |
| Routing rules | [docs/routing-rules.md](docs/routing-rules.md) |
| How a file moves through the pipeline | [docs/pipeline.md](docs/pipeline.md) |
| Troubleshooting | [docs/troubleshooting.md](docs/troubleshooting.md) |

## Development

```bash
npm run dev      # run from source with ts-node
npm test         # vitest
npm run lint     # eslint
npm run format   # prettier
```

The source modules each handle one stage:

- `watcher` / `settle`: detect new files and wait until they are fully written
- `detect` / `dedupe`: recognise screenshots and skip duplicates
- `ocr` / `keywords` / `naming`: extract text and build a filename
- `timestamp` / `paths` / `router`: decide the destination
- `mover` / `journal` / `undo`: perform moves and make them reversible
- `preview` / `summary` / `format` / `logger`: output

## License

MIT
