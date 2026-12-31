import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";

export const prisma = new PrismaClient();

export async function connectDatabase() {
  if (env.databaseMode !== "postgres") return;
  if (!env.databaseUrl) throw new Error("DATABASE_URL is required when DATABASE_MODE=postgres");
  await prisma.$connect();
}

export async function disconnectDatabase() {
  if (env.databaseMode === "postgres") await prisma.$disconnect();
}

export async function getDatabaseHealth() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { databaseMode: "postgres", databaseConnected: true };
  } catch {
    return { databaseMode: "postgres", databaseConnected: false };
  }
}
