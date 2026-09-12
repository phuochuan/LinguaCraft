import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, "docs", "features");
const OUTPUT = path.join(ROOT, "src", "generated", "ai-doc-index.json");
const MAX_CHARS = 1_800;

function normalize(text) {
  return text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function titleFromMarkdown(markdown, fallback) {
  return markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || fallback;
}

function splitSection(section) {
  if (section.length <= MAX_CHARS) return [section];
  const paragraphs = section.split(/\n\n+/);
  const chunks = [];
  let current = "";
  for (const paragraph of paragraphs) {
    if (current && current.length + paragraph.length + 2 > MAX_CHARS) {
      chunks.push(current.trim());
      current = "";
    }
    current += `${current ? "\n\n" : ""}${paragraph}`;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

function chunkMarkdown(markdown) {
  const lines = normalize(markdown).split("\n");
  const sections = [];
  let heading = "Tổng quan";
  let body = [];
  const flush = () => {
    const text = normalize([`## ${heading}`, ...body].join("\n"));
    if (text.length > 40) sections.push(...splitSection(text));
  };
  for (const line of lines) {
    const match = line.match(/^#{1,3}\s+(.+)$/);
    if (match) {
      if (body.length) flush();
      heading = match[1].trim();
      body = [];
    } else {
      body.push(line);
    }
  }
  if (body.length) flush();
  return sections;
}

const files = (await readdir(DOCS_DIR)).filter((file) => file.endsWith(".md")).sort();
const chunks = [];
for (const file of files) {
  const source = `docs/features/${file}`;
  const markdown = await readFile(path.join(DOCS_DIR, file), "utf8");
  const title = titleFromMarkdown(markdown, file.replace(/\.md$/, ""));
  chunkMarkdown(markdown).forEach((content, chunkIndex) => {
    chunks.push({
      id: createHash("sha256").update(`${source}:${chunkIndex}:${content}`).digest("hex").slice(0, 20),
      documentId: createHash("sha256").update(source).digest("hex").slice(0, 16),
      title,
      source,
      chunkIndex,
      content,
      metadata: { format: "markdown", section: content.match(/^##\s+(.+)$/m)?.[1] || title },
    });
  });
}

const checksum = createHash("sha256").update(JSON.stringify(chunks)).digest("hex");
const index = { version: 1, checksum, generatedAt: new Date().toISOString(), documents: files.length, chunks };
await mkdir(path.dirname(OUTPUT), { recursive: true });
let previousChecksum = "";
try {
  previousChecksum = JSON.parse(await readFile(OUTPUT, "utf8")).checksum || "";
} catch {}
if (previousChecksum === checksum) {
  console.log(`AI knowledge index unchanged (${chunks.length} chunks).`);
} else {
  await writeFile(OUTPUT, `${JSON.stringify(index, null, 2)}\n`, "utf8");
  console.log(`Indexed ${files.length} documents into ${chunks.length} chunks.`);
}
