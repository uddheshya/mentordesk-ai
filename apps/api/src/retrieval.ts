import { collection, type ChunkRecord } from "./db.js";
import { embed, type RetrievedSource } from "./ai.js";

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0; let normA = 0; let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!; normA += a[i]! ** 2; normB += b[i]! ** 2;
  }
  return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

export function lexicalScore(query: string, text: string): number {
  const terms = [...new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])];
  const content = text.toLowerCase();
  if (!terms.length) return 0;
  return terms.reduce((sum, term) => sum + (content.includes(term) ? 1 : 0), 0) / terms.length;
}

export async function retrieve(question: string): Promise<RetrievedSource[]> {
  const chunks = collection<ChunkRecord>("chunks");
  const queryVector = await embed(question).catch(() => undefined);
  if (queryVector && process.env.MONGODB_VECTOR_INDEX) {
    try {
      const vectorResults = await chunks.aggregate<ChunkRecord & { score: number }>([
        { $vectorSearch: { index: process.env.MONGODB_VECTOR_INDEX, path: "embedding", queryVector, numCandidates: 50, limit: 5 } },
        { $project: { _id: 1, documentId: 1, documentName: 1, text: 1, createdAt: 1, score: { $meta: "vectorSearchScore" } } }
      ]).toArray();
      if (vectorResults.length) return vectorResults.map(({ _id, documentName, text, score }) => ({ id: _id, documentName, text, score }));
    } catch {
      // Local MongoDB and collections without an Atlas vector index use the bounded cosine fallback below.
    }
  }
  const docs = await chunks.find({}).limit(1_000).toArray();
  const scored = docs.map((doc) => ({
    id: doc._id,
    documentName: doc.documentName,
    text: doc.text,
    score: queryVector && doc.embedding ? cosine(queryVector, doc.embedding) : lexicalScore(question, doc.text)
  })).filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 5);
  return scored;
}

export function chunkText(input: string, size = 850, overlap = 140): string[] {
  const words = input.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const chunks: string[] = [];
  for (let start = 0; start < words.length; start += size - overlap) {
    const text = words.slice(start, start + size).join(" ");
    if (text) chunks.push(text);
  }
  return chunks;
}
