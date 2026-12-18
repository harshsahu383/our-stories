import assert from 'node:assert/strict';
import { once } from 'node:events';
import http from 'node:http';
import test from 'node:test';
import jwt from 'jsonwebtoken';

test('upload and replay a private recording across a storage outage', async t => {
  let timeoutsLeft = 2;
  const attempts = [];
  const objects = new Map();
  const storage = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const key = req.url.split('?')[0];
    attempts.push({ method: req.method, key });
    if (timeoutsLeft > 0) {
      timeoutsLeft--;
      res.writeHead(544, { 'Content-Type': 'application/xml' });
      res.end('<Error><Code>DatabaseTimeout</Code></Error>');
      return;
    }
    if (req.method === 'PUT') {
      objects.set(key, Buffer.concat(chunks));
      res.end();
    } else {
      res.end(objects.get(key));
    }
  });
  storage.listen(0, '127.0.0.1');
  t.after(() => storage.close());
  await once(storage, 'listening');

  Object.assign(process.env, {
    NODE_ENV: 'test', PORT: '0', JWT_SECRET: 'test-only',
    EMAIL_FROM: 'test@example.invalid', BREVO_API_KEY: 'test',
    STORAGE_DRIVER: 's3', S3_BUCKET: 'test', S3_REGION: 'us-east-1',
    S3_ACCESS_KEY_ID: 'test', S3_SECRET_ACCESS_KEY: 'test',
    S3_ENDPOINT: `http://127.0.0.1:${storage.address().port}/storage/v1/s3`,
  });
  let saved;
  const processRecording = t.mock.fn();
  t.mock.module('../src/services/recordingProcessor.js', { namedExports: { processRecording } });
  t.mock.module('../src/config/prisma.js', { namedExports: { prisma: {
    user: { findUnique: async ({ where }) => ({ id: where.id, role: 'RECIPIENT', tokenVersion: 0 }) },
    storySession: { findFirst: async () => ({ id: 'session' }) },
    storyPrompt: { findFirst: async () => ({ id: 'prompt' }) },
    recording: {
      findFirst: async ({ where }) => {
        if (where.session && where.session.userId !== 'owner') return null;
        return saved;
      },
      create: async ({ data }) => { saved = data; return data; },
    },
  } } });
  const { server } = await import('../src/server.js');
  t.after(() => server.close());
  if (!server.listening) await once(server, 'listening');
  const api = `http://127.0.0.1:${server.address().port}/api`;
  const headers = sub => ({ Authorization: `Bearer ${jwt.sign({ sub }, process.env.JWT_SECRET)}` });
  const upload = audio => {
    const body = new FormData();
    body.append('storyPromptId', 'prompt');
    body.append('answerType', 'MAIN');
    body.append('audio', new Blob([audio], { type: 'audio/m4a' }), 'voice.m4a');
    return fetch(`${api}/sessions/session/recordings`, { method: 'POST', headers: headers('owner'), body });
  };
  const audio = Buffer.from([0, 1, 2, 3, 255]);
  assert.equal((await upload('')).status, 400);
  const failure = await upload(audio);
  assert.equal(failure.status, 503);
  assert.match((await failure.json()).error, /storage/i);
  assert.equal(saved, undefined);
  assert.equal(processRecording.mock.callCount(), 0);

  assert.equal(attempts.length, 2);
  timeoutsLeft = 1;
  assert.equal((await upload(audio)).status, 201);
  assert.equal(attempts.length, 4);
  assert.deepEqual(attempts[2], attempts[3]);
  const retry = await upload(audio);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).recording.id, saved.id);
  assert.equal((await upload('another take')).status, 409);
  assert.equal(objects.size, 1);
  assert.equal(processRecording.mock.callCount(), 1);

  const listen = sub => fetch(`${api}/recordings/${saved.id}/audio`, { headers: headers(sub) });
  assert.equal((await listen('stranger')).status, 404);
  timeoutsLeft = 2;
  assert.equal((await listen('owner')).status, 503);
  timeoutsLeft = 1;
  const result = await listen('owner');
  assert.equal(attempts.length, 8);
  assert.equal(result.status, 200);
  assert.deepEqual(Buffer.from(await result.arrayBuffer()), audio);
});
