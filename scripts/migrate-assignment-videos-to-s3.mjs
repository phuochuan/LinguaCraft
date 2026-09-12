import { readFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { s3ObjectExists, uploadPrivateObject } from "./lib/s3-storage.mjs";
import keyHelpers from "../src/lib/s3-object-key.cjs";

const prisma = new PrismaClient();
const LOCAL_VIDEO_PREFIX = "/uploads/videos/";

function localVideoPath(reference) {
  if (!reference.startsWith(LOCAL_VIDEO_PREFIX)) return null;
  const fileName = basename(reference);
  if (!fileName || reference !== `${LOCAL_VIDEO_PREFIX}${fileName}`) {
    throw new Error(`Invalid local video reference: ${reference}`);
  }
  return { fileName, path: join(process.cwd(), "public", "uploads", "videos", fileName) };
}

async function main() {
  const submissions = await prisma.submission.findMany({
    where: { mediaUrls: { isEmpty: false } },
    select: { id: true, userId: true, mediaUrls: true },
  });

  let migratedFiles = 0;
  let updatedSubmissions = 0;

  for (const submission of submissions) {
    let changed = false;
    const migratedReferences = [];

    for (const reference of submission.mediaUrls) {
      const local = localVideoPath(reference);
      if (!local) {
        migratedReferences.push(reference);
        continue;
      }

      const key = keyHelpers.buildUploadedObjectKey({
        directory: `videos/assignments/${submission.userId}`,
        label: `legacy-${local.fileName.slice(0, -extname(local.fileName).length)}`,
        originalFilename: local.fileName,
      });

      if (!(await s3ObjectExists(key))) {
        await uploadPrivateObject({
          key,
          body: await readFile(local.path),
          contentType: local.fileName.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4",
        });
        migratedFiles += 1;
      }

      migratedReferences.push(key);
      changed = true;
    }

    if (changed) {
      await prisma.submission.update({
        where: { id: submission.id },
        data: { mediaUrls: migratedReferences },
      });
      updatedSubmissions += 1;
    }
  }

  console.log(`Migrated ${migratedFiles} video file(s); updated ${updatedSubmissions} submission(s).`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
