# HSK Vocabulary Extraction

This directory stores reviewed vocabulary data extracted from the HSK 1-3 textbook PDFs.

## Flow

### Import From Curated Excel

For the curated workbook `FULL TỪ VỰNG HSK1- HSK6 (2).xlsx`:

```bash
npm run hsk:import:xlsx -- --dry-run
npm run hsk:import:xlsx -- --delete-existing
```

The importer backs up existing `Vocabulary` rows to `data/hsk-vocabulary/backups/` before deletion.

### Extract From PDF

1. OCR a small page range first:

```bash
npm run hsk:extract -- --book HSK1 --pages 20-30 --no-ai
```

2. Run OCR + DeepSeek cleanup for a range:

```bash
npm run hsk:extract -- --book HSK1 --pages 20-70
```

3. Review the generated JSON:

```text
data/hsk-vocabulary/generated/hsk1.review.json
```

4. Dry-run DB import:

```bash
npm run hsk:import -- --book HSK1 --dry-run
```

5. Import after review:

```bash
npm run hsk:import -- --book HSK1 --with-audio
```

## Notes

- The PDFs are scanned images, so OCR is required before DeepSeek cleanup.
- DeepSeek is used only to structure OCR text into vocabulary rows; review generated JSON before DB import.
- Import dedupes by `hanzi + hskLevel`.
- Existing rows are skipped by default. Add `--update-existing` to update them.
