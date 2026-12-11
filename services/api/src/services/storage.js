import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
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
    region: process.env.S3_REGION,
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY
    }
  });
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
    await s3.send(new PutObjectCommand({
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
    const response = await s3.send(new GetObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: key
    }));
    if (!response.Body) throw new Error('Stored audio object has no content.');
    return Buffer.from(await response.Body.transformToByteArray());
  }

  return fs.readFile(resolveLocalKey(key));
}
