import { Queue } from "bullmq";
import { Redis } from "ioredis";

export const redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: null,
  enableReadyCheck: true
});

export const indexQueue = new Queue("mentor-document-indexing", {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 1_000 },
    removeOnComplete: { age: 86_400, count: 1_000 },
    removeOnFail: { age: 604_800 }
  }
});

export async function closeQueue(): Promise<void> {
  await indexQueue.close();
  await redis.quit();
}
