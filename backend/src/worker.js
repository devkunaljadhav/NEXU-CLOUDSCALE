import { Worker } from "bullmq";
import { env } from "./config/env.js";
import { prisma, connectDatabase, disconnectDatabase } from "./config/database.js";
import { createRedisConnection } from "./queues/bookingQueue.js";

if (!env.redisUrl) throw new Error("REDIS_URL is required to run the booking worker");
await connectDatabase();

const worker = new Worker(
  "booking-confirmation",
  async (job) => {
    const { bookingId } = job.data;
    await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new Error("Booking not found");
      if (booking.status === "PENDING") {
        await tx.booking.updateMany({
          where: { id: bookingId, status: "PENDING" },
          data: { status: "CONFIRMED" }
        });
      }
      await tx.outboxEvent.updateMany({
        where: { bookingId, status: { in: ["PENDING", "PROCESSING"] } },
        data: { status: "COMPLETED", processedAt: new Date() }
      });
    });
  },
  { connection: createRedisConnection(), concurrency: 5 }
);

worker.on("failed", async (job, error) => {
  console.error("Booking confirmation failed", { jobId: job?.id, attemptsMade: job?.attemptsMade, error: error.message });
  if (job && job.attemptsMade >= (job.opts.attempts || 5)) {
    try {
      await prisma.$transaction([
        prisma.booking.updateMany({
          where: { id: job.data.bookingId, status: "PENDING" },
          data: { status: "FAILED" }
        }),
        prisma.outboxEvent.updateMany({
          where: { bookingId: job.data.bookingId },
          data: { status: "FAILED", lastError: error.message }
        })
      ]);
    } catch (updateError) {
      console.error("Failed to mark booking outbox event failed", {
        jobId: job.id,
        error: updateError.message
      });
    }
  }
});

worker.on("completed", (job) => {
  console.log("Booking confirmation completed", { jobId: job.id });
});

async function shutdown() {
  await worker.close();
  await disconnectDatabase();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
