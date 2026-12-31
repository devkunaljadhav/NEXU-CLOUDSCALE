import { randomUUID } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { env } from "../config/env.js";
import { ApiError } from "./ApiError.js";

export async function uploadBanner(eventId, file) {
  if (!env.s3BucketName || !env.awsRegion) {
    throw new ApiError(503, "Banner uploads require AWS_REGION and S3_BUCKET_NAME");
  }

  const key = `events/${eventId}-${randomUUID()}${extensionFor(file.mimetype)}`;
  const client = new S3Client({ region: env.awsRegion });

  try {
    await client.send(new PutObjectCommand({
      Bucket: env.s3BucketName,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype
    }));
  } catch {
    throw new ApiError(502, "Banner upload to S3 failed");
  }

  if (env.s3PublicBaseUrl) {
    return `${env.s3PublicBaseUrl.replace(/\/$/, "")}/${key}`;
  }
  return `https://${env.s3BucketName}.s3.${env.awsRegion}.amazonaws.com/${key}`;
}

function extensionFor(mimetype) {
  return mimetype === "image/png" ? ".png" : mimetype === "image/webp" ? ".webp" : ".jpg";
}
