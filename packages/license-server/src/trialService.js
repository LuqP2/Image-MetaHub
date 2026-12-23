import { isCampaignId, isMachineHash, issueTrialCertificate, TRIAL_BASE_MS, TRIAL_CAMPAIGN_MS } from '../../../utils/trialCertificate.mjs';
import { LicenseError } from './errors.js';

const noTrial = () => new LicenseError('no_trial', 'No trial was found for this machine.', 404);

export async function handleTrialRequest(action, request, env, now = Date.now()) {
  const invalid = () => new LicenseError('invalid_request', 'Invalid trial request.', 400);
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  if (!env.DB || !env.TRIAL_RATE_LIMITER || !env.LICENSE_SIGNING_PRIVATE_KEY) {
    throw new LicenseError('unavailable', 'Trial service unavailable.', 503);
  }
  try {
    if (!(await env.TRIAL_RATE_LIMITER.limit({ key: ip })).success) {
      throw new LicenseError('rate_limited', 'Please try again later.', 429);
    }
  } catch (error) {
    if (error instanceof LicenseError) throw error;
    throw new LicenseError('unavailable', 'Trial service unavailable.', 503);
  }
  let body;
  try {
    if (Number(request.headers.get('content-length')) > 1024 || !request.body) throw invalid();
    const reader = request.body.getReader();
    const buffer = new Uint8Array(1024);
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (size + value.length > buffer.length) {
        await reader.cancel();
        throw invalid();
      }
      buffer.set(value, size);
      size += value.length;
    }
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size)));
  } catch {
    throw invalid();
  }
  const hash = body?.machine_hash;
  const campaignId = body?.campaign_id;
  const redeem = action === 'redeem';
  if (!isMachineHash(hash) || (redeem && !isCampaignId(campaignId))
    || Object.keys(body).some(key => key !== 'machine_hash' && !(redeem && key === 'campaign_id'))) throw invalid();

  const db = env.DB.withSession('first-primary');
  const latest = () => db.prepare(`
    SELECT machine_hash, campaign_id, issued_at, expires_at FROM trial_redemptions WHERE machine_hash = ?1
    UNION ALL
    SELECT machine_hash, NULL, issued_at, expires_at FROM trials WHERE machine_hash = ?1
    ORDER BY expires_at DESC LIMIT 1
  `).bind(hash).first();
  const redemption = () => db.prepare('SELECT * FROM trial_redemptions WHERE machine_hash = ? AND campaign_id = ?')
    .bind(hash, campaignId).first();

  let record;
  if (redeem) {
    record = await redemption();
    if (!record) {
      const campaigns = JSON.parse(env.TRIAL_CAMPAIGNS || '[]');
      const campaign = campaigns.find(entry => entry.id === campaignId);
      if (!campaign || !Number.isSafeInteger(campaign.opens_at) || !Number.isSafeInteger(campaign.closes_at)
        || now < campaign.opens_at || now >= campaign.closes_at) {
        throw new LicenseError('campaign_closed', 'This trial campaign is unavailable.', 409);
      }
      await db.prepare(`
        INSERT INTO trial_redemptions (machine_hash, campaign_id, issued_at, expires_at)
        SELECT ?1, ?2, ?3, ?4 FROM trials
        WHERE machine_hash = ?1 AND expires_at <= ?3
          AND NOT EXISTS (SELECT 1 FROM trial_redemptions WHERE machine_hash = ?1 AND expires_at > ?3)
        ON CONFLICT (machine_hash, campaign_id) DO NOTHING
      `).bind(hash, campaignId, now, now + TRIAL_CAMPAIGN_MS).run();
      record = await redemption();
      if (!record) throw new LicenseError('not_eligible', 'An expired trial is required.', 409);
    }
  } else {
    if (action === 'activate') {
      await db.prepare('INSERT INTO trials VALUES (?, ?, ?) ON CONFLICT (machine_hash) DO NOTHING')
        .bind(hash, now, now + TRIAL_BASE_MS).run();
    }
    record = await latest();
    if (!record) throw noTrial();
  }
  return { certificate: await issueTrialCertificate(record, env.LICENSE_SIGNING_PRIVATE_KEY), server_now: now };
}
