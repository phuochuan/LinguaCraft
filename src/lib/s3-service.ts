import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type PutObjectCommandInput,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { appendDuplicateSuffix } from "./s3-object-key.cjs";

const DEFAULT_PRESIGNED_URL_TTL_SECONDS = 15 * 60;

export type S3UploadInput = {
  key: string;
  body: PutObjectCommandInput["Body"];
  contentType: string;
  cacheControl?: string;
};

export type S3ObjectMetadata = {
  contentLength: number;
  contentType: string | null;
  etag: string | null;
  metadata: Record<string, string>;
};

type S3Config = {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  bucket: string;
};

function readS3Config(): S3Config {
  const config = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID?.trim() ?? "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY?.trim() ?? "",
    region: process.env.AWS_REGION?.trim() ?? "",
    bucket: process.env.AWS_S3_BUCKET?.trim() ?? "",
  };

  const missing = Object.entries(config)
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (missing.length > 0) {
    throw new Error(`S3 storage is not configured (missing ${missing.join(", ")})`);
  }
  return config;
}

function assertObjectKey(key: string): string {
  const normalized = key.trim().replace(/^\/+/, "");
  if (!normalized || normalized.length > 1024 || normalized.includes("..") || /[\u0000-\u001f]/u.test(normalized)) {
    throw new Error("Invalid S3 object key");
  }
  return normalized;
}

export class S3Service {
  private client: S3Client | null = null;
  private config: S3Config | null = null;

  private getConfig(): S3Config {
    if (!this.config) this.config = readS3Config();
    return this.config;
  }

  private getClient(): S3Client {
    if (!this.client) {
      const config = this.getConfig();
      this.client = new S3Client({
        region: config.region,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
      });
    }
    return this.client;
  }

  async upload(input: S3UploadInput): Promise<string> {
    const key = assertObjectKey(input.key);
    const { bucket } = this.getConfig();
    await this.getClient().send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: input.body,
      ContentType: input.contentType,
      CacheControl: input.cacheControl,
    }));
    return key;
  }

  async uploadUnique(input: S3UploadInput, maxAttempts = 100): Promise<string> {
    const baseKey = assertObjectKey(input.key);
    const { bucket } = this.getConfig();
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      const key = attempt === 0 ? baseKey : appendDuplicateSuffix(baseKey, attempt);
      try {
        await this.getClient().send(new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: input.body,
          ContentType: input.contentType,
          CacheControl: input.cacheControl,
          IfNoneMatch: "*",
        }));
        return key;
      } catch (error) {
        const status = typeof error === "object" && error && "$metadata" in error
          ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
          : undefined;
        if (status !== 409 && status !== 412) throw error;
      }
    }
    throw new Error("Unable to allocate a unique S3 object key");
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.getClient().send(new HeadObjectCommand({
        Bucket: this.getConfig().bucket,
        Key: assertObjectKey(key),
      }));
      return true;
    } catch (error) {
      const status = typeof error === "object" && error && "$metadata" in error
        ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
        : undefined;
      if (status === 404 || (error instanceof Error && error.name === "NotFound")) return false;
      throw error;
    }
  }

  async head(key: string): Promise<S3ObjectMetadata | null> {
    try {
      const result = await this.getClient().send(new HeadObjectCommand({
        Bucket: this.getConfig().bucket,
        Key: assertObjectKey(key),
      }));
      return {
        contentLength: result.ContentLength ?? 0,
        contentType: result.ContentType ?? null,
        etag: result.ETag?.replace(/^"|"$/gu, "") ?? null,
        metadata: result.Metadata ?? {},
      };
    } catch (error) {
      const status = typeof error === "object" && error && "$metadata" in error
        ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
        : undefined;
      if (status === 404 || (error instanceof Error && error.name === "NotFound")) return null;
      throw error;
    }
  }

  async getPresignedUploadUrl(
    input: Pick<S3UploadInput, "key" | "contentType" | "cacheControl">,
    expiresIn = 15 * 60,
  ): Promise<string> {
    if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 60 * 60) {
      throw new Error("Invalid presigned upload URL expiry");
    }
    return getSignedUrl(
      this.getClient(),
      new PutObjectCommand({
        Bucket: this.getConfig().bucket,
        Key: assertObjectKey(input.key),
        ContentType: input.contentType,
        CacheControl: input.cacheControl,
        IfNoneMatch: "*",
      }),
      { expiresIn },
    );
  }

  async uploadFile(input: Omit<S3UploadInput, "body"> & { filePath: string }): Promise<string> {
    return this.upload({
      key: input.key,
      body: createReadStream(input.filePath),
      contentType: input.contentType,
      cacheControl: input.cacheControl,
    });
  }

  async downloadToFile(key: string, filePath: string): Promise<void> {
    const result = await this.getClient().send(new GetObjectCommand({
      Bucket: this.getConfig().bucket,
      Key: assertObjectKey(key),
    }));
    if (!result.Body || typeof (result.Body as NodeJS.ReadableStream).pipe !== "function") {
      throw new Error("S3 object body is not a readable stream");
    }
    await pipeline(result.Body as NodeJS.ReadableStream, createWriteStream(filePath, { flags: "wx" }));
  }

  async downloadText(key: string, maxBytes = 10 * 1024 * 1024): Promise<string> {
    if (!Number.isInteger(maxBytes) || maxBytes < 1) throw new Error("Invalid text download size limit");
    const result = await this.getClient().send(new GetObjectCommand({
      Bucket: this.getConfig().bucket,
      Key: assertObjectKey(key),
    }));
    if ((result.ContentLength ?? 0) > maxBytes) throw new Error("S3 text object is too large");
    if (!result.Body) throw new Error("S3 object body is empty");
    const text = await result.Body.transformToString("utf-8");
    if (Buffer.byteLength(text, "utf8") > maxBytes) throw new Error("S3 text object is too large");
    return text;
  }

  async getPresignedUrl(
    key: string,
    expiresIn = DEFAULT_PRESIGNED_URL_TTL_SECONDS,
  ): Promise<string> {
    if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 7 * 24 * 60 * 60) {
      throw new Error("Invalid presigned URL expiry");
    }
    return getSignedUrl(
      this.getClient(),
      new GetObjectCommand({
        Bucket: this.getConfig().bucket,
        Key: assertObjectKey(key),
      }),
      { expiresIn },
    );
  }

  async delete(key: string): Promise<void> {
    await this.getClient().send(new DeleteObjectCommand({
      Bucket: this.getConfig().bucket,
      Key: assertObjectKey(key),
    }));
  }

  objectKeyFromUrl(value: string): string | null {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }

    const { bucket, region } = this.getConfig();
    const virtualHosts = new Set([
      `${bucket}.s3.${region}.amazonaws.com`,
      `${bucket}.s3.amazonaws.com`,
    ]);
    let path = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (!virtualHosts.has(url.hostname)) {
      const pathStyleHosts = new Set([`s3.${region}.amazonaws.com`, "s3.amazonaws.com"]);
      if (!pathStyleHosts.has(url.hostname) || !path.startsWith(`${bucket}/`)) return null;
      path = path.slice(bucket.length + 1);
    }
    return assertObjectKey(path);
  }
}

export const s3Service = new S3Service();
