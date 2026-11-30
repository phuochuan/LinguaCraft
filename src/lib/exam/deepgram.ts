import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { normalizedTranscriptSchema, type NormalizedTranscript } from "./contracts";

const deepgramWordSchema = z.object({
  word: z.string().default(""),
  punctuated_word: z.string().optional(),
  start: z.number().nonnegative().optional(),
  end: z.number().positive().optional(),
  confidence: z.number().min(0).max(1).optional(),
}).passthrough();

const deepgramUtteranceSchema = z.object({
  id: z.string().optional(),
  start: z.number().nonnegative(),
  end: z.number().positive(),
  transcript: z.string().default(""),
  words: z.array(deepgramWordSchema).default([]),
}).passthrough();

const deepgramCallbackSchema = z.object({
  metadata: z.object({
    request_id: z.string().min(1),
    duration: z.number().positive().optional(),
  }).passthrough(),
  results: z.object({
    channels: z.array(z.object({
      detected_language: z.string().optional(),
      alternatives: z.array(z.object({
        transcript: z.string().default(""),
        confidence: z.number().min(0).max(1).optional(),
        words: z.array(deepgramWordSchema).default([]),
      }).passthrough()).min(1),
    }).passthrough()).min(1),
    utterances: z.array(deepgramUtteranceSchema).optional(),
  }).passthrough(),
}).passthrough();

export type DeepgramPendingRequest = {
  provider: "deepgram";
  requestId: string | null;
  callbackTokenHash: string;
  submittedAt: string | null;
  model: string;
};

function toMilliseconds(seconds: number | undefined): number | null {
  if (seconds === undefined || !Number.isFinite(seconds)) return null;
  return Math.max(0, Math.round(seconds * 1000));
}

function normalizedWords(words: z.infer<typeof deepgramWordSchema>[]) {
  return words.flatMap((word) => {
    const startMs = toMilliseconds(word.start);
    const endMs = toMilliseconds(word.end);
    if (startMs === null || endMs === null || endMs <= startMs) return [];
    return [{
      text: (word.punctuated_word || word.word).trim(),
      startMs,
      endMs,
    }];
  }).filter((word) => word.text.length > 0);
}

function fallbackSegments(
  words: z.infer<typeof deepgramWordSchema>[],
  transcript: string,
  durationMs: number,
) {
  const validWords = normalizedWords(words);
  if (validWords.length === 0) {
    return transcript ? [{ id: "seg-000001", startMs: 0, endMs: durationMs, text: transcript, words: [] }] : [];
  }

  const groups: typeof validWords[] = [];
  let current: typeof validWords = [];
  for (const word of validWords) {
    const previous = current.at(-1);
    const longPause = previous ? word.startMs - previous.endMs >= 800 : false;
    const longSegment = current[0] ? word.endMs - current[0].startMs >= 15_000 : false;
    if (current.length > 0 && (longPause || longSegment)) {
      groups.push(current);
      current = [];
    }
    current.push(word);
  }
  if (current.length > 0) groups.push(current);

  return groups.map((group, index) => ({
    id: `seg-${String(index + 1).padStart(6, "0")}`,
    startMs: group[0].startMs,
    endMs: group[group.length - 1].endMs,
    text: group.map((word) => word.text).join(""),
    words: group,
  }));
}

export function normalizeDeepgramCallback(value: unknown): {
  requestId: string;
  transcript: NormalizedTranscript;
} {
  const payload = deepgramCallbackSchema.parse(value);
  const channel = payload.results.channels[0];
  const alternative = channel.alternatives[0];
  const allWords = normalizedWords(alternative.words);
  const durationMs = toMilliseconds(payload.metadata.duration)
    ?? allWords.at(-1)?.endMs
    ?? 1;

  const utteranceSegments = (payload.results.utterances ?? []).flatMap((utterance, index) => {
    const startMs = toMilliseconds(utterance.start);
    const endMs = toMilliseconds(utterance.end);
    if (startMs === null || endMs === null || endMs <= startMs) return [];
    return [{
      id: utterance.id?.trim() || `seg-${String(index + 1).padStart(6, "0")}`,
      startMs,
      endMs,
      text: utterance.transcript.trim(),
      words: normalizedWords(utterance.words),
    }];
  });
  const segments = utteranceSegments.length > 0
    ? utteranceSegments
    : fallbackSegments(alternative.words, alternative.transcript.trim(), durationMs);

  return {
    requestId: payload.metadata.request_id,
    transcript: normalizedTranscriptSchema.parse({
      schemaVersion: 1,
      language: channel.detected_language || "zh-Hans",
      languageProbability: null,
      durationMs,
      text: alternative.transcript.trim() || segments.map((segment) => segment.text).join(""),
      segments,
      warnings: utteranceSegments.length === 0
        ? ["Deepgram did not return utterances; segments were derived from word gaps"]
        : [],
    }),
  };
}

