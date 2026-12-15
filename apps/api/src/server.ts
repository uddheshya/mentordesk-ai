import { createHash, randomUUID } from "node:crypto";
import Fastify from "fastify";
import { z } from "zod";
import { config } from "./config.js";
import { closeDb, collection, connectDb, type DocumentRecord, type MentorRequestRecord } from "./db.js";
import { askModel, mentorRequestSchema, type MentorRequestArgs } from "./ai.js";
import { indexQueue, redis, closeQueue } from "./queue.js";
import { retrieve } from "./retrieval.js";

const app = Fastify({ logger: true, bodyLimit: 1_100_000 });
const documentInput = z.object({
  name: z.string().trim().min(1).max(120),
  text: z.string().trim().min(30).max(1_000_000)
});
const chatInput = z.object({ question: z.string().trim().min(3).max(1_200) });

app.addHook("onRequest", async (request, reply) => {
  const origin = request.headers.origin;
  if (origin === config.webOrigin) {
    reply.header("access-control-allow-origin", origin);
    reply.header("access-control-allow-methods", "GET,POST,OPTIONS");
    reply.header("access-control-allow-headers", "content-type");
    reply.header("vary", "origin");
  }
  if (request.method === "OPTIONS") return reply.code(204).send();
});

app.setErrorHandler((error, request, reply) => {
  request.log.error({ err: error }, "request failed");
  reply.code(500).send({ error: "Something went wrong. Please retry." });
});

app.get("/api/health", async (_request, reply) => {
  const [mongo, redisState] = await Promise.all([
    collection<DocumentRecord>("documents").estimatedDocumentCount().then(() => "ok").catch(() => "error"),
    redis.ping().then(() => "ok").catch(() => "error")
  ]);
  const healthy = mongo === "ok" && redisState === "ok";
  return reply.code(healthy ? 200 : 503).send({ status: healthy ? "ok" : "degraded", mongo, redis: redisState });
});

app.get("/api/documents", async () => {
  const documents = await collection<DocumentRecord>("documents")
    .find({}, { projection: { text: 0 } }).sort({ createdAt: -1 }).limit(50).toArray();
  return { documents: documents.map(({ _id, name, status, createdAt, error }) => ({ _id, name, status, createdAt, error })) };
});

app.post("/api/documents", async (request, reply) => {
  const parsed = documentInput.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? "Invalid document." });
  const now = new Date();
  const document: DocumentRecord = {
    _id: randomUUID(), name: parsed.data.name, text: parsed.data.text,
    status: "queued", createdAt: now, updatedAt: now
  };
  const documents = collection<DocumentRecord>("documents");
  await documents.insertOne(document);
  try {
    await indexQueue.add("index-document", { documentId: document._id }, { jobId: document._id });
  } catch (error) {
    await documents.deleteOne({ _id: document._id });
    request.log.error({ err: error }, "could not queue document indexing");
    return reply.code(503).send({ error: "The indexing queue is unavailable. Please retry." });
  }
  await redis.incr("mentordesk:knowledge:version").catch((error: unknown) => request.log.warn({ err: error }, "could not invalidate answer cache"));
  return reply.code(202).send({ document: { _id: document._id, name: document.name, status: document.status } });
});

app.get("/api/mentor-requests", async () => {
  const requests = await collection<MentorRequestRecord>("mentor_requests").find({}).sort({ createdAt: -1 }).limit(20).toArray();
  return { requests };
});

app.post("/api/chat", async (request, reply) => {
  const parsed = chatInput.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? "Enter a question." });
  const question = parsed.data.question;
  const cacheable = !/\b(request|book|schedule|arrange|ask)\b.{0,50}\b(mentor|follow.?up|review|session)\b/i.test(question);
  const indexVersion = await redis.get("mentordesk:knowledge:version") ?? "0";
  const cacheKey = `mentordesk:answer:${indexVersion}:${createHash("sha256").update(question.toLowerCase()).digest("hex")}`;

  if (cacheable) {
    const cached = await redis.get(cacheKey);
    if (cached) return { ...JSON.parse(cached), cached: true };
  }

  const sources = await retrieve(question);
  try {
    const response = await askModel(question, sources, async (args: MentorRequestArgs) => {
      const valid = mentorRequestSchema.parse(args);
      const requestId = randomUUID();
      await collection<MentorRequestRecord>("mentor_requests").insertOne({
        _id: requestId, ...valid, status: "open", source: "assistant", createdAt: new Date()
      });
      return { requestId };
    });
    const result = { ...response, sources, cached: false, mode: config.openAiKey ? "live" : "demo" };
    if (cacheable && !response.requestId) await redis.set(cacheKey, JSON.stringify(result), "EX", 180);
    return result;
  } catch (error) {
    request.log.error({ err: error }, "answer generation failed");
    return reply.code(502).send({ error: "The assistant could not complete this request. Check the model configuration and retry." });
  }
});

async function start(): Promise<void> {
  await connectDb(config.mongoUri);
  await app.listen({ port: config.port, host: "0.0.0.0" });
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    await closeDb();
    await closeQueue();
    process.exit(0);
  });
}

start().catch(async (error) => {
  app.log.error(error);
  await closeDb();
  await closeQueue();
  process.exit(1);
});
