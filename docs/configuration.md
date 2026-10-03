# Configuration Reference

screenshotsorter reads a single JSON file to decide where to watch, how to name
files, and where to put them. This page documents every supported key.

## Locating the config file

The CLI resolves the config in this order, using the first match:

1. The path passed via `--config <path>`
2. `screenshotsorter.config.json` in the current working directory
3. `~/.config/screenshotsorter/config.json`

If no file is found, built-in defaults are used and a warning is logged.
Start from `screenshotsorter.config.example.json` in the repository root:

```sh
cp screenshotsorter.config.example.json screenshotsorter.config.json
```

Relative paths in the config are resolved against the directory that contains
the config file, not the current working directory. A leading `~` is expanded
to your home directory.

## Full example

```json
{
  "watchDir": "~/Desktop",
  "outputDir": "~/Pictures/Screenshots",
  "filePatterns": ["Screenshot*.png", "Screen Shot*.png", "CleanShot*.png"],
  "dryRun": false,
  "settleMs": 750,
  "dedupe": true,
  "journalPath": "~/.local/state/screenshotsorter/journal.jsonl",
  "ocr": {
    "language": "eng",
    "minConfidence": 60,
    "maxWords": 6
  },
  "naming": {
    "maxLength": 60,
    "fallback": "screenshot",
    "includeTime": true
  },
  "rules": [
    { "keywords": ["invoice", "receipt", "order total"], "folder": "receipts" },
    { "keywords": ["error", "exception", "stack trace"], "folder": "bugs" }
  ]
}
```

## Top-level keys

| Key            | Type       | Default                                   | Description |
| -------------- | ---------- | ----------------------------------------- | ----------- |
| `watchDir`     | `string`   | `~/Desktop`                               | Folder watched for new screenshots. Subfolders are ignored. |
| `outputDir`    | `string`   | `<watchDir>/Screenshots`                  | Root folder that receives the `YYYY/MM` tree. |
| `filePatterns` | `string[]` | `["Screenshot*.png", "Screen Shot*.png"]` | Glob patterns (matched against the basename) that identify screenshots. |
| `dryRun`       | `boolean`  | `false`                                   | Preview renames without touching the filesystem. `--dry-run` overrides this. |
| `settleMs`     | `number`   | `750`                                     | How long a file's size must stay unchanged before it is processed. |
| `dedupe`       | `boolean`  | `true`                                    | Skip files whose content hash matches one already filed. |
| `journalPath`  | `string`   | platform state dir                        | Append-only log of moves, used by `undo`. |

## `ocr`

| Key             | Type     | Default | Description |
| --------------- | -------- | ------- | ----------- |
| `language`      | `string` | `eng`   | Tesseract language code. Combine languages with `+`, e.g. `eng+deu`. |
| `minConfidence` | `number` | `60`    | Words below this confidence (0-100) are discarded before naming. |
| `maxWords`      | `number` | `6`     | Maximum number of keywords used to build the filename. |

Language data is downloaded by tesseract.js on first use and cached locally.
The first run may therefore take noticeably longer than later ones.

## `naming`

| Key           | Type      | Default      | Description |
| ------------- | --------- | ------------ | ----------- |
| `maxLength`   | `number`  | `60`         | Upper bound on the kebab-case stem, excluding the extension and collision suffix. |
| `fallback`    | `string`  | `screenshot` | Stem used when OCR yields no usable words. |
| `includeTime` | `boolean` | `true`       | Prefix the stem with `DD-HHmm` from the capture timestamp. |

When a target name already exists, a numeric suffix is appended
(`error-dialog.png`, `error-dialog-2.png`, ...). See `src/paths.ts`.

## `rules`

Rules route a screenshot into a named subfolder of `outputDir` before the
`YYYY/MM` tree is applied, e.g. `receipts/2024/05/invoice-acme.png`.
Rules are evaluated in order and the first match wins. Screenshots that match
no rule go directly under `outputDir/YYYY/MM`.

Matching details (case sensitivity, multi-word keywords, `match: "all"`) are
covered in [routing-rules.md](./routing-rules.md).

## Validation

The config is validated at startup. Unknown keys produce a warning, while type
errors (for example a string where a number is expected) abort with a message
that names the offending key:

```text
error: invalid config at ocr.minConfidence: expected number, got "high"
```

Run `screenshotsorter --dry-run` after editing the config to confirm it loads
and routes files the way you expect.
