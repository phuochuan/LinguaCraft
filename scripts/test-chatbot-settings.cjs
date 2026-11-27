/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS API test harness. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const { NextRequest } = require("next/server");

let session;
let generatedAudio = "audio/sentences/greeting.mp3";
let saved;
let uploads = 0;
const mocks = {
  "@/auth": { auth: async () => session },
  "@/lib/prisma": { prisma: {
    user: { findUnique: async () => ({ id: "user" }) },
    appSetting: { upsert: async (data) => { saved = data; } },
  } },
  "@/lib/s3-service": { s3Service: { uploadUnique: async ({ key }) => { uploads++; return key; } } },
  "@/lib/tts": { generateZhAudio: async () => generatedAudio },
  "@/lib/chatbot-settings": { getChatbotConfig: async () => ({ slogan: "你好！", imageUrl: "/panda.webp", audioUrl: "/audio.mp3" }) },
};
function loadRoute(path) {
  const compiled = ts.transpileModule(fs.readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const testModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: testModule, exports: testModule.exports, require: (name) => mocks[name] || require(name),
    Buffer, File, FormData, console,
  }, { filename: path });
  return testModule.exports;
}
const { PUT } = loadRoute("src/app/api/admin/settings/chatbot/route.ts");
const { GET } = loadRoute("src/app/api/ai/settings/route.ts");
function request(slogan = "你好！", image, reset = false) {
  const form = new FormData();
  form.set("slogan", slogan);
  if (image) form.set("image", image);
  form.set("resetImage", String(reset));
  return new NextRequest("http://localhost/api/admin/settings/chatbot", { method: "PUT", body: form });
}
(async () => {
  assert.equal((await GET()).status, 401);
  assert.equal((await PUT(request())).status, 401);
  session = { user: { id: "student", role: "student" } };
  assert.equal((await PUT(request())).status, 403);
  assert.equal((await GET()).status, 200);
  session.user.role = "teacher";
  for (const slogan of ["", "hello", "中".repeat(301)]) {
    assert.equal((await PUT(request(slogan))).status, 400);
  }
  assert.equal((await PUT(request("你好", new File(["<svg/>"], "bad.svg", { type: "image/svg+xml" })))).status, 400);
  assert.equal((await PUT(request("你好", new File([Buffer.alloc(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" })))).status, 400);
  generatedAudio = null;
  assert.equal((await PUT(request())).status, 502);
  assert.equal(saved, undefined, "TTS failure must not save incomplete settings");
  generatedAudio = "audio/sentences/greeting.mp3";
  assert.equal((await PUT(request("  你好！  "))).status, 200);
  assert.equal(saved.update.chatbotSlogan, "你好！");
  assert.equal(saved.update.chatbotAudioKey, generatedAudio);
  assert.equal(saved.update.chatbotImageKey, undefined, "Slogan-only edits preserve the current image");
  assert.equal((await PUT(request("你好！", undefined, true))).status, 200);
  assert.equal(saved.update.chatbotImageKey, null, "Reset restores the default mascot");
  assert.equal((await PUT(request("你好！", new File(["test-image"], "mascot.png", { type: "image/png" })))).status, 200);
  assert.match(saved.update.chatbotImageKey, /^images\/chatbot\/.+\.png$/);
  assert.equal(uploads, 1);
  console.log("Chatbot API checks passed: auth, roles, validation, TTS failure, save, image preservation/upload/reset.");
})().catch((err) => { console.error(err); process.exitCode = 1; });
