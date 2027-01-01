import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { querySurvey } from '../worker/survey.mjs';
import worker from '../worker/index.mjs';

test('Access denies API and static files before contacting either binding', async () => {
  for (const path of ['/api/survey', '/assets/app.js', '/']) {
    const response = await worker.fetch(new Request('https://dashboard.example.com' + path, {
      headers: { 'Cf-Access-Authenticated-User-Email': 'admin@example.com' },
    }), {});
    assert.equal(response.status, 403);
    assert.match(response.headers.get('Cache-Control'), /no-store/);
  }
});

test('survey uses valid answers, conditional eligibility and separate versions', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../../survey-worker/migrations/0001_survey_responses.sql', import.meta.url), 'utf8'));
  const insert = db.prepare("INSERT INTO survey_responses VALUES (?, '2026-12-20', ?, '0.25.0', 'windows', 'pt-BR', 'trial_expired', ?, '{}', '')");
  insert.run('synthetic-1', 2, '{"purchase_barrier":"price","price_reason":"budget","generators":["comfyui","forge"]}');
  insert.run('synthetic-2', 2, '{"purchase_barrier":"price","price_reason":null,"generators":["forge"]}');
  insert.run('synthetic-3', 2, '{"purchase_barrier":"time","time_reason":"busy"}');
  insert.run('synthetic-4', 1, '{"purchase_barrier":"price"}');
  const d1 = { prepare: sql => ({ bind: (...args) => () => ({ results: db.prepare(sql).all(...args) }) }),
    batch: async statements => statements.map(execute => execute()) };
  const result = await querySurvey(d1, new URLSearchParams());
  assert.equal(result.total, 3);
  assert.deepEqual(result.stats.find(item => item.id === 'price_reason'),
    { id: 'price_reason', eligible: 2, answered: 1, options: [['budget', 1]] });
  const filtered = await querySurvey(d1, new URLSearchParams({ question: 'generators', option: 'forge' }));
  assert.equal(filtered.total, 2);
  assert.equal((await querySurvey(d1, new URLSearchParams({ version: '1' }))).total, 1);
  db.close();
});

test('Access gate verifies the signature and rejects tokens with altered claims', async context => {
  const issuer = 'https://synthetic.cloudflareaccess.com';
  const audience = 'synthetic-dashboard';
  const email = 'tester@example.com';
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
  const { publicKey, privateKey } = await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', publicKey);
  context.mock.method(globalThis, 'fetch', async () => Response.json({ keys: [{ ...jwk, kid: 'synthetic' }] }));
  const encode = object => Buffer.from(JSON.stringify(object)).toString('base64url');
  const header = encode({ alg: 'RS256', kid: 'synthetic' });
  const claims = { iss: issuer, aud: [audience], email, exp: Date.now() / 1000 + 60 };
  const payload = encode(claims);
  const signature = Buffer.from(await crypto.subtle.sign(algorithm.name, privateKey,
    new TextEncoder().encode(header + '.' + payload))).toString('base64url');
  const env = { ACCESS_ISSUER: issuer, ACCESS_AUDIENCE: audience, ACCESS_EMAIL: email,
    ASSETS: { fetch: async () => new Response('synthetic page') } };
  const request = value => new Request('https://dashboard.example.com', {
    headers: { 'Cf-Access-Jwt-Assertion': [header, value, signature].join('.') },
  });
  assert.equal((await worker.fetch(request(payload), env)).status, 200);
  assert.equal((await worker.fetch(request(encode({ ...claims, exp: claims.exp + 5 })), env)).status, 403);
  assert.equal((await worker.fetch(request(payload), { ...env, ACCESS_EMAIL: 'other@example.com' })).status, 403);
});
