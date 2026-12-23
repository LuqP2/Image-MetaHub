// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTrialManager } from '../electron/trialManager.mjs';
import { deriveTrialMachineHash } from '../electron/trialMachineId.mjs';
import { encodeBase64Url, verifyActivationCertificate } from '../utils/licenseCertificate.mjs';
import { issueTrialCertificate, verifyTrialCertificate, TRIAL_BASE_MS } from '../utils/trialCertificate.mjs';

const hash = 'a'.repeat(64);
const issued = 1_800_000_000_000;
const expires = issued + TRIAL_BASE_MS;
const dirs: string[] = [];
afterEach(async () => { await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))); });

async function fixture() {
  const userDataPath = await mkdtemp(join(tmpdir(), 'imh-synthetic-trial-'));
  dirs.push(userDataPath);
  const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair;
  const privateKey = encodeBase64Url(new Uint8Array(await crypto.subtle.exportKey('pkcs8', keys.privateKey)));
  const publicKey = encodeBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', keys.publicKey)));
  const certificate = await issueTrialCertificate({ machine_hash: hash, issued_at: issued, expires_at: expires }, privateKey);
  let clock = issued;
  const fetcher = vi.fn(async () => Response.json({ certificate, server_now: clock }));
  const machineHash = vi.fn(async () => hash);
  const options = { userDataPath, serverUrl: 'https://trial.invalid', publicKey, fetcher, machineHash, now: () => clock };
  return { certificate, publicKey, options, fetcher, machineHash, setClock: (ms: number) => { clock = ms; } };
}

describe('signed trial', () => {
  it('binds a period to the machine and rejects changed signatures and paid format crossover', async () => {
    const f = await fixture();
    await expect(verifyTrialCertificate(f.certificate, f.publicKey, hash)).resolves.toMatchObject({ expires_at: expires, kind: 'base' });
    const [prefix, payload, signature] = f.certificate.split('.');
    await expect(verifyTrialCertificate([prefix, payload, (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1)].join('.'), f.publicKey, hash)).rejects.toThrow();
    await expect(verifyTrialCertificate(f.certificate, f.publicKey, 'b'.repeat(64))).rejects.toThrow();
    await expect(verifyActivationCertificate(f.certificate, f.publicKey)).rejects.toThrow();
  });

  it('uses injected native ID readers and produces stable platform-specific hashes', async () => {
    const id = '00112233-4455-6677-8899-aabbccddeeff';
    const windows = await deriveTrialMachineHash({ platform: 'win32', run: async () => ({ stdout: '    MachineGuid    REG_SZ    ' + id.toUpperCase() }) });
    expect(windows).toMatch(/^[a-f0-9]{64}$/);
    expect(await deriveTrialMachineHash({ platform: 'win32', run: async () => ({ stdout: 'MachineGuid REG_SZ ' + id }) })).toBe(windows);
    const mac = await deriveTrialMachineHash({ platform: 'darwin', run: async () => ({ stdout: '"IOPlatformUUID" = "' + id + '"' }) });
    const linux = await deriveTrialMachineHash({ platform: 'linux', read: async () => id.replaceAll('-', '') + '\n' });
    expect(new Set([windows, mac, linux]).size).toBe(3);
    await expect(deriveTrialMachineHash({ platform: 'linux', read: async () => '0'.repeat(32) })).rejects.toThrow();
  });

  it('opens empty profiles without looking up an ID, then checks and expires offline', async () => {
    const f = await fixture();
    const client = createTrialManager(f.options);
    expect(await client.status()).toEqual({ state: 'available' });
    expect(f.machineHash).not.toHaveBeenCalled();
    expect(await client.request('activate')).toMatchObject({ success: true, status: { state: 'active', expiresAt: expires } });
    f.setClock(expires - 1);
    const reopened = createTrialManager(f.options);
    expect(await reopened.status()).toMatchObject({ state: 'active' });
    f.setClock(expires);
    expect(await reopened.status()).toMatchObject({ state: 'expired' });
    expect(f.fetcher).toHaveBeenCalledTimes(1);
    const copied = createTrialManager({ ...f.options, machineHash: async () => 'b'.repeat(64) });
    expect(await copied.status()).toEqual({ state: 'recovery_required' });
  });

  it('suspends after 301 seconds of rollback and resumes after correction', async () => {
    const f = await fixture();
    const client = createTrialManager(f.options);
    await client.request('activate');
    f.setClock(issued + 600_000);
    await client.status();
    f.setClock(issued + 300_000);
    expect(await client.status()).toMatchObject({ state: 'active' });
    f.setClock(issued + 299_000);
    expect(await client.status()).toMatchObject({ state: 'suspended' });
    f.setClock(issued + 600_000);
    expect(await client.status()).toMatchObject({ state: 'active' });
    expect(f.fetcher).toHaveBeenCalledTimes(1);
  });

  it('preserves the local entitlement across network errors and recovers a truncated file', async () => {
    const f = await fixture();
    const client = createTrialManager(f.options);
    await client.request('activate');
    f.fetcher.mockRejectedValueOnce(new Error('offline'));
    expect(await client.request('recover')).toMatchObject({ success: false });
    expect(await client.status()).toMatchObject({ state: 'active' });
    await writeFile(join(f.options.userDataPath, 'trial-v1.json'), '{');
    expect(await client.status()).toEqual({ state: 'recovery_required' });
    expect(await client.request('recover')).toMatchObject({ success: true, status: { expiresAt: expires } });
  });
});
