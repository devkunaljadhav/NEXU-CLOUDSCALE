import { afterEach, describe, expect, jest, test } from "@jest/globals";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { env } from "../src/config/env.js";
import { uploadBanner } from "../src/utils/storage.js";

const originalBucket = env.s3BucketName;
const originalRegion = env.awsRegion;
const originalPublicBaseUrl = env.s3PublicBaseUrl;

afterEach(() => {
  jest.restoreAllMocks();
  env.s3BucketName = originalBucket;
  env.awsRegion = originalRegion;
  env.s3PublicBaseUrl = originalPublicBaseUrl;
});

describe("S3 banner storage", () => {
  test("requires an S3 bucket instead of falling back to local disk", async () => {
    env.s3BucketName = "";
    env.awsRegion = "us-east-1";

    await expect(uploadBanner("event-1", {
      mimetype: "image/png",
      buffer: Buffer.from("image")
    })).rejects.toMatchObject({
      statusCode: 503,
      message: "Banner uploads require AWS_REGION and S3_BUCKET_NAME"
    });
  });

  test("uploads the banner to S3 and returns the configured CDN URL", async () => {
    env.s3BucketName = "nexu-banners";
    env.awsRegion = "us-east-1";
    env.s3PublicBaseUrl = "https://cdn.example.com/";
    const send = jest.spyOn(S3Client.prototype, "send").mockResolvedValue({});

    const url = await uploadBanner("event-1", {
      mimetype: "image/png",
      buffer: Buffer.from("image")
    });

    expect(url).toMatch(/^https:\/\/cdn\.example\.com\/events\/event-1-.+\.png$/);
    expect(send).toHaveBeenCalledTimes(1);
    const command = send.mock.calls[0][0];
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input).toMatchObject({
      Bucket: "nexu-banners",
      ContentType: "image/png",
      Body: Buffer.from("image")
    });
  });
});
