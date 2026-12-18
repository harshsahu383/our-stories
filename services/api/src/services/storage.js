import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand
} from '@aws-sdk/client-s3';

const driver = process.env.STORAGE_DRIVER || 'local';
const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');

let s3;
if (driver === 's3') {
  const required = [
    'S3_BUCKET',
    'S3_ENDPOINT',
    'S3_REGION',
    'S3_ACCESS_KEY_ID',
    'S3_SECRET_ACCESS_KEY'
  ];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) {
    throw new Error(`Missing S3 storage configuration: ${missing.join(', ')}`);
  }

  s3 = new S3Client({
    // Bound retries during a storage outage. The app can retry the same take.
    maxAttempts: 2,
    region: process.env.S3_REGION,
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY
    }
  });
}

export class AudioStorageError extends Error {
  constructor(cause) {
    const missing = cause.code === 'ENOENT' || cause.name === 'NoSuchKey';
    super(missing ? 'Audio file not found.' : 'Audio storage is temporarily unavailable. Please try again shortly.', { cause });
    this.status = missing ? 404 : 503;
  }
}

async function sendAudioCommand(command) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await s3.send(command);
    } catch (error) {
      // The S3 SDK doesn't classify Supabase's 544 as a transient error.
      // Reuse the same key and buffered body for a single retry.
      if (attempt === 1 && error.$metadata?.httpStatusCode === 544 &&
          error.$metadata.attempts === 1) {
        await delay(500 + Math.random() * 500);
        continue;
      }
      throw new AudioStorageError(error);
    }
  }
}

function resolveLocalKey(key) {
  const filePath = path.resolve(uploadDir, key);
  if (filePath === uploadDir || !filePath.startsWith(uploadDir + path.sep)) {
    throw new Error('Invalid recording storage path.');
  }
  return filePath;
}

export async function saveAudio(file) {
  const ext = path.extname(file.originalname || '') || '.m4a';
  const key = `recordings/${new Date().toISOString().slice(0, 10)}/${randomUUID()}${ext}`;

  if (driver === 's3') {
    await sendAudioCommand(new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype
    }));
    return { key, url: `s3://${process.env.S3_BUCKET}/${key}` };
  }

  const filePath = resolveLocalKey(key);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, file.buffer, { mode: 0o600 });
  return { key, url: `/uploads/${key}` };
}

/**
 * Reads a private recording from the configured storage driver.
 * The S3 bucket must remain private; access is mediated by the API.
 */
export async function getAudioBuffer(key) {
  if (!key) throw new Error('Recording storage key is missing.');

  if (driver === 's3') {
    const response = await sendAudioCommand(new GetObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key
    }));
    if (!response.Body) throw new Error('Stored audio object has no content.');
    return Buffer.from(await response.Body.transformToByteArray());
  }

  return fs.readFile(resolveLocalKey(key));
}
