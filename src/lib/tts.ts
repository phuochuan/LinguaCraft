// src/lib/tts.ts
import { s3Service } from "@/lib/s3-service";
import { buildContentObjectKey } from "@/lib/s3-object-key.cjs";

const DEFAULT_AZURE_REGION = "koreacentral";
const DEFAULT_AZURE_VOICE = "zh-CN-XiaomengNeural";
const DEFAULT_OUTPUT_FORMAT = "audio-24khz-48kbitrate-mono-mp3";

type GeneratedZhAudio = {
  buffer: Buffer;
  contentType: "audio/mpeg";
  extension: "mp3";
  objectKey: string;
  provider: "azure";
};

export type ZhAudioCategory = "words" | "sentences";

function getAzureConfig() {
  const region = process.env.AZURE_SPEECH_REGION?.trim() || DEFAULT_AZURE_REGION;

  return {
    endpoint: (
      process.env.AZURE_SPEECH_ENDPOINT?.trim()
      || `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`
    ).replace(/\/+$/, ""),
    key: process.env.AZURE_SPEECH_KEY?.trim() || "",
    outputFormat: process.env.AZURE_SPEECH_OUTPUT_FORMAT?.trim() || DEFAULT_OUTPUT_FORMAT,
    timeoutMs: Number(process.env.AZURE_SPEECH_TIMEOUT_MS || 30000),
    userAgent: process.env.AZURE_SPEECH_USER_AGENT?.trim() || "chinese-learning",
    voice: process.env.AZURE_SPEECH_VOICE?.trim() || DEFAULT_AZURE_VOICE,
  };
}

function escapeXml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function getTtsVariant() {
  const config = getAzureConfig();
  const parts: string[] = [];
  if (config.voice !== DEFAULT_AZURE_VOICE) parts.push(config.voice);
  if (config.outputFormat !== DEFAULT_OUTPUT_FORMAT) parts.push(config.outputFormat);
  return parts.length > 0 ? parts.join("_") : undefined;
}

export function getZhAudioObjectKey(text: string, category: ZhAudioCategory) {
  const normalizedText = text.trim();
  if (!normalizedText) return null;
  return buildContentObjectKey({
    directory: `audio/${category}`,
    text: normalizedText,
    extension: "mp3",
    variant: getTtsVariant(),
  });
}

async function generateWithAzure(text: string, category: ZhAudioCategory): Promise<GeneratedZhAudio> {
  const config = getAzureConfig();
  if (!config.key) {
    throw new Error("Missing AZURE_SPEECH_KEY");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
  const ssml = `<speak version="1.0" xml:lang="zh-CN"><voice xml:lang="zh-CN" name="${escapeXml(config.voice)}">${escapeXml(text)}</voice></speak>`;

  try {
    const response = await fetch(config.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/ssml+xml",
        "Ocp-Apim-Subscription-Key": config.key,
        "User-Agent": config.userAgent,
        "X-Microsoft-OutputFormat": config.outputFormat,
      },
      body: ssml,
      signal: controller.signal,
    });

    if (!response.ok) {
      const requestId = response.headers.get("x-requestid");
      throw new Error(
        `Azure Speech responded with ${response.status}${requestId ? ` (request ${requestId})` : ""}`,
      );
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length === 0) {
      throw new Error("Azure Speech returned empty audio");
    }

    return {
      buffer,
      contentType: "audio/mpeg",
      extension: "mp3",
      objectKey: getZhAudioObjectKey(text, category)!,
      provider: "azure",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateZhAudioData(
  text: string,
  category: ZhAudioCategory,
): Promise<GeneratedZhAudio | null> {
  const normalizedText = text.trim();
  if (!normalizedText) return null;

  try {
    return await generateWithAzure(normalizedText, category);
  } catch (err) {
    console.error("Azure Speech TTS error:", err);
    return null;
  }
}

export async function generateZhAudio(text: string, category: ZhAudioCategory = "words") {
  const normalizedText = text.trim();
  if (!normalizedText) return null;

  const objectKey = getZhAudioObjectKey(normalizedText, category);
  if (!objectKey) return null;
  if (await s3Service.exists(objectKey)) return objectKey;

  const generated = await generateZhAudioData(normalizedText, category);
  if (!generated) return null;

  await s3Service.upload({
    key: objectKey,
    body: generated.buffer,
    contentType: generated.contentType,
    cacheControl: "private, max-age=31536000, immutable",
  });
  return objectKey;
}
