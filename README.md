# screenshotsorter

A small CLI that watches your screenshot folder, reads each new image with local OCR, and files it into a dated folder with a descriptive name.

```
~/Desktop/Screenshot 2024-03-14 at 09.12.44.png
  -> ~/Pictures/Screenshots/2024/03/acme-invoice-total-due.png
```

Everything runs locally. No image or extracted text leaves your machine.

## Requirements

- Node.js (see `.nvmrc` for the tested version)
- About 30 MB of disk space for the tesseract language data. It is downloaded on first run and cached afterwards.

## Installation

```sh
npm install
npm run build
npm link   # optional: exposes the `screenshotsorter` command globally
```

## Quick start

```sh
cp screenshotsorter.config.example.json screenshotsorter.config.json
# edit watchDir / outputDir to taste
screenshotsorter --dry-run
```

In dry-run mode nothing is moved. Each planned rename is printed, and the command exits once the existing backlog has been previewed. Drop `--dry-run` to start sorting for real.

## Commands

| Command | Description |
| --- | --- |
| `screenshotsorter` | Watch `watchDir` and sort new screenshots as they appear. |
| `screenshotsorter backfill` | Sort screenshots that already exist in `watchDir`, then exit. |
| `screenshotsorter undo [n]` | Revert the last `n` moves (default `1`) using the journal. |

### Common flags

| Flag | Description |
| --- | --- |
| `--config <path>` | Use a config file other than `./screenshotsorter.config.json`. |
| `--dry-run` | Show the planned renames without touching the filesystem. |
| `--verbose` | Log OCR output and routing decisions. |
| `--quiet` | Only log errors and the final summary. |

## How a file is processed

1. **Detect**: chokidar reports a new file. Only names that match the screenshot patterns are considered (`detect.ts`). This covers macOS, Windows Snipping Tool, GNOME and Flameshot defaults.
2. **Settle**: the file is ignored until its size stops changing. This avoids reading half-written PNGs (`settle.ts`).
3. **Dedupe**: the file's content hash is compared against recently processed files, so duplicate captures are skipped (`dedupe.ts`).
4. **OCR**: tesseract.js extracts the visible text (`ocr.ts`).
5. **Name**: stop words and noise are removed. The strongest keywords become a kebab-case filename of at most `maxWords` words (`keywords.ts`, `naming.ts`). If no usable text is found, the name falls back to `screenshot-HHmmss`.
6. **Route**: routing rules may send the file to a sub-folder (`router.ts`).
7. **Date**: the capture time is taken from the original filename when possible. Otherwise the file's mtime is used (`timestamp.ts`). The file is then placed under `YYYY/MM`.
8. **Move**: if the target name already exists, `-2`, `-3` and so on are appended (`mover.ts`). Each move is written to the journal (`journal.ts`).

## Configuration

All keys are optional except `watchDir` and `outputDir`.

```json
{
  "watchDir": "~/Desktop",
  "outputDir": "~/Pictures/Screenshots",
  "language": "eng",
  "maxWords": 6,
  "settleMs": 750,
  "journalPath": "~/.screenshotsorter/journal.jsonl",
  "rules": [
    { "keywords": ["invoice", "receipt", "order total"], "folder": "receipts" },
    { "keywords": ["error", "exception", "stack trace"], "folder": "bugs" }
  ]
}
```

| Key | Default | Description |
| --- | --- | --- |
| `watchDir` | none | Folder where your OS saves screenshots. `~` is expanded. |
| `outputDir` | none | Root folder for sorted screenshots. |
| `language` | `"eng"` | Tesseract language code(s), e.g. `"eng+deu"`. |
| `maxWords` | `6` | Maximum number of words in a generated filename. |
| `settleMs` | `750` | How long a file's size must stay unchanged before it is processed. |
| `journalPath` | `~/.screenshotsorter/journal.jsonl` | Where moves are recorded for `undo`. |
| `rules` | `[]` | Keyword-based routing rules. See [docs/routing-rules.md](docs/routing-rules.md). |

## Undo

Every real move (not dry-run) is appended to the journal as one JSON line. `screenshotsorter undo` reads the journal from the end and moves files back to their original location. A file is skipped, with a warning, in two cases:

- it has since been moved or deleted
- something now occupies its original path

## Development

```sh
npm run lint
npm test          # vitest
npm run test:watch
```

Tests use temporary directories and never touch your real screenshot folder. The OCR step is stubbed out in unit tests.

## License

MIT
