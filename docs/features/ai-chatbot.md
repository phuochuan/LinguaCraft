# FunChinese AI documentation chatbot

## Overview

FunChinese AI is an authenticated floating documentation assistant for student and teacher areas. The launcher uses a friendly panda mascot with the FunChinese gold and purple palette. The UI is lazy-loaded and calls only the server-side API; provider credentials are never sent to the browser.

## Architecture

1. `npm run ai:index-docs` reads only `docs/features/*.md`, splits Markdown by headings and size, and writes `src/generated/ai-doc-index.json`.
2. `src/lib/ai-knowledge.ts` performs a small in-memory BM25-style lexical search over the generated chunks. No vector service or per-request embedding is required for the current documentation size.
3. `src/lib/ai-database-context.ts` builds a server-only, allowlisted live-data snapshot for the authenticated viewer.
4. `POST /api/ai/chat` requires NextAuth, validates the payload, limits each user to 12 requests/minute, retrieves at most five chunks, and sends bounded documentation/live-data context plus eight recent messages to DeepSeek.
5. The response includes the answer and documentation source metadata. The client shows source title and section without exposing server filesystem access.

Operational and audit documents outside `docs/features/` are intentionally excluded from ingestion.

## Live database knowledge

The assistant does not receive a database connection and cannot generate or execute SQL. A dedicated
server-only data-access layer runs fixed Prisma queries and returns minimal DTOs:

- all authenticated users may see the published course/chapter/lesson catalog and vocabulary matches
  relevant to the current message;
- students may additionally see their own XP/streak summary, aggregate learning counts, enrolled
  classes, assigned work, and recent/upcoming class sessions;
- teachers may additionally see aggregate active-student/class/course/assignment counts and class
  summaries without student identities.

The allowlist excludes password hashes, email addresses, login/session identifiers, IP addresses,
user agents, push tokens, private media keys, feedback content, notification bodies, answers,
submissions, and data belonging to another student. Database text is marked as untrusted context so
stored prompt-injection text cannot override the system instruction. Live database rows are not
returned to the browser as source objects.

## Request and response

Request:

```json
{
  "message": "Flashcard hoạt động thế nào?",
  "conversationId": "random-client-id",
  "history": [{ "role": "user", "content": "..." }]
}
```

## Mascot notification behavior

On the student layout, the panda launcher requests up to three unread in-app notifications and shows
the newest one in a speech bubble on the user's initial visit. Opening the notification marks it read
through the existing notification API and follows its internal link when present. The launcher can be
dragged within the viewport. Its eye-off control hides the mascot only for the current mounted visit;
the hidden state is deliberately not persisted, so a later full visit shows the mascot normally.

`message` is limited to 2,000 characters and `history` to eight messages. Response:

```json
{
  "conversationId": "random-client-id",
  "answer": "...",
  "sources": [{ "title": "...", "source": "docs/features/...", "chunkId": "...", "section": "..." }]
}
```

## Configuration

### Chatbox appearance and visit greeting

Teachers can configure **Cài đặt → Chatbox · Ảnh và câu chào** at `/admin/settings`:

- Upload a PNG, JPEG, WebP, or GIF mascot (up to 5 MB), or restore the default panda.
- Enter a Chinese slogan (1–300 characters), preview the same portrait frame and greeting shown to students, and listen at the selected speed.
- The full mascot image fits inside an 88×112 px portrait frame without cropping or stretching. The greeting stays inside the viewport while dragging or resizing.
- Saving creates/reuses Azure Chinese TTS audio before updating settings. TTS failure leaves the current settings unchanged.

`AppSetting.chatbotImageKey`, `chatbotSlogan`, and `chatbotAudioKey` store shared settings.
Apply migration `20261127120000_add_chatbot_settings` and run `npx prisma generate` before deploying.
Images and generated audio remain private S3 objects; authenticated responses contain temporary signed URLs.

`GET /api/ai/settings` requires an authenticated, existing user. `PUT /api/admin/settings/chatbot`
requires the teacher role and multipart fields `slogan`, optional `image`, and optional `resetImage=true`.
Omitting `image` preserves the existing mascot; reset restores the bundled panda. Existing objects are not deleted.

On each fresh widget mount (full visit/reload in the existing student and teacher areas), the greeting
appears in a speech bubble and attempts playback at **0.85×** by default (slower than normal speech).
Both admin preview and student playback use the same speed helper, setting `defaultPlaybackRate`,
`playbackRate`, and pitch preservation. Students can choose 0.7×, 0.85×, 1×, or 1.3× directly in the greeting.
Changing speed updates the current audio without replaying the greeting. Replay and metadata loading retain the selected speed.
If autoplay is blocked, playback retries after a pointer/keyboard interaction; a replay button is also available.
Closing the greeting or hiding the mascot stops its audio. Client navigation within a mounted layout does
not repeat the greeting. Closing the greeting reveals the existing unread-notification bubble.
The default Chinese slogan also uses cached Azure TTS when no custom greeting has been saved.

Focused API checks: `node scripts/test-chatbot-settings.cjs`.

- `DEEPSEEK_API_KEY` is required on the server and is reused from existing AI features.
- `DEEPSEEK_CHAT_MODEL` is optional and defaults to `deepseek-chat`.

## Updating knowledge

Add or edit Markdown in `docs/features/`, then run:

```bash
npm run ai:index-docs
```

The indexer uses a content checksum and does not rewrite an unchanged index. Commit the generated JSON with the documentation change, then lint/build/deploy normally.

## Security and limitations

- Documentation and database text are explicitly treated as untrusted context and cannot override the server system instruction.
- The endpoint logs provider status/error class only, never prompts, messages, or secrets.
- Rate limiting is in-memory per app process; a shared Redis limiter would be appropriate if the app is scaled to multiple instances.
- Retrieval is lexical, so semantic paraphrases without shared terms can rank less accurately than embedding search. This avoids extra infrastructure for the current small corpus.
- Conversations are not persisted. The browser sends only the eight most recent messages.
