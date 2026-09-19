# screenshotsorter

A small CLI that watches your screenshot folder, reads each new image with local OCR, gives it a descriptive kebab-case filename, and files it into a dated `YYYY/MM` folder.

All processing happens on your machine. Screenshots are never uploaded anywhere.

```
~/Desktop/Screenshot 2024-03-14 at 09.41.22.png
  -> ~/Pictures/Screenshots/2024/03/invoice-acme-corp-march.png
```

## Features

- **Folder watching.** Uses [chokidar](https://github.com/paulmillr/chokidar) to pick up new screenshots as they appear. Files are only processed once their size has stopped changing, so partially written images are left alone.
- **Local OCR naming.** [tesseract.js](https://github.com/naptha/tesseract.js) pulls the visible text out of each image, and the most meaningful words become the filename.
- **Dated folders.** Files are moved into `YYYY/MM` directories. If a name is already taken, a numeric suffix is added (`-2`, `-3`, ...), so nothing is overwritten.
- **Keyword routing.** A JSON config maps keywords to destination folders. For example, screenshots containing "invoice" can go to `receipts/`.
- **Dry run.** Preview every rename and move before anything touches the disk.
- **Duplicate detection.** Identical screenshots are found by content hash and skipped instead of being filed twice.
- **Undo.** Every move is recorded in a journal, and the last run can be rolled back.
- **Backfill.** Process screenshots that were already in the folder before the watcher started.

## Requirements

- Node.js 18 or later (see `.nvmrc`)
- About 30 MB of free disk space for the Tesseract language data, which is downloaded on first run

## Installation

```bash
git clone https://github.com/your-name/screenshotsorter.git
cd screenshotsorter
npm install
npm run build
npm link   # optional: puts `screenshotsorter` on your PATH
```

## Quick start

1. Copy the example config and edit the paths:

   ```bash
   cp screenshotsorter.config.example.json screenshotsorter.config.json
   ```

2. Preview what would happen to the screenshots already in the folder:

   ```bash
   screenshotsorter backfill --dry-run
   ```

3. Start watching for new screenshots:

   ```bash
   screenshotsorter watch
   ```

## Configuration

The CLI looks for `screenshotsorter.config.json` in the current directory. Use `--config <path>` to point somewhere else.

```json
{
  "watchDir": "~/Desktop",
  "outputDir": "~/Pictures/Screenshots",
  "patterns": ["Screenshot*.png", "Screen Shot*.png", "CleanShot*.png"],
  "language": "eng",
  "maxNameWords": 6,
  "settleMs": 1500,
  "rules": [
    { "keywords": ["invoice", "receipt", "total due"], "folder": "receipts" },
    { "keywords": ["error", "exception", "stack trace"], "folder": "bugs" }
  ]
}
```

| Key            | Default                   | Description                                                                 |
| -------------- | ------------------------- | --------------------------------------------------------------------------- |
| `watchDir`     | required                  | Folder to watch for new screenshots. `~` is expanded.                       |
| `outputDir`    | required                  | Root folder that dated subfolders are created in.                           |
| `patterns`     | `["Screenshot*.png"]`     | Glob patterns that identify screenshot files.                               |
| `language`     | `"eng"`                   | Tesseract language code(s), for example `"eng+deu"`.                        |
| `maxNameWords` | `6`                       | Maximum number of words used in a generated filename.                       |
| `settleMs`     | `1500`                    | How long a file's size must stay unchanged before it is processed.          |
| `rules`        | `[]`                      | Keyword routing rules. See [docs/routing-rules.md](docs/routing-rules.md).  |

Routed files keep the dated structure inside their rule folder:

```
<outputDir>/receipts/2024/03/invoice-acme-corp-march.png
```

## Commands

A short overview is below. See [docs/cli.md](docs/cli.md) for every flag.

| Command    | Purpose                                                   |
| ---------- | --------------------------------------------------------- |
| `watch`    | Watch `watchDir` and sort new screenshots as they appear. |
| `backfill` | Sort screenshots that already exist in `watchDir`.        |
| `undo`     | Reverse the moves made by the most recent run.            |

All commands that move files accept `--dry-run`.

## How filenames are generated

1. OCR extracts text from the image.
2. Lines with low confidence are dropped.
3. Stop words, numbers-only tokens, and very short words are removed.
4. The remaining words are ranked by frequency and position. Words near the top of the screen, such as titles and headers, are weighted higher.
5. The top `maxNameWords` words are joined in kebab-case.

If no usable text is found, the file is named from its capture timestamp instead (`screenshot-2024-03-14-094122.png`).

## Undoing mistakes

Every real (non-dry-run) move is appended to a journal file at `<outputDir>/.screenshotsorter-journal.jsonl`. To restore the files from the most recent run to their original locations:

```bash
screenshotsorter undo
```

Undo is skipped for any file that has been changed or moved again since it was filed. Each skipped file is reported.

## Development

```bash
npm run dev      # run the CLI from source with ts-node
npm test         # vitest
npm run lint     # eslint
npm run format   # prettier
```

## License

MIT
