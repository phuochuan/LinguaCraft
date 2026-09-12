import knowledgeIndex from "../generated/ai-doc-index.json";

export type KnowledgeSource = {
  title: string;
  source: string;
  chunkId: string;
  section: string;
};

type IndexedChunk = (typeof knowledgeIndex.chunks)[number];
type SearchResult = { chunk: IndexedChunk; score: number };

const STOP_WORDS = new Set([
  "a", "ai", "anh", "ban", "bi", "cach", "can", "cho", "co", "cua", "da", "de", "duoc",
  "em", "gi", "hay", "khong", "la", "lam", "mot", "nao", "nhu", "nhung", "o", "roi", "se",
  "the", "thi", "toi", "trang", "tren", "va", "ve", "voi", "website",
]);

function fold(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}

function tokenize(text: string) {
  return fold(text).match(/[a-z0-9_]{2,}/g)?.filter((token) => !STOP_WORDS.has(token)) ?? [];
}

const prepared = knowledgeIndex.chunks.map((chunk) => {
  const tokens = tokenize(`${chunk.title} ${chunk.metadata.section} ${chunk.content}`);
  const frequencies = new Map<string, number>();
  for (const token of tokens) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
  return { chunk, tokens, frequencies };
});
const averageLength = prepared.reduce((sum, item) => sum + item.tokens.length, 0) / Math.max(1, prepared.length);
const documentFrequency = new Map<string, number>();
for (const item of prepared) {
  for (const token of new Set(item.tokens)) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
}

export function retrieveKnowledge(query: string, limit = 5): SearchResult[] {
  const queryTokens = [...new Set(tokenize(query))];
  if (queryTokens.length === 0) return [];
  const normalizedQuery = fold(query);
  const k1 = 1.2;
  const b = 0.75;

  return prepared.map((item) => {
    let score = 0;
    for (const token of queryTokens) {
      const frequency = item.frequencies.get(token) ?? 0;
      if (frequency === 0) continue;
      const containing = documentFrequency.get(token) ?? 0;
      const idf = Math.log(1 + (prepared.length - containing + 0.5) / (containing + 0.5));
      score += idf * ((frequency * (k1 + 1)) / (frequency + k1 * (1 - b + b * item.tokens.length / averageLength)));
    }
    const heading = fold(`${item.chunk.title} ${item.chunk.metadata.section}`);
    if (queryTokens.some((token) => heading.includes(token))) score *= 1.35;
    if (normalizedQuery.length > 5 && fold(item.chunk.content).includes(normalizedQuery)) score *= 1.5;
    return { chunk: item.chunk, score };
  }).filter((result) => result.score > 0.35).sort((a, bResult) => bResult.score - a.score).slice(0, limit);
}

export function toKnowledgeSource(chunk: IndexedChunk): KnowledgeSource {
  return {
    title: chunk.title,
    source: chunk.source,
    chunkId: chunk.id,
    section: chunk.metadata.section,
  };
}
