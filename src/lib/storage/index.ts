import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { r2Configured } from "@/lib/env";
import { safeErrorMessage } from "@/lib/errors";
import { assertSafeKey } from "@/lib/storage/key";

function localRoot(): string {
  const configured = process.env.LOCAL_UPLOAD_DIR?.trim();
  if (configured) return path.resolve(/*turbopackIgnore: true*/ configured);
  return path.join(process.cwd(), "data", "uploads");
}

function localPath(key: string): string {
  assertSafeKey(key);
  const full = path.resolve(/*turbopackIgnore: true*/ localRoot(), key);
  const root = path.resolve(/*turbopackIgnore: true*/ localRoot());
  if (full !== root && !full.startsWith(`${root}${path.sep}`)) {
    throw new Error("Unsafe storage key");
  }
  return full;
}

let r2: S3Client | null = null;

function r2Client(): S3Client {
  if (r2) return r2;
  const accountId = process.env.R2_ACCOUNT_ID?.trim() ?? "";
  const endpoint =
    process.env.R2_ENDPOINT?.trim() || `https://${accountId}.r2.cloudflarestorage.com`;
  r2 = new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    },
  });
  return r2;
}

export function storageLabel(): string {
  if (r2Configured()) return `R2 bucket ${process.env.R2_BUCKET}`;
  return `Local folder ${localRoot()}`;
}

export async function saveUpload(key: string, body: Buffer, mime: string): Promise<void> {
  assertSafeKey(key);
  if (r2Configured()) {
    await r2Client().send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET,
        Key: key,
        Body: body,
        ContentType: mime,
      }),
    );
    return;
  }
  const full = localPath(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
}

export async function readUpload(key: string): Promise<Buffer | null> {
  assertSafeKey(key);
  if (r2Configured()) {
    const response = await r2Client().send(
      new GetObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key }),
    );
    const bytes = await response.Body?.transformToByteArray();
    return bytes ? Buffer.from(bytes) : null;
  }
  try {
    return await readFile(/*turbopackIgnore: true*/ localPath(key));
  } catch {
    return null;
  }
}

export async function removeUpload(key: string): Promise<void> {
  try {
    assertSafeKey(key);
    if (r2Configured()) {
      await r2Client().send(
        new DeleteObjectCommand({ Bucket: process.env.R2_BUCKET, Key: key }),
      );
      return;
    }
    await rm(localPath(key), { force: true });
  } catch (error) {
    console.error(safeErrorMessage(error));
  }
}
