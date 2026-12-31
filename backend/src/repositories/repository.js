import { env } from "../config/env.js";
import { mockRepository } from "./mockRepository.js";
import { postgresRepository } from "./postgresRepository.js";

export function createRepository() {
  if (env.databaseMode === "mock" && env.nodeEnv === "test") return mockRepository;
  if (env.databaseMode === "postgres") return postgresRepository;
  throw new Error("DATABASE_MODE must be 'postgres'; the mock repository is reserved for tests.");
}

export const repository = createRepository();
