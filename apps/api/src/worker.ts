import { Worker } from "bullmq";
import { Redis } from "ioredis";
import { config } from "./config.js";
import { closeDb, collection, connectDb, type ChunkRecord, type DocumentRecord } from "./db.js";
import { embedMany } from "./ai.js";
import { chunkText } from "./retrieval.js";

const connection = new Redis(config.redisUrl, { maxRetriesPerRequest: null, enableReadyCheck: true });

async function start(): Promise<void> {
  await connectDb(config.mongoUri);
  const worker = new Worker<{ documentId: string }>("mentor-document-indexing", async (job) => {
    const docs = collection<DocumentRecord>("documents");
    const chunks = collection<ChunkRecord>("chunks");
    const document = await docs.findOne({ _id: job.data.documentId });
    if (!document) throw new Error(`Document ${job.data.documentId} no longer exists`);
    await docs.updateOne({ _id: document._id }, { $set: { status: "processing", updatedAt: new Date(), error: undefined } });

    try {
      const texts = chunkText(document.text);
      await chunks.deleteMany({ documentId: document._id });
      const now = new Date();
      const records: ChunkRecord[] = [];
      for (let offset = 0; offset < texts.length; offset += 32) {
        const batch = texts.slice(offset, offset + 32);
        const embeddings = await embedMany(batch);
        batch.forEach((text, index) => {
          const record: ChunkRecord = {
            _id: `${document._id}:${offset + index}`,
            documentId: document._id,
            documentName: document.name,
            text,
            createdAt: now
          };
          const embedding = embeddings?.[index];
          if (embedding?.length) record.embedding = embedding;
          records.push(record);
        });
      }
      if (records.length) await chunks.insertMany(records, { ordered: true });
      await docs.updateOne({ _id: document._id }, { $set: { status: "ready", updatedAt: new Date() }, $unset: { error: "" } });
      await connection.incr("mentordesk:knowledge:version");
      return { indexedChunks: records.length };
    } catch (error) {
      const maxAttempts = Number(job.opts.attempts ?? 1);
      if (job.attemptsMade + 1 >= maxAttempts) {
        await docs.updateOne({ _id: document._id }, { $set: { status: "failed", updatedAt: new Date(), error: "Indexing failed; retry from the document list." } });
      }
      throw error;
    }
  }, { connection, concurrency: 3 });

  worker.on("completed", (job, result) => console.info("document indexed", { id: job.id, ...result }));
  worker.on("failed", (job, error) => console.error("document indexing failed", { id: job?.id, message: error.message }));
  const shutdown = async () => {
    await worker.close();
    await connection.quit();
    await closeDb();
    process.exit(0);
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

start().catch(async (error) => {
  console.error("worker failed to start", error);
  await connection.quit();
  await closeDb();
  process.exit(1);
});
