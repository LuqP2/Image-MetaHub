import { isDay } from './survey.mjs';

const dayMs = 86_400_000;
const iso = time => new Date(time).toISOString().slice(0, 10);

export function overviewPeriod(params, now = Date.now()) {
  const to = params.get('to') ?? iso(now - dayMs);
  if (!isDay(to)) return null;
  const from = params.get('from') ?? iso(Date.parse(to) - 29 * dayMs);
  if (!isDay(from) || !isDay(to) || to > iso(now)) return null;
  const start = Date.parse(from);
  const end = Date.parse(to) + dayMs;
  const elapsed = Math.min(end, now) - start;
  if (elapsed <= 0 || end - start > 366 * dayMs) return null;
  const previous = start - (end - start);
  return { from, to, start, end: Math.min(end, now), previous, previousEnd: previous + elapsed, previousFrom: iso(previous), previousTo: iso(previous + elapsed - 1) };
}

async function trials(db, period) {
  const { previous, end } = period;
  const events = `
    SELECT issued_at, expires_at, 'initial' AS kind FROM trials
    UNION ALL
    SELECT issued_at, expires_at, 'reactivation' FROM trial_redemptions
  `;
  const [days, campaigns, distribution, coverage, active] = await db.batch([
    db.prepare(`WITH events AS (${events})
      SELECT date(issued_at / 1000, 'unixepoch') AS day, kind, COUNT(*) AS count
      FROM events WHERE issued_at >= ? AND issued_at < ? AND (issued_at < ? OR issued_at >= ?)
      GROUP BY day, kind ORDER BY day`).bind(previous, end, period.previousEnd, period.start),
    db.prepare(`SELECT campaign_id AS campaign, COUNT(*) AS count
      FROM trial_redemptions WHERE issued_at >= ? AND issued_at < ?
      GROUP BY campaign_id ORDER BY count DESC, campaign_id`).bind(period.start, end),
    db.prepare(`WITH per_machine AS (
        SELECT t.machine_hash, COUNT(r.campaign_id) AS tally
        FROM trials t LEFT JOIN trial_redemptions r ON r.machine_hash = t.machine_hash AND r.issued_at < ?
        WHERE t.issued_at < ? GROUP BY t.machine_hash
      ) SELECT min(tally, 3) AS reactivations, COUNT(*) AS count
        FROM per_machine GROUP BY reactivations ORDER BY reactivations`).bind(end, end),
    db.prepare("SELECT date(MIN(issued_at) / 1000, 'unixepoch') AS first_day FROM trials"),
    db.prepare(`SELECT COUNT(*) AS count FROM (
      SELECT machine_hash FROM trials WHERE issued_at < ?1 AND expires_at >= ?1
      UNION SELECT machine_hash FROM trial_redemptions WHERE issued_at < ?1 AND expires_at >= ?1
    )`).bind(end),
  ]);
  return { days: days.results, campaigns: campaigns.results, distribution: distribution.results,
    firstDay: coverage.results[0].first_day, active: active.results[0].count };
}

async function sales(db, period) {
  const [days, coverage] = await db.batch([
    db.prepare(`SELECT date(p.paid_event_created_at, 'unixepoch') AS day, p.currency,
      CASE WHEN p.payment_kind = 'lifetime' THEN 'lifetime' ELSE coalesce(i.plan, 'subscription') END AS plan,
      COUNT(*) AS count, SUM(p.amount_paid) AS amount, SUM(p.amount_paid IS NULL) AS unknown_amounts
      FROM stripe_payments p LEFT JOIN stripe_invoices i ON i.stripe_invoice_id = p.stripe_invoice_id
      WHERE p.payment_status = 'paid' AND p.paid_event_created_at >= ? AND p.paid_event_created_at < ?
        AND (p.paid_event_created_at < ? OR p.paid_event_created_at >= ?)
      GROUP BY day, p.currency, plan ORDER BY day`).bind(
        period.previous / 1000, period.end / 1000, period.previousEnd / 1000, period.start / 1000),
    db.prepare("SELECT date(MIN(paid_event_created_at), 'unixepoch') AS first_day FROM stripe_payments WHERE payment_status = 'paid'"),
  ]);
  return { days: days.results, firstDay: coverage.results[0].first_day };
}

async function responses(db, period) {
  // Form submissions store day precision only. Partial-day comparisons are omitted in the UI.
  const days = await db.prepare(`SELECT received_day AS day, COUNT(*) AS count FROM survey_responses
    WHERE received_day BETWEEN ? AND ? GROUP BY received_day ORDER BY received_day`).bind(period.previousFrom, period.to).all();
  return { days: days.results };
}

export async function queryOverview(env, period) {
  const [trialData, salesData, surveyData] = await Promise.allSettled([
    trials(env.LICENSE_DB, period), sales(env.LICENSE_DB, period), responses(env.SURVEY_DB, period),
  ]);
  const value = result => result.status === 'fulfilled' ? result.value : null;
  return { period, trials: value(trialData), sales: value(salesData), survey: value(surveyData) };
}
