#!/usr/bin/env node
import { stdin } from "node:process";
import { s3ObjectExists, uploadPrivateObject } from "./lib/s3-storage.mjs";
import keyHelpers from "../src/lib/s3-object-key.cjs";

const [action, key, ...rest] = process.argv.slice(2);
if (action === "key") {
  const text = rest.join(" ");
  if ((key !== "words" && key !== "sentences") || !text.trim()) process.exit(2);
  const defaultVoice = "zh-CN-XiaomengNeural";
  const defaultFormat = "audio-24khz-48kbitrate-mono-mp3";
  const voice = process.env.AZURE_SPEECH_VOICE?.trim() || defaultVoice;
  const format = process.env.AZURE_SPEECH_OUTPUT_FORMAT?.trim() || defaultFormat;
  const variants = [voice !== defaultVoice ? voice : "", format !== defaultFormat ? format : ""].filter(Boolean);
  console.log(keyHelpers.buildContentObjectKey({
    directory: `audio/${key}`,
    text,
    extension: "mp3",
    variant: variants.length > 0 ? variants.join("_") : undefined,
  }));
  process.exit(0);
}

if (!key || !key.startsWith("audio/") || key.includes("..")) {
  console.error("A valid audio object key is required");
  process.exit(2);
}

if (action === "exists") {
  process.exit(await s3ObjectExists(key) ? 0 : 1);
}

if (action !== "upload") {
  console.error("Usage: node scripts/s3-audio-object.mjs exists|upload <audio-object-key>");
  process.exit(2);
}

const chunks = [];
for await (const chunk of stdin) chunks.push(chunk);
const audio = Buffer.concat(chunks);
if (audio.length === 0) {
  console.error("Audio input is empty");
  process.exit(2);
}
await uploadPrivateObject({ key, body: audio, contentType: "audio/mpeg" });
