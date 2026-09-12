# HSK Course Extraction

This directory stores intermediate OCR, manifests, DeepSeek outputs, and reviewed lesson JSON for seeding HSK 1-3 courses from the textbook PDFs.

## Flow

### 1. OCR Pages

Run OCR once per book. This creates `data/hsk-courses/ocr/hsk1.pages.json`.

```bash
npm run hsk:course:ocr -- --book HSK1 --pages all
```

For a quick smoke test:

```bash
npm run hsk:course:ocr -- --book HSK1 --pages 20-25
```

### 2. Discover Lesson Ranges

Use DeepSeek to infer lesson page ranges from OCR snippets:

```bash
npm run hsk:course:discover -- --book HSK1
```

Review the generated manifest:

```text
data/hsk-courses/manifests/hsk1.lessons.json
```

The manifest is intentionally editable. Correct page ranges before extraction.

### 3. Extract Lessons

Extract one lesson first:

```bash
npm run hsk:course:extract -- --book HSK1 --lesson 1
```

Then extract all lessons after the first result looks reasonable:

```bash
npm run hsk:course:extract -- --book HSK1
```

Generated review files live at:

```text
data/hsk-courses/generated/hsk1.lessons.review.json
data/hsk-courses/generated/hsk2.lessons.review.json
data/hsk-courses/generated/hsk3.lessons.review.json
```

### 4. Validate Review JSON

```bash
npm run hsk:course:validate -- --book HSK1
```

Validation writes:

```text
data/hsk-courses/generated/validation-report.json
```

### 5. Import Courses

Dry-run first:

```bash
npm run hsk:course:import -- --book HSK1 --dry-run
```

Import as drafts:

```bash
npm run hsk:course:import -- --book HSK1
```

Import and publish:

```bash
npm run hsk:course:import -- --book HSK1 --publish
```

Replace a previously generated course:

```bash
npm run hsk:course:import -- --book HSK1 --replace-existing --publish
```

## Generated IDs

The importer uses deterministic IDs:

- `course-hsk1-textbook`
- `chapter-hsk1-textbook-main`
- `lesson-hsk1-textbook-001`

This makes repeated imports predictable. `--replace-existing` deletes the generated course before recreating it.

## Data Shape

Each lesson review file is normalized for the current lesson viewer:

```json
{
  "course": {
    "title": "HSK 1 - Giáo trình chuẩn",
    "description": "...",
    "hskLevel": "HSK1"
  },
  "lessons": [
    {
      "lessonNumber": 1,
      "title": "Bài 1: ...",
      "content": {
        "blocks": [
          { "id": "block-01", "type": "dialogue", "data": { "title": "Hội thoại 1", "lines": [] } },
          { "id": "block-02", "type": "grammar", "data": { "title": "...", "content": "...", "example": "..." } }
        ]
      },
      "vocabulary": []
    }
  ]
}
```

## Notes

- Review JSON before DB import. OCR and AI extraction can make plausible but wrong corrections.
- `Lesson.content` uses lower-case block types because the student lesson renderer expects that shape.
- The importer upserts vocabulary by `hanzi + hskLevel` using the first matching row.
