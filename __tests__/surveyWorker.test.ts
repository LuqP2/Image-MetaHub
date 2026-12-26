// @vitest-environment node
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../packages/survey-worker/src/worker.js';
import { isSurveySubmission, surveyOptions, surveyQuestions, type SurveyAudience } from '../utils/surveyContract.mjs';

const audiences: SurveyAudience[] = ['free', 'trial_active', 'trial_expired', 'pro'];
const uuid = 'c45d298b-51a7-419b-b58d-a9bb96125309';
const url = 'https://survey.test/v1/survey';
const makeSubmission = (audience: SurveyAudience = 'free') => ({
  survey_version: 1,
  submission_id: uuid,
  app_version: '0.24.2',
  platform: 'windows',
  locale: 'pt-BR',
  audience,
  answers: Object.fromEntries(surveyQuestions(audience).map(id => [id, surveyOptions[id][0]])),
  details: {},
  comment: '',
});

describe('survey Worker', () => {
  let db: DatabaseSync;
  const limit = vi.fn();
  const env = {
    SURVEY_RATE_LIMITER: { limit },
    DB: {
      prepare: (sql: string) => ({
        bind: (...values: string[]) => ({
          run: async () => { db.prepare(sql).run(...values); return { success: true }; },
        }),
      }),
    },
  };

  const post = (body: unknown) => worker.fetch(new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.31' },
    body: JSON.stringify(body),
  }), env);
  const rows = () => db.prepare('SELECT * FROM survey_responses').all();

  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    db.exec(readFileSync('packages/survey-worker/migrations/0001_survey_responses.sql', 'utf8'));
    limit.mockReset().mockResolvedValue({ success: true });
  });
  afterEach(() => db.close());

  it.each(audiences)('accepts exactly the seven questions for %s', async audience => {
    const submission = makeSubmission(audience);
    expect(surveyQuestions(audience)).toHaveLength(7);
    expect((await post(submission)).status).toBe(200);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({
      audience,
      answers: JSON.stringify(submission.answers),
      received_day: new Date().toISOString().slice(0, 10),
    });
    expect(rows()[0]).not.toHaveProperty('ip');
    expect(limit).toHaveBeenCalledWith({ key: '192.0.2.31' });
  });

  it('rejects the wrong profile pair, invalid enums, missing and extra keys, all skips and orphan details', async () => {
    const valid = makeSubmission();
    const invalid = [
      { ...valid, answers: makeSubmission('pro').answers },
      { ...valid, answers: { ...valid.answers, improvement: 'invalid' } },
      { ...valid, answers: { ...valid.answers, extra: null } },
      { ...valid, answers: { ...valid.answers, improvement: 42 } },
      { ...valid, answers: { improvement: 'metadata' } },
      { ...valid, answers: Object.fromEntries(Object.keys(valid.answers).map(key => [key, null])) },
      { ...valid, extra: 'synthetic' },
      { ...valid, details: { improvement: 'synthetic' } },
      { ...valid, details: { missing: 'synthetic' } },
      { ...valid, details: [] },
      { ...valid, survey_version: '1' },
      { ...valid, platform: 'android' },
      { ...valid, locale: 'pt' },
      { ...valid, app_version: '0.24.2\n' },
      { ...valid, app_version: '0.24' },
      { ...valid, submission_id: uuid.replace('-419b-', '-119b-') },
    ];
    for (const body of invalid) {
      expect(isSurveySubmission(body)).toBe(false);
      expect((await post(body)).status).toBe(400);
    }
    expect(rows()).toHaveLength(0);
  });

  it('counts Unicode code points for both text limits', async () => {
    const valid = makeSubmission();
    const atLimit = {
      ...valid,
      answers: { ...valid.answers, improvement: 'other' },
      details: { improvement: '😀'.repeat(100) },
      comment: '😀'.repeat(1000),
    };
    expect((await post(atLimit)).status).toBe(200);
    expect((await post({ ...atLimit, comment: atLimit.comment + '😀' })).status).toBe(400);
    expect((await post({ ...atLimit, details: { improvement: '😀'.repeat(101) } })).status).toBe(400);
  });

  it('limits streamed bytes even without a length and rejects the wrong route, method and type', async () => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(16 * 1024));
        controller.enqueue(new Uint8Array(1));
        controller.close();
      },
    });
    const request = new Request(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body, duplex: 'half',
    } as RequestInit);
    expect(request.headers.has('Content-Length')).toBe(false);
    expect((await worker.fetch(request, env)).status).toBe(413);
    expect((await worker.fetch(new Request(new URL('/v1/private', url)), env)).status).toBe(404);
    expect((await worker.fetch(new Request(url), env)).status).toBe(405);
    expect((await worker.fetch(new Request(url, { method: 'POST', body: '{}' }), env)).status).toBe(415);
    expect(rows()).toHaveLength(0);
  });

  it('deduplicates the UUID without replacing the original row and handles limiting and unavailability', async () => {
    const valid = makeSubmission();
    expect((await post(valid)).status).toBe(200);
    expect((await post(valid)).status).toBe(200);
    expect((await post({ ...valid, submission_id: uuid.toUpperCase(), comment: 'changed' })).status).toBe(200);
    expect(rows()).toHaveLength(1);
    expect(rows()[0].comment).toBe('');
    limit.mockResolvedValueOnce({ success: false });
    expect((await post(valid)).status).toBe(429);
    limit.mockRejectedValueOnce(new Error('synthetic'));
    expect((await post(valid)).status).toBe(503);
  });
});
