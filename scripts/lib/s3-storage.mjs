import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

function getConfig() {
  const config = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID?.trim() || "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY?.trim() || "",
    region: process.env.AWS_REGION?.trim() || "",
    bucket: process.env.AWS_S3_BUCKET?.trim() || "",
  };
  if (Object.values(config).some((value) => !value)) {
    throw new Error("S3 storage is not configured; check AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, and AWS_S3_BUCKET");
  }
  return config;
}

let client;
let config;

function storage() {
  config ??= getConfig();
  client ??= new S3Client({
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  return { client, config };
}

export async function s3ObjectExists(key) {
  const current = storage();
  try {
    await current.client.send(new HeadObjectCommand({ Bucket: current.config.bucket, Key: key }));
    return true;
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 404 || error?.name === "NotFound") return false;
    throw error;
  }
}

export async function uploadPrivateObject({ key, body, contentType }) {
  const current = storage();
  await current.client.send(new PutObjectCommand({
    Bucket: current.config.bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: "private, max-age=31536000, immutable",
  }));
  return key;
}
