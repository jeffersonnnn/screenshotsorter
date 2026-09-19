# CLI reference

```
screenshotsorter <command> [options]
```

## Global options

| Flag                  | Description                                                                 |
| --------------------- | --------------------------------------------------------------------------- |
| `-c, --config <path>` | Path to the config file. Defaults to `./screenshotsorter.config.json`.      |
| `-v, --verbose`       | Print debug output, including OCR confidence and keyword scores.            |
| `-q, --quiet`         | Print warnings and errors only.                                             |
| `-h, --help`          | Show help for a command.                                                    |

## `watch`

Watches `watchDir` and processes each matching file once its size has stopped changing for `settleMs`.

```bash
screenshotsorter watch [--dry-run] [--no-dedupe]
```

| Flag          | Description                                                      |
| ------------- | ---------------------------------------------------------------- |
| `--dry-run`   | Log the planned rename and move for each file, then do nothing.  |
| `--no-dedupe` | File duplicates too, instead of skipping them.                   |

Press `Ctrl+C` to stop. A summary of processed, skipped, and failed files is printed on exit.

## `backfill`

Processes screenshots that are already in `watchDir`. This is useful the first time you run the tool, or after it has been stopped for a while.

```bash
screenshotsorter backfill [--dry-run] [--since <date>] [--limit <n>]
```

| Flag             | Description                                                                 |
| ---------------- | --------------------------------------------------------------------------- |
| `--dry-run`      | Show a preview table of every planned move without changing anything.       |
| `--since <date>` | Only include files captured on or after this date (`YYYY-MM-DD`).           |
| `--limit <n>`    | Process at most `n` files. Handy for testing your rules on a small batch.   |

Files are processed oldest first, so collision suffixes are assigned in a predictable order.

## `undo`

Reverses the moves recorded for the most recent non-dry-run session.

```bash
screenshotsorter undo [--dry-run] [--all]
```

| Flag        | Description                                                        |
| ----------- | ------------------------------------------------------------------ |
| `--dry-run` | List the files that would be restored.                             |
| `--all`     | Undo every recorded session, newest first, instead of just the last. |

A file is skipped, with a warning, if:

- it no longer exists at its filed location,
- its contents have changed since it was filed, or
- a different file now occupies its original path.

## Exit codes

| Code | Meaning                                           |
| ---- | ------------------------------------------------- |
| `0`  | Success                                           |
| `1`  | One or more files failed to process               |
| `2`  | Invalid config or command-line arguments          |

## Examples

Preview how this month's screenshots would be sorted:

```bash
screenshotsorter backfill --dry-run --since 2024-03-01
```

Use an alternate config while you test new routing rules:

```bash
screenshotsorter watch --config ./configs/work.json --dry-run --verbose
```
