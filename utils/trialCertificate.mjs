import { decodeBase64Url, encodeBase64Url } from './licenseCertificate.mjs';

export const TRIAL_BASE_MS = 168 * 60 * 60 * 1000;
export const TRIAL_CAMPAIGN_MS = 72 * 60 * 60 * 1000;
export const TRIAL_CLOCK_TOLERANCE_MS = 5 * 60 * 1000;
export const isMachineHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
export const isCampaignId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);

const prefix = 'IMHT1';
const encoder = new TextEncoder();

function validate(payload) {
  if (payload?.v !== 1 || payload.type !== 'trial' || !isMachineHash(payload.machine_hash)
    || !Number.isSafeInteger(payload.issued_at) || payload.issued_at <= 0
    || !Number.isSafeInteger(payload.expires_at)
    || !((payload.kind === 'base' && payload.campaign_id === null
      && payload.expires_at - payload.issued_at === TRIAL_BASE_MS)
      || (payload.kind === 'campaign' && isCampaignId(payload.campaign_id)
        && payload.expires_at - payload.issued_at === TRIAL_CAMPAIGN_MS))) {
    throw new Error('Invalid trial payload.');
  }
  return payload;
}

export async function issueTrialCertificate(record, privateKey) {
  const { machine_hash, issued_at, expires_at, campaign_id = null } = record;
  const payload = validate({
    v: 1, type: 'trial', kind: campaign_id === null ? 'base' : 'campaign',
    machine_hash, issued_at, expires_at, campaign_id,
  });
  const encoded = encodeBase64Url(encoder.encode(JSON.stringify(payload)));
  const signed = prefix + '.' + encoded;
  const key = await crypto.subtle.importKey('pkcs8', decodeBase64Url(privateKey), 'Ed25519', false, ['sign']);
  const signature = await crypto.subtle.sign('Ed25519', key, encoder.encode(signed));
  return signed + '.' + encodeBase64Url(new Uint8Array(signature));
}

export async function verifyTrialCertificate(token, publicKey, machineHash) {
  const parts = typeof token === 'string' && token.length <= 2048 ? token.split('.') : [];
  if (parts.length !== 3 || parts[0] !== prefix) throw new Error('Invalid trial certificate.');
  const key = await crypto.subtle.importKey('raw', decodeBase64Url(publicKey), 'Ed25519', false, ['verify']);
  if (!await crypto.subtle.verify('Ed25519', key, decodeBase64Url(parts[2]), encoder.encode(parts.slice(0, 2).join('.')))) {
    throw new Error('Invalid trial signature.');
  }
  const payload = validate(JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1]))));
  if (payload.machine_hash !== machineHash) throw new Error('Trial belongs to another machine.');
  return payload;
}
