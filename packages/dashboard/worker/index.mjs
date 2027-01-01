import { authorized } from './access.mjs';
import { querySurvey } from './survey.mjs';
import { overviewPeriod, queryOverview } from './overview.mjs';

function privateResponse(response) {
  const result = new Response(response.body, response);
  result.headers.set('Cache-Control', 'private, no-store');
  result.headers.set('X-Content-Type-Options', 'nosniff');
  result.headers.set('Referrer-Policy', 'no-referrer');
  result.headers.set('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  return result;
}

export default {
  async fetch(request, env) {
    if (!await authorized(request, env)) return privateResponse(new Response('Acesso restrito.', { status: 403 }));
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return privateResponse(new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } }));
    }
    const url = new URL(request.url);
    if (url.pathname === '/api/survey' && request.method === 'GET') {
      try {
        return privateResponse(Response.json(await querySurvey(env.SURVEY_DB, url.searchParams)));
      } catch {
        return privateResponse(Response.json({ error: 'Formulário indisponível.' }, { status: 503 }));
      }
    }
    if (url.pathname === '/api/overview' && request.method === 'GET') {
      const period = overviewPeriod(url.searchParams);
      if (!period) return privateResponse(Response.json({ error: 'Período inválido.' }, { status: 400 }));
      return privateResponse(Response.json(await queryOverview(env, period)));
    }
    if (url.pathname.startsWith('/api/')) return privateResponse(new Response(null, { status: 404 }));
    return privateResponse(await env.ASSETS.fetch(request));
  },
};
