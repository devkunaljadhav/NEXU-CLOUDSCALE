import dotenv from "dotenv";
import { readFileSync } from "node:fs";

dotenv.config();

const mongoUriFile = process.env.MONGODB_URI_FILE;
const mongoUri = process.env.MONGODB_URI ||
  (mongoUriFile ? readFileSync(mongoUriFile, "utf8").trim() : "");

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  databaseMode: (process.env.DATABASE_MODE || "mock").toLowerCase(),
  mongoUri,
  isMongoMode: (process.env.DATABASE_MODE || "mock").toLowerCase() === "mongodb"
};
