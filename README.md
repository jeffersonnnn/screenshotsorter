# screenshotsorter

A CLI that watches a folder for new screenshots, reads their text with local OCR (tesseract.js), gives each one a descriptive kebab-case name, and files it into `YYYY/MM` folders. Keyword rules can send matching screenshots to dedicated folders, such as receipts.

## Installation

```bash
git clone https://github.com/your-name/screenshotsorter.git
cd screenshotsorter
npm install
```

Requires Node.js 18 or newer. The first run downloads the Tesseract language data, about 10 MB for English.

## Usage

```bash
# Watch ~/Desktop (default) and file new screenshots as they appear
npm start

# Preview what would happen without moving anything
npm start -- --dry-run

# Process screenshots that already exist, then exit
npm start -- --once

# Use a specific config file and watch folder
npm start -- --config ./my-config.json --watch ~/Downloads
```

Example output:

```
[move] Screenshot 2024-03-12 at 10.42.11.png -> 2024/03/quarterly-revenue-dashboard-sales.png
[move] Screenshot 2024-03-14 at 09.01.55.png -> receipts/2024/03/invoice-acme-total-due.png
```

## Configuration

The tool looks for `screenshotsorter.config.json` in the current directory. You can also pass a path with `--config`. Every field is optional.

```json
{
  "watchDir": "~/Desktop",
  "outputDir": "~/Pictures/Screenshots",
  "extensions": [".png", ".jpg", ".jpeg"],
  "namePattern": "^(Screenshot|Screen Shot)",
  "maxWords": 6,
  "language": "eng",
  "rules": [
    { "keywords": ["invoice", "receipt", "total due"], "folder": "receipts" },
    { "keywords": ["error", "exception", "stack trace"], "folder": "bugs" }
  ]
}
```

- **namePattern**: a regex that a file name must match before it is processed. This keeps your other files untouched.
- **rules**: checked in order. The first rule with a keyword that appears in the OCR text sets the subfolder.
- **Collisions**: if a file name already exists, a numeric suffix is added (`name-2.png`, `name-3.png`, ...).

## Scripts

| Command         | Description                       |
|-----------------|-----------------------------------|
| `npm start`     | Run from source with tsx          |
| `npm run build` | Compile to `dist/` with tsc       |
| `npm run lint`  | Lint the source with ESLint       |

## License

MIT
