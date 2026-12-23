import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TRIAL_CLOCK_TOLERANCE_MS, verifyTrialCertificate } from '../utils/trialCertificate.mjs';
import { trialCampaigns } from '../utils/trialCampaigns.mjs';
import { deriveTrialMachineHash } from './trialMachineId.mjs';

export function createTrialManager({
  userDataPath, serverUrl, publicKey, onChange = () => {}, now = Date.now, fetcher = fetch,
  machineHash = deriveTrialMachineHash, campaigns = trialCampaigns,
}) {
  const file = join(userDataPath, 'trial-v1.json');
  let queue = Promise.resolve();
  let hashPromise;
  let previousStatus;
  let inFlight = false;
  const serialize = fn => {
    const result = queue.then(fn);
    queue = result.catch(() => {});
    return result;
  };
  const getHash = () => hashPromise ??= machineHash().catch(error => {
    hashPromise = undefined;
    throw error;
  });

  async function read() {
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    }
  }

  async function save(record) {
    const temporary = file + '.' + randomUUID() + '.tmp';
    try {
      await writeFile(temporary, JSON.stringify(record), { mode: 0o600, flag: 'wx' });
      await rename(temporary, file);
    } finally {
      await unlink(temporary).catch(() => {});
    }
  }

  function publish(status) {
    const summary = JSON.stringify(status);
    if (summary !== previousStatus) {
      previousStatus = summary;
      onChange(status);
    }
    return status;
  }

  async function evaluate() {
    try {
      const record = await read();
      if (record === undefined) return publish({ state: 'available' });
      if (!Number.isSafeInteger(record?.last_seen_at) || record.last_seen_at <= 0) throw new Error();
      const payload = await verifyTrialCertificate(record.certificate, publicKey, await getHash());
      const clock = now();
      const effective = Math.max(clock, record.last_seen_at);
      const period = { issuedAt: payload.issued_at, expiresAt: payload.expires_at };
      if (clock < record.last_seen_at - TRIAL_CLOCK_TOLERANCE_MS || effective < payload.issued_at) {
        return publish({ state: 'suspended', ...period });
      }
      if (clock > record.last_seen_at && record.last_seen_at < payload.expires_at) {
        await save({ ...record, last_seen_at: clock });
      }
      if (effective < payload.expires_at) return publish({ state: 'active', ...period });
      const campaign = campaigns.find(({ id, opens_at, closes_at }) =>
        id !== payload.campaign_id && clock >= opens_at && clock < closes_at);
      return publish({ state: 'expired', ...period, campaignId: campaign?.id });
    } catch {
      return publish({ state: 'recovery_required' });
    }
  }

  const messages = {
    no_trial: 'No trial was found for this machine. You can start a new trial.',
    not_eligible: 'An expired trial is required to claim this offer.',
    campaign_closed: 'This trial offer is no longer available.',
    rate_limited: 'Too many requests. Please try again later.',
  };
  async function request(action, campaignId) {
    if (inFlight) return { success: false, error: 'A trial request is already in progress.' };
    inFlight = true;
    try {
      if (!serverUrl || !publicKey) return { success: false, error: 'Trial service is unavailable.' };
      let hash;
      try {
        hash = await getHash();
      } catch {
        return { success: false, error: 'This machine could not be identified. Please try again.' };
      }
      try {
        await mkdir(userDataPath, { recursive: true });
        const probe = file + '.' + randomUUID() + '.tmp';
        await writeFile(probe, '', { flag: 'wx', mode: 0o600 });
        await unlink(probe);
      } catch {
        return { success: false, error: 'The trial folder is not writable.' };
      }
      const response = await fetcher(serverUrl.replace(/\/$/, '') + '/v1/trials/' + action, {
        method: 'POST', headers: { 'content-type': 'application/json' }, redirect: 'error',
        body: JSON.stringify({ machine_hash: hash, ...(action === 'redeem' ? { campaign_id: campaignId } : {}) }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = await response.json();
      if (!response.ok) {
        return { success: false, error: messages[body?.error?.code] ?? 'Trial service is unavailable. Please try again.' };
      }
      const payload = await verifyTrialCertificate(body.certificate, publicKey, hash);
      if (!Number.isSafeInteger(body.server_now) || body.server_now < payload.issued_at
        || (action === 'redeem' && payload.campaign_id !== campaignId)) throw new Error();
      return await serialize(async () => {
        const old = await read().catch(() => null);
        let oldPayload;
        try {
          if (old) oldPayload = await verifyTrialCertificate(old.certificate, publicKey, hash);
        } catch {
          // Explicit recovery can replace an unreadable or foreign certificate.
        }
        const useOld = oldPayload && oldPayload.expires_at > payload.expires_at;
        const clock = now();
        const closeToServer = Math.abs(clock - body.server_now) <= TRIAL_CLOCK_TOLERANCE_MS;
        const oldMarker = oldPayload && Number.isSafeInteger(old.last_seen_at) ? old.last_seen_at : 0;
        const lastSeen = closeToServer
          ? Math.max(body.server_now, clock)
          : Math.max(body.server_now, oldMarker);
        await save({ certificate: useOld ? old.certificate : body.certificate, last_seen_at: lastSeen });
        return { success: true, status: await evaluate() };
      });
    } catch {
      return { success: false, error: 'The trial could not be saved or recovered. Please try again.' };
    } finally {
      inFlight = false;
    }
  }

  return { status: () => serialize(evaluate), request };
}
