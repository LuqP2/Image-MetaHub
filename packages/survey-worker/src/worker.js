import { SURVEY_BODY_LIMIT, SURVEY_PATH, isSurveySubmission } from '../../../utils/surveyContract.mjs';

const reply = status => new Response(null, {
  status,
  headers: { 'Cache-Control': 'no-store', ...(status === 405 ? { Allow: 'POST' } : {}) },
});

async function readBody(request) {
  if (!request.body) return { error: 400 };
  const reader = request.body.getReader();
  const buffer = new Uint8Array(SURVEY_BODY_LIMIT);
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > buffer.length) {
        void reader.cancel().catch(() => {});
        return { error: 413 };
      }
      buffer.set(value, size);
      size += value.length;
    }
    return { value: JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size))) };
  } catch {
    return { error: 400 };
  } finally {
    reader.releaseLock();
  }
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== SURVEY_PATH) return reply(404);
    if (request.method !== 'POST') return reply(405);
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return reply(415);
    }
    if (!env.DB || !env.SURVEY_RATE_LIMITER) return reply(503);

    try {
      const { success } = await env.SURVEY_RATE_LIMITER.limit({
        key: request.headers.get('CF-Connecting-IP') || 'unknown',
      });
      if (!success) return reply(429);
      if (Number(request.headers.get('content-length')) > SURVEY_BODY_LIMIT) return reply(413);
      const { value, error } = await readBody(request);
      if (error) return reply(error);
      if (!isSurveySubmission(value)) return reply(400);

      const result = await env.DB.prepare(`
        INSERT INTO survey_responses (
          submission_id, received_day, survey_version, app_version, platform,
          locale, audience, answers, details, comment
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (submission_id) DO NOTHING
      `).bind(value.submission_id.toLowerCase(), new Date().toISOString().slice(0, 10),
        value.survey_version, value.app_version, value.platform, value.locale, value.audience,
        JSON.stringify(value.answers), JSON.stringify(value.details), value.comment).run();
      return reply(result.success ? 200 : 503);
    } catch {
      return reply(503);
    }
  },
};
