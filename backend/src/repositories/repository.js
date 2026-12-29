import { env } from "../config/env.js";
import { mockRepository } from "./mockRepository.js";
import { mongoRepository } from "./mongoRepository.js";

export function createRepository() {
  if (env.databaseMode === "mock") return mockRepository;
  if (env.databaseMode === "mongodb") return mongoRepository;
  throw new Error("Unsupported DATABASE_MODE. Use 'mock' or 'mongodb'.");
}

export const repository = createRepository();
