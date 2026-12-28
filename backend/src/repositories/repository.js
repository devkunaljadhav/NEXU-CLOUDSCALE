import { env } from "../config/env.js";
import { mockRepository } from "./mockRepository.js";

export function createRepository() {
  if (env.databaseMode === "mock") return mockRepository;
  throw new Error("Only mock database mode is implemented in this phase.");
}

export const repository = createRepository();
