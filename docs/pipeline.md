# How screenshotsorter processes a file

This document walks through what happens between a screenshot landing in the
watched folder and it ending up at its final destination. Each stage maps to a
single module in `src/`, so this is also a map of the codebase.

```
watcher -> settle -> detect -> dedupe -> ocr -> keywords -> naming
        -> router -> paths -> mover -> journal -> summary
```

## 1. Watch (`src/watcher.ts`)

A chokidar watcher is started on the configured `watchDir`. Only `add` events
are handled; changes and deletions are ignored. Files that already exist when
the watcher starts are skipped unless you run `screenshotsorter backfill`
(see [cli.md](./cli.md)).

## 2. Settle (`src/settle.ts`)

Screenshot tools often create a file and then write to it over several
milliseconds. Before reading anything we poll the file size until it is stable
for `settleMs` (default `500`). Files that never settle within the timeout are
logged and skipped rather than processed half-written.

## 3. Detect (`src/detect.ts`)

The filename is matched against known screenshot naming patterns (macOS
`Screenshot 2024-03-01 at 10.15.22.png`, Windows Snipping Tool, GNOME, Flameshot,
plus any custom `patterns` in your config). Non-matching files are ignored, so
it is safe to watch a busy folder such as `~/Desktop`.

## 4. Dedupe (`src/dedupe.ts`)

A SHA-256 hash of the file contents is compared against recent entries in the
journal. Exact duplicates are reported and left in place instead of creating a
second copy in the archive.

## 5. OCR (`src/ocr.ts`)

tesseract.js runs locally against the image. No data leaves your machine. The
worker is created once and reused for every file in the session, which keeps
per-file latency low after the first run. Language data is controlled by the
`ocr.lang` config option.

## 6. Keywords (`src/keywords.ts`)

The raw OCR text is normalised (lowercased, punctuation stripped, stopwords
removed) and the most significant words are extracted. These feed both the
filename and the routing rules.

## 7. Naming (`src/naming.ts`)

Keywords are joined into a kebab-case slug capped at `naming.maxWords` words
and `naming.maxLength` characters. When OCR finds nothing usable the original
name is kept, prefixed with the capture timestamp, e.g.
`2024-03-01-101522-screenshot.png`.

## 8. Route (`src/router.ts`)

Routing rules from the config are evaluated in order; the first rule whose
keywords match wins. If nothing matches, the file goes to `defaultFolder`.
See [routing-rules.md](./routing-rules.md) for the rule format.

## 9. Paths (`src/paths.ts` and `src/timestamp.ts`)

The capture date is taken from the filename when detect recognised one,
falling back to the file's birth time. The destination becomes:

```
<archiveDir>/<routedFolder>/<YYYY>/<MM>/<slug>.<ext>
```

If a file with that name already exists, a numeric suffix is appended
(`-2`, `-3`, ...) until the name is free.

## 10. Move (`src/mover.ts`)

In dry-run mode nothing is touched; the planned move is handed to
`src/preview.ts` and printed as a table. Otherwise the file is renamed
atomically, falling back to copy + unlink when source and destination are on
different volumes.

## 11. Journal (`src/journal.ts`)

Every successful move is appended to the journal as a JSON line containing the
original path, the new path, the content hash and a timestamp. This is what
`screenshotsorter undo` reads to reverse recent moves.

## 12. Summary (`src/summary.ts`)

When a backfill finishes, or when the watcher is stopped with Ctrl+C, a short
summary is printed: files moved, skipped, duplicates and per-folder counts.

## Error handling

A failure in any stage is logged with the file path and stage name and the
file is left where it was. One bad file never stops the watcher. Run with
`--verbose` to see per-stage timing and the OCR text that was extracted.
