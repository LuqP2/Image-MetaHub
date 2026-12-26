// @vitest-environment node
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../packages/survey-worker/src/worker.js';
import {
  isSurveySubmission, legacySurveyOptions, legacySurveyQuestions, surveyQuestions, type SurveyAudience,
} from '../utils/surveyContract.mjs';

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
  answers: Object.fromEntries(legacySurveyQuestions(audience).map(id => [id, legacySurveyOptions[id][0]])),
  details: {},
  comment: '',
});

const v2Submission = (audience: SurveyAudience, selected: Record<string, string | string[] | null> = {}) => ({
  ...makeSubmission(audience),
  survey_version: 2,
  answers: {
    ...Object.fromEntries(surveyQuestions(audience, selected).map(id => [id, null])),
    first_goal: 'preview',
    ...selected,
  },
});

const followUps = {
  free: ['trial_barrier', 'pro_wish', {
    unaware: 'interest_feature', unexplored: 'interest_feature', enough: 'free_workflow',
    save: 'waiting_trial', interest: 'free_workflow', alternatives: 'competing_tool', no_pay: 'payment_preference',
    concerns: 'trial_concern', previous: 'purchase_barrier', other: 'pro_wish',
  }],
  trial_active: ['useful_feature', 'intent', {
    untested: 'exploration_barrier', blocked: 'blocked_feature', none: 'low_value',
    compare: 'intent', canvas: 'intent', comfyui: 'intent', a1111: 'intent', models: 'intent',
    prompts: 'intent', editor: 'intent', visual: 'intent', batch: 'intent', smart: 'intent',
    analytics: 'intent', several: 'intent', other: 'intent',
  }],
  trial_expired: ['purchase_barrier', 'change_needed', {
    enough: 'enough_reason', rare: 'closest_feature', price: 'price_reason', time: 'time_reason',
    missing: 'missing_area', broken: 'issue_area', competitor: 'preferred_tool', unclear: 'unclear_reason',
    checkout: 'checkout_issue', later: 'purchase_delay', no_pay: 'payment_preference', other: 'change_needed',
  }],
  pro: ['purchase_motive', 'highlight', {
    feature: 'purchase_trigger', time: 'time_saved', replace: 'advantage', trial: 'purchase_trigger',
    value: 'advantage', lifetime: 'lifetime_reason', privacy: 'privacy_reason', free_value: 'support_reason',
    support: 'support_reason', tied: 'highlight', other: 'highlight',
  }],
} as const;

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
    expect(legacySurveyQuestions(audience)).toHaveLength(7);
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

  it.each(audiences)('accepts v2 with every Q8 branch and fallback for %s', async audience => {
    const [controller, fallback, branches] = followUps[audience];
    for (const [option, followUp] of [[null, fallback], ...Object.entries(branches)] as const) {
      const submission = v2Submission(audience, { [controller]: option });
      const questions = surveyQuestions(audience, submission.answers);
      expect(questions).toHaveLength(8);
      expect(questions[7]).toBe(followUp);
      expect(Object.keys(submission.answers)).toHaveLength(8);
      expect((await post(submission)).status).toBe(200);
      const { [followUp]: _omitted, ...incomplete } = submission.answers;
      expect(isSurveySubmission({ ...submission, answers: incomplete })).toBe(false);
      expect(isSurveySubmission({ ...submission, answers: { ...submission.answers, extra: null } })).toBe(false);
    }
    expect(rows()[0]).toMatchObject({ survey_version: 2, audience });
  });

  it('rejects answers from the other schema on the same route', async () => {
    const legacy = makeSubmission();
    const current = { ...v2Submission('free'), submission_id: uuid.replace('c45d298b', 'a45d298b') };
    expect((await post(legacy)).status).toBe(200);
    expect((await post(current)).status).toBe(200);
    expect((await post({ ...legacy, survey_version: 2 })).status).toBe(400);
    expect((await post({ ...current, survey_version: 1 })).status).toBe(400);
    expect(rows().map(row => row.survey_version).sort()).toEqual([1, 2]);
  });

  it('validates multi-select exclusivity, allowed details, exact branches and text limits in v2', async () => {
    const valid = {
      ...v2Submission('trial_expired', {
        generators: ['comfyui', 'three_d', 'video'],
        tried_features: ['canvas', 'prompts'],
        previous_tool: 'specialized',
        purchase_barrier: 'competitor',
        preferred_tool: 'specialized',
      }),
      details: {
        'generators.three_d': '😀'.repeat(100),
        'generators.video': 'Synthetic video tool',
        'preferred_tool.specialized': 'Synthetic tool',
      },
      comment: '😀'.repeat(1000),
    };
    expect((await post(valid)).status).toBe(200);
    for (const answers of [
      { generators: [] },
      { generators: 'comfyui' },
      { generators: ['comfyui', 'comfyui'] },
      { generators: ['comfyui', 'no_ai'] },
      { generators: ['canvas'] },
      { tried_features: ['never', 'unsure'] },
      { tried_features: ['unsure', 'visual'] },
      { tried_features: ['never', 'compare'] },
      { previous_tool: ['specialized'] },
      { first_goal: 'metadata' },
      { preferred_tool: 'none' },
      { purchase_barrier: 'price' },
    ]) expect((await post({ ...valid, answers: { ...valid.answers, ...answers } })).status).toBe(400);
    for (const details of [
      { 'generators.three_d': '😀'.repeat(101) },
      { 'generators.three_d': '   ' },
      { 'generators.audio': 'Synthetic orphan' },
      { 'generators.comfyui': 'Synthetic disallowed detail' },
      { 'preferred_tool.specialized.extra': 'Synthetic malformed key' },
      { preferred_tool: 'Synthetic legacy detail' },
    ]) expect((await post({ ...valid, details })).status).toBe(400);
    expect((await post({ ...valid, comment: valid.comment + '😀' })).status).toBe(400);
    for (const [audience, question] of [['free', 'pro_wish'], ['trial_expired', 'change_needed']] as const) {
      expect(isSurveySubmission(v2Submission(audience, { first_goal: null, [question]: '😀'.repeat(1000) }))).toBe(true);
      for (const value of [null, '', ' ', '😀'.repeat(1001), ['text']]) {
        expect(isSurveySubmission(v2Submission(audience, { first_goal: null, [question]: value }))).toBe(false);
      }
    }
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
