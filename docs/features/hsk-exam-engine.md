# HSK Exam Engine

## Scope

The feature imports one HSK1–HSK6 PDF and one long Listening audio file, creates a reviewable draft, generates verified audio clips, and serves published exams to student Learning and Exam modes.

It does not integrate with the existing `Question`, `HskQuestion`, Assignment, vocabulary quiz, payment, course, or gamification flows.

## Source-of-truth rule

```text
Immutable original audio in private S3 + verified timestamps + boundaryRevision
= source of truth

Generated question/group/part MP3
= derived artifact that can be regenerated
```

Source objects are stored under unique asset IDs and presigned PUT uses `If-None-Match: *`, so they cannot be overwritten. Re-uploading source material must create a new `ExamRevision`.

## Admin flow

1. Open `/admin/exams/new`.
2. Enter an exam name and choose HSK1 through HSK6.
3. Select a selectable-text PDF and MP3/WAV/M4A Listening file.
4. The browser uploads both files directly to private S3 using short-lived presigned PUT URLs.
5. `POST /api/admin/exams/:examId/import` validates both S3 objects, creates an `IMPORT_EXAM` job, and returns HTTP 202.
6. The exam worker parses text and embedded images from the PDF, stores retained images as private S3 `EXTRACTED_IMAGE` assets, asks Deepgram to pull the private S3 audio URL, waits for an authenticated callback, optionally maps with DeepSeek, and creates a draft.
7. Review `/admin/exams/:examId/review`, edit content/timestamps, confirm or reassign PDF images at question/option level, and verify every question.
8. Verify the revision to enqueue `GENERATE_EXAM_AUDIO`.
9. Preview the generated clips at `/admin/exams/:examId/preview`, then publish.

An admin can permanently delete an exam from the exam list after confirming the destructive action. Attempts and other database relations are deleted before the exam, then private S3 objects belonging to that exam are cleaned up.

The bucket needs CORS permission for the FunChinese origin to perform `PUT` with `Content-Type` and `Cache-Control`. The bucket remains private; only signed requests are accepted.

## Student flow

- `/home/student/mock-exam`: published exam list.
- `/home/student/mock-exam/:examId`: choose Learning or Exam mode.
- `/home/student/mock-exam/attempts/:attemptId`: answer, autosave, resume, submit, result, review, and retry wrong questions.
- The student can only list, open, and start exams matching the highest HSK level among their active classes that have an attached course.

Exam Mode does not receive correct answers, transcript, or explanation before submit. Learning Mode reveals them only after the server-side check endpoint is called.

## Worker

Install Python dependencies:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r scripts/exam-stt/requirements.txt
ffmpeg -version
```

Run locally:

```bash
npm run exam:worker
```

Suggested production PM2 process:

```bash
pm2 start npm --name funchinese-exam-worker -- run exam:worker
pm2 save
```

Only one exam worker should run on the current CPU/RAM production host.

## Environment

```env
EXAM_STT_PROVIDER=deepgram
DEEPGRAM_API_KEY=
DEEPGRAM_CALLBACK_BASE_URL=https://funchinese.io.vn
DEEPGRAM_EXAM_MODEL=nova-3
DEEPGRAM_EXAM_LANGUAGE=zh-Hans
DEEPGRAM_UTT_SPLIT=0.8
DEEPGRAM_MIP_OPT_OUT=true
DEEPGRAM_SOURCE_URL_TTL_SECONDS=14400
DEEPGRAM_SUBMIT_TIMEOUT_MS=60000
DEEPGRAM_CALLBACK_TIMEOUT_MS=7200000
# Local fallback only
PYTHON_EXECUTABLE=/root/funchinese-production/.venv/bin/python
WHISPER_MODEL=small
WHISPER_DEVICE=cpu
WHISPER_COMPUTE_TYPE=int8
WHISPER_LANGUAGE=zh
EXAM_STT_TIMEOUT_MS=7200000
EXAM_FFMPEG_TIMEOUT_MS=600000
EXAM_AI_TIMEOUT_MS=900000
EXAM_AI_MAX_TOKENS=65536
EXAM_WORKER_POLL_MS=1000
DEEPSEEK_API_KEY=
DEEPSEEK_EXAM_MODEL=deepseek-v4-pro
```

Without `DEEPSEEK_API_KEY`, the worker still creates a deterministic draft from PDF question numbering and detected `第…题` transcript markers. Every such mapping remains marked for Admin review.

Deepgram callback jobs use `WAITING_EXTERNAL`, so no application request or worker process stays open while a 30–40 minute source is transcribed. The callback URL uses per-job random Basic Auth credentials and can optionally validate Deepgram's `dg-token` header with `DEEPGRAM_API_KEY_ID`. Deepgram receives only a temporary presigned GET URL; the S3 bucket remains private.

## Processing artifacts

Normalized PDF, STT, and AI mapping JSON are private S3 artifacts under the job ID. They preserve schema version and make failures diagnosable without storing temporary local files permanently.

OS temporary directories are removed in `finally` after import and audio generation.

## Current PDF boundary

The MVP accepts PDFs with a selectable text layer. Scanned-only PDFs fail with `PDF_OCR_REQUIRED`; OCR is deliberately not enabled yet. Parsing keeps page, line order, stable source IDs, raw page text, question and option blocks.

Embedded raster images at least 80 px in both dimensions are extracted during import. Exact images repeated on at least 50% of pages are treated as decorative templates and skipped; per-image/per-page/total size caps prevent oversized processing artifacts. Image bytes are never embedded in mapping JSON or sent to DeepSeek. The PDF structure contains only image IDs and dimensions, while the bytes live as private S3 assets.

The mapper first respects valid image IDs returned by DeepSeek, then applies deterministic page/order fallback mapping. When image-to-question placement is ambiguous, images remain attached as a question gallery so no retained source visual disappears; Admin can reassign each image to the question gallery or an individual option before verification. Student attempt, result, and Admin preview payloads resolve fresh presigned URLs.

## Retry and idempotency

- Jobs are claimed using PostgreSQL `FOR UPDATE SKIP LOCKED`.
- Jobs have attempt limits, heartbeat/lease recovery, backoff, and unique dedupe keys.
- PDF structure, normalized STT, and AI mapping are independent checkpoints. A retry loads every valid prior artifact from S3 and resumes at the first missing stage, so a mapping/draft failure never pays for STT a second time.
- Deepgram callback delivery is idempotent. The normalized transcript is persisted before the waiting job is requeued; repeated callbacks overwrite the same processing key and do not duplicate questions.
- Draft replacement is transaction-scoped to one unpublished revision.
- Generated audio is unique by cue, kind, and boundary revision.
- A failed clip does not delete successful clips.
- Changing a boundary marks existing generated audio stale and queues a new artifact version.