export function deepgramCallbackError(value: unknown): string | null {
  if (!value || typeof value !== "object") return "Deepgram callback payload is invalid";
  const record = value as Record<string, unknown>;
  const code = typeof record.err_code === "string" ? record.err_code : null;
  const message = typeof record.err_msg === "string"
    ? record.err_msg
    : typeof record.message === "string" && !record.results
      ? record.message
      : null;
  return code || message ? [code, message].filter(Boolean).join(": ") : null;
}

export function createDeepgramCallbackToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}

export function verifyDeepgramCallbackToken(token: string, expectedHash: string): boolean {
  const actual = Buffer.from(createHash("sha256").update(token).digest("hex"), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function parseCallbackBasicAuth(header: string | null): { jobId: string; token: string } | null {
  if (!header?.startsWith("Basic ")) return null;
  try {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const separator = decoded.indexOf(":");
    if (separator <= 0) return null;
    return { jobId: decoded.slice(0, separator), token: decoded.slice(separator + 1) };
  } catch {
    return null;
  }
}

function callbackBaseUrl(): URL {
  const raw = process.env.DEEPGRAM_CALLBACK_BASE_URL?.trim()
    || process.env.NEXTAUTH_URL?.trim()
    || process.env.AUTH_URL?.trim();
  if (!raw) throw new Error("DEEPGRAM_CONFIG_ERROR: Callback base URL is not configured");
  const url = new URL(raw);
  if (!(["https:", "http:"].includes(url.protocol)) || !url.hostname) {
    throw new Error("DEEPGRAM_CONFIG_ERROR: Callback base URL is invalid");
  }
  return url;
}

export function buildDeepgramListenEndpoint(callback: URL): { endpoint: URL; model: string } {
  const model = process.env.DEEPGRAM_EXAM_MODEL?.trim() || "nova-3";
  const endpoint = new URL("https://api.deepgram.com/v1/listen");
  endpoint.searchParams.set("callback", callback.toString());
  endpoint.searchParams.set("callback_method", "post");
  endpoint.searchParams.set("model", model);
  endpoint.searchParams.set("language", process.env.DEEPGRAM_EXAM_LANGUAGE?.trim() || "zh-Hans");
  endpoint.searchParams.set("punctuate", "true");
  endpoint.searchParams.set("smart_format", "true");
  endpoint.searchParams.set("utterances", "true");
  endpoint.searchParams.set("utt_split", process.env.DEEPGRAM_UTT_SPLIT?.trim() || "0.8");
  endpoint.searchParams.set("mip_opt_out", process.env.DEEPGRAM_MIP_OPT_OUT?.trim() || "true");
  endpoint.searchParams.append("tag", "linguacraft-exam");

  const keyterms = (process.env.DEEPGRAM_EXAM_KEYTERMS || "")
    .split(",")
    .map((term) => term.trim())
    .filter(Boolean)
    .slice(0, 100);
  for (const keyterm of keyterms) endpoint.searchParams.append("keyterm", keyterm);

  return { endpoint, model };
}

export async function submitDeepgramUrlTranscription(input: {
  jobId: string;
  sourceUrl: string;
  callbackToken: string;
}): Promise<{ requestId: string; model: string }> {
  const apiKey = process.env.DEEPGRAM_API_KEY?.trim();
  if (!apiKey) throw new Error("DEEPGRAM_CONFIG_ERROR: DEEPGRAM_API_KEY is not configured");

  const callback = new URL("/api/webhooks/deepgram/exam-stt", callbackBaseUrl());
  callback.username = input.jobId;
  callback.password = input.callbackToken;
  const { endpoint, model } = buildDeepgramListenEndpoint(callback);

  const timeoutMs = Number(process.env.DEEPGRAM_SUBMIT_TIMEOUT_MS) || 60_000;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Token ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ url: input.sourceUrl }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const bodyText = await response.text();
  let body: unknown;
  try { body = JSON.parse(bodyText); } catch { body = null; }
  const requestId = body && typeof body === "object" && typeof (body as { request_id?: unknown }).request_id === "string"
    ? (body as { request_id: string }).request_id
    : null;
  if (!response.ok || !requestId) {
    throw new Error(`DEEPGRAM_SUBMIT_FAILED: HTTP ${response.status} ${bodyText.slice(0, 500)}`);
  }
  return { requestId, model };
}
