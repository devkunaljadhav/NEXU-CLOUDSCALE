import express from "express";
import { env } from "../config/env.js";
import { repository } from "../repositories/repository.js";

const router = express.Router();

router.get("/", async (req, res, next) => {
  try {
    const health = await repository.health();
    res.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      databaseMode: health.databaseMode,
      databaseConnected: health.databaseConnected
    });
  } catch (error) {
    next(error);
  }
});

export default router;
