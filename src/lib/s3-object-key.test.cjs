const assert = require("node:assert/strict");
const {
  appendDuplicateSuffix,
  buildContentObjectKey,
  buildUploadedObjectKey,
  sanitizeS3FilenameStem,
} = require("./s3-object-key.cjs");

assert.equal(
  buildContentObjectKey({ directory: "audio/words", text: "你好", extension: "mp3" }),
  "audio/words/你好.mp3",
);
assert.equal(
  buildContentObjectKey({ directory: "audio/sentences", text: "  你好，我叫小明  ", extension: "mp3" }),
  "audio/sentences/你好，我叫小明.mp3",
);
assert.equal(
  buildUploadedObjectKey({ directory: "images/words", originalFilename: "苹果.JPG" }),
  "images/words/苹果.jpg",
);
assert.equal(appendDuplicateSuffix("audio/words/你好.mp3", 2), "audio/words/你好_2.mp3");
assert.equal(sanitizeS3FilenameStem("  学习   中文  "), "学习_中文");

const sanitizedUnsafe = buildContentObjectKey({
  directory: "audio/words",
  text: "你/好\\测试\u0000",
  extension: "mp3",
});
assert.match(sanitizedUnsafe, /^audio\/words\/你-好-测试_safe-[a-f0-9]{8}\.mp3$/u);
assert.ok(!sanitizedUnsafe.includes("\\"));
assert.ok(!sanitizedUnsafe.includes("\u0000"));

console.log("S3 object key tests passed");
