import express from "express";
import { repository } from "../repositories/repository.js";
import { redisHealth } from "../queues/bookingQueue.js";

const router = express.Router();

router.get("/live", (req, res) => {
  res.json({ status: "alive", timestamp: new Date().toISOString() });
});

router.get("/", async (req, res, next) => {
  try {
    const health = await repository.health();
    const redis = await redisHealth();
    res.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      databaseMode: health.databaseMode,
      databaseConnected: health.databaseConnected,
      redisConnected: redis.redisConnected
    });
  } catch (error) {
    next(error);
  }
});

router.get("/ready", async (req, res, next) => {
  try {
    const health = await repository.health();
    const redis = await redisHealth();
    const ready = health.databaseConnected && redis.redisConnected;
    res.status(ready ? 200 : 503).json({
      status: ready ? "ready" : "not_ready",
      timestamp: new Date().toISOString(),
      databaseMode: health.databaseMode,
      databaseConnected: health.databaseConnected,
      redisConnected: redis.redisConnected
    });
  } catch (error) {
    next(error);
  }
});

export default router;
