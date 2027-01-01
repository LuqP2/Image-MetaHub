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

