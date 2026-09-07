# Routing rules

Routing rules decide which sub-folder of `outputDir` a screenshot is filed into, based on the text OCR found in it.

## Shape

```json
{
  "keywords": ["invoice", "receipt"],
  "folder": "receipts"
}
```

- `keywords`: one or more strings. Multi-word entries such as `"order total"` must appear as a phrase.
- `folder`: a path relative to `outputDir`. Nested paths like `"work/bugs"` are allowed. Absolute paths and `..` segments are rejected when the config is loaded.

## Matching

- Matching is case-insensitive and runs against the normalized OCR text. Normalization collapses whitespace and strips punctuation.
- Keywords match on word boundaries, so `"bill"` does not match `"billion"`.
- Rules are checked **in order**, and the first matching rule wins. Put more specific rules above general ones.
- If no rule matches, the file goes directly into `outputDir`.

## Resulting path

The date folders are always nested *inside* the rule folder:

```
<outputDir>/<folder>/<YYYY>/<MM>/<generated-name>.png
```

For example, with the rule above, a receipt captured in March 2024 ends up at:

```
~/Pictures/Screenshots/receipts/2024/03/acme-invoice-total-due.png
```

## Tips

- Run with `--dry-run --verbose` to see which rule matched for each file and why.
- OCR is not perfect. Common misreads (`"lnvoice"`, `"rece1pt"`) can simply be added as extra keywords.
- Keep keyword lists short and distinctive. Very common words like `"total"` or `"page"` will match far more than you expect.
