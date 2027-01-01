import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overviewPeriod, queryOverview } from '../worker/overview.mjs';

const adapt = db => {
  const prepare = sql => {
    const bound = (...args) => ({
      all: () => ({ results: db.prepare(sql.replaceAll('?1', '?')).all(
        ...(sql.includes('?1') ? Array(sql.split('?1').length - 1).fill(args[0]) : args)).map(row => ({ ...row })) }),
    });
    return { ...bound(), bind: bound };
  };
  return { prepare, batch: async statements => statements.map(statement => statement.all()) };
};
const migration = (pkg, file) => readFileSync(new URL('../../' + pkg + '/migrations/' + file, import.meta.url), 'utf8');

test('invalid dates and overly large periods return no range', () => {
  assert.equal(overviewPeriod(new URLSearchParams({ to: 'invalid' })), null);
  assert.equal(overviewPeriod(new URLSearchParams({ from: '2000-01-01' })), null);
});

test('trials, campaigns and Stripe use different time units and never return machine hashes', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(migration('license-server', '0001_initial.sql'));
  db.exec(migration('license-server', '0002_stripe_billing.sql'));
  db.exec(migration('license-server', '0003_trials.sql'));
  const ms = Date.parse('2026-12-20');
  const yesterday = ms - 86_400_000;
  db.prepare('INSERT INTO trials VALUES (?, ?, ?)').run('synthetic-machine', yesterday - 100, yesterday);
  db.prepare('INSERT INTO trial_redemptions VALUES (?, ?, ?, ?)').run('synthetic-machine', 'first', yesterday, ms);
  db.prepare('INSERT INTO trial_redemptions VALUES (?, ?, ?, ?)').run('synthetic-machine', 'second', ms, ms + 200_000_000);
  db.prepare(`INSERT INTO stripe_invoices (stripe_invoice_id, stripe_subscription_id, stripe_price_id, plan,
    invoice_status, period_start, period_end, last_event_id, last_event_created_at, created_at, updated_at)
    VALUES ('invoice', 'subscription', 'price', 'monthly', 'paid', 'start', 'end', 'event', ?, 'now', 'now')`).run(ms / 1000);
  const pay = db.prepare(`INSERT INTO stripe_payments (payment_reference, payment_kind, stripe_invoice_id,
    payment_status, amount_paid, currency, paid_event_id, paid_event_created_at, created_at, updated_at)
    VALUES (?, ?, ?, 'paid', ?, ?, 'event', ?, 'now', 'now')`);
  pay.run('confirmed', 'subscription', 'invoice', 500, 'usd', ms / 1000);
  pay.run('other-currency', 'lifetime', null, 1000, 'eur', ms / 1000);
  const survey = new DatabaseSync(':memory:');
  survey.exec(migration('survey-worker', '0001_survey_responses.sql'));
  const period = overviewPeriod(new URLSearchParams({ from: '2026-12-20', to: '2026-12-20' }), ms + 86_400_000);
  const data = await queryOverview({ LICENSE_DB: adapt(db), SURVEY_DB: adapt(survey) }, period);
  assert.deepEqual(data.trials.distribution, [{ reactivations: 2, count: 1 }]);
  assert.deepEqual(data.trials.campaigns, [{ campaign: 'second', count: 1 }]);
  assert.equal(data.trials.active, 1);
  assert.equal(data.sales.days.length, 2);
  assert.deepEqual(data.sales.days.find(row => row.currency === 'usd'),
    { day: '2026-12-20', currency: 'usd', plan: 'monthly', count: 1, amount: 500, unknown_amounts: 0 });
  assert.equal(data.survey.days.length, 0);
  assert.equal(JSON.stringify(data).includes('synthetic-machine'), false);
  const partial = await queryOverview({ LICENSE_DB: adapt(db) }, period);
  assert.equal(partial.survey, null);
  assert.ok(partial.trials);
  db.close();
  survey.close();
});
