import { Queue } from "bullmq";
import IORedis from "ioredis";
import { env } from "../config/env.js";

export function createRedisConnection() {
  if (!env.redisUrl) return null;
  return new IORedis(env.redisUrl, { maxRetriesPerRequest: null });
}

export function createBookingQueue() {
  if (!env.redisUrl) return null;
  return new Queue("booking-confirmation", {
    connection: createRedisConnection(),
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: 100,
      removeOnFail: 100
    }
  });
}

export async function redisHealth() {
  if (!env.redisUrl) return { redisConnected: env.databaseMode !== "postgres" };
  const connection = new IORedis(env.redisUrl, {
    connectTimeout: 1000,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null
  });
  let timeout;
  try {
    await Promise.race([
      connection.ping(),
      new Promise((resolve, reject) => {
        timeout = setTimeout(() => reject(new Error("Redis health check timed out")), 1500);
      })
    ]);
    return { redisConnected: true };
  } catch {
    return { redisConnected: false };
  } finally {
    clearTimeout(timeout);
    connection.disconnect();
  }
}
