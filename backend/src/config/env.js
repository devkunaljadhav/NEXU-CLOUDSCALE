import dotenv from "dotenv";

dotenv.config();

const nodeEnv = process.env.NODE_ENV || "development";

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv,
  databaseMode: (process.env.DATABASE_MODE || (nodeEnv === "test" ? "mock" : "postgres")).toLowerCase(),
  databaseUrl: process.env.DATABASE_URL || "",
  redisUrl: process.env.REDIS_URL || "",
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "development-access-secret-change-me",
  jwtAccessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  awsRegion: process.env.AWS_REGION || "",
  s3BucketName: process.env.S3_BUCKET_NAME || "",
  s3PublicBaseUrl: process.env.S3_PUBLIC_BASE_URL || "",
  adminEmail: process.env.ADMIN_EMAIL || "",
  adminPassword: process.env.ADMIN_PASSWORD || ""
};
