# Troubleshooting

## Files are not being picked up

- Check that `watchDir` points at the folder your OS saves screenshots to. On macOS, run `defaults read com.apple.screencapture location`. If it prints nothing, screenshots go to `~/Desktop`.
- Only files recognised as screenshots are processed. Detection uses the filename pattern and the image extension (`.png`, `.jpg`, `.jpeg`). Run with `--verbose` to see which files were ignored and why.
- Some cloud-synced folders (iCloud, OneDrive) emit unreliable file events. Set `"usePolling": true` in the config to make chokidar poll instead.

## A file was processed before it finished writing

Increase `settleMs` in the config. The watcher waits until a file's size has stopped changing for this long before running OCR. The default of 500 ms suits most machines. Slow network drives may need 2000 ms or more.

## Filenames are generic (`screenshot-1.png`)

The OCR found no usable text. This is common for screenshots of images, charts, or very small fonts. Things to try:

- Set `language` to the language of the text on screen, e.g. `"eng+deu"`.
- Lower `minWordLength` so short words are kept.
- Check `stopWords`. If it lists words that matter to you, they are being removed from the name.

## OCR is slow on first run

tesseract.js downloads language data the first time it runs. Later runs use the cached copy. To work fully offline, point `tessdataDir` at a local directory that contains the `.traineddata` files.

## A screenshot went to the wrong folder

Rules are evaluated in order, and the first match wins. Run `screenshotsorter --dry-run --verbose` to see which rule matched and which keywords triggered it. See [routing-rules.md](routing-rules.md) for details on precedence.

## The wrong date folder was used

The date is taken from the screenshot filename when it matches a known OS pattern. Otherwise the file's birth time is used, then its modification time. Files copied from another machine may have a reset birth time. Rename them to include the original timestamp, or run `backfill --date-from mtime`.

## Undoing a run

```bash
screenshotsorter undo            # revert the most recent run
screenshotsorter undo --list     # show recorded runs
screenshotsorter undo <run-id>   # revert a specific run
```

Undo reads from the journal in `~/.screenshotsorter/journal.jsonl`. If a file has been moved or deleted since the run, undo skips it and reports the problem. Other files from the same run are still restored.

## Duplicates were skipped unexpectedly

Duplicates are detected by content hash, not by name. Two screenshots that look the same but differ by even one pixel are both kept. To disable the check, set `"dedupe": false`.

## Getting more output

- `--verbose` prints every pipeline stage for each file.
- `--json` prints machine-readable summaries, which are useful for scripting.
- Set `LOG_LEVEL=debug` to also include chokidar and tesseract diagnostics.

If the problem persists, open an issue and include the output of `screenshotsorter --dry-run --verbose` for the affected file.
