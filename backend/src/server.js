import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { createBookingQueue } from "./queues/bookingQueue.js";
import { prisma } from "./config/database.js";

async function start() {
  if (env.databaseMode === "postgres" && !env.redisUrl) {
    throw new Error("REDIS_URL is required when DATABASE_MODE=postgres");
  }
  if (env.nodeEnv === "production" && !process.env.JWT_ACCESS_SECRET) {
    throw new Error("JWT_ACCESS_SECRET must be set in production");
  }
  await connectDatabase();
  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`NEXU CloudScale API listening on http://localhost:${env.port}`);
  });

  const bookingQueue = createBookingQueue();
  let outboxTimer;
  if (bookingQueue && env.databaseMode === "postgres") {
    const publishOutbox = async () => {
      const now = new Date();
      const staleProcessingBefore = new Date(now.getTime() - 60_000);
      const events = await prisma.outboxEvent.findMany({
        where: {
          OR: [
            { status: "PENDING", availableAt: { lte: now } },
            { status: "PROCESSING", updatedAt: { lte: staleProcessingBefore } }
          ]
        },
        take: 50,
        orderBy: { createdAt: "asc" }
      });
      for (const event of events) {
        const claim = await prisma.outboxEvent.updateMany({
          where: {
            id: event.id,
            OR: [
              { status: "PENDING", availableAt: { lte: now } },
              { status: "PROCESSING", updatedAt: { lte: staleProcessingBefore } }
            ]
          },
          data: { status: "PROCESSING", attempts: { increment: 1 } }
        });
        if (claim.count !== 1) continue;
        try {
          await bookingQueue.add("confirm", event.payload, { jobId: event.id });
        } catch (error) {
          await prisma.outboxEvent.update({
            where: { id: event.id },
            data: { status: "PENDING", lastError: error.message }
          });
        }
      }
    };
    const pollOutbox = () => publishOutbox().catch((error) => {
      console.error("Failed to publish booking outbox events", error.message);
    });
    outboxTimer = setInterval(pollOutbox, 1000);
    pollOutbox();
  }

  const shutdown = async () => {
    server.close(async () => {
      if (outboxTimer) clearInterval(outboxTimer);
      await bookingQueue?.close();
      await disconnectDatabase();
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((error) => {
  console.error("Failed to start NEXU CloudScale API:", error.message);
  process.exit(1);
});
