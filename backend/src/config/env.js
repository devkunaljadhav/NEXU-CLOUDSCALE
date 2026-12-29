import dotenv from "dotenv";

dotenv.config();

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  databaseMode: (process.env.DATABASE_MODE || "mock").toLowerCase(),
  mongoUri: process.env.MONGODB_URI || "",
  isMongoMode: (process.env.DATABASE_MODE || "mock").toLowerCase() === "mongodb"
};
