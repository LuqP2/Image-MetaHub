// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import { handleTrialRequest } from '../src/trialService.js';
import { verifyTrialCertificate, TRIAL_BASE_MS, TRIAL_CAMPAIGN_MS } from '../../../utils/trialCertificate.mjs';
import { createTrialManager } from '../../../electron/trialManager.mjs';
import { PORTABLE_DATA_DIRECTORY_NAME, resolvePortableRuntime } from '../../../utils/portableRuntime.mjs';

const issued = 1_800_000_000_000;
const end = issued + TRIAL_BASE_MS;
let env: Record<string, unknown>;
let publicKey: string;
let dispose: (() => void | Promise<void>) | undefined;
const hash = (digit: string) => digit.repeat(64);
const req = (action: string, body: Record<string, unknown>) => new Request('https://trial.invalid/v1/trials/' + action, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

beforeAll(async () => {
  const migration = await readFile(new URL('../migrations/0003_trials.sql', import.meta.url), 'utf8');
  let D1;
  if (process.env.IMH_TRIAL_TEST_MINIFLARE) {
    const { Miniflare } = await import(/* @vite-ignore */ pathToFileURL(process.env.IMH_TRIAL_TEST_MINIFLARE).href);
    const instance = new Miniflare({
      modules: true, script: 'export default { fetch: () => new Response() }',
      d1Databases: { DB: 'imh-trial-synthetic' }, compatibilityDate: '2025-11-01',
      unsafeEphemeralDurableObjects: true,
    });
    dispose = () => instance.dispose();
    D1 = await instance.getD1Database('DB');
    for (const statement of migration.split(';').map(sql => sql.trim()).filter(Boolean)) {
      await D1.prepare(statement).run();
    }
  } else {
    const sqlite = new DatabaseSync(':memory:');
    dispose = () => sqlite.close();
    sqlite.exec(migration);
    const session = {
      prepare: (sql: string) => ({
        bind: (...args: (string | number)[]) => {
          // SQLite's Node adapter reserves ?NNN for named binding; D1 takes positional bindings.
          const numbered = /\?[1-9]/.test(sql);
          const named = Object.fromEntries(args.map((value, index) => [String(index + 1), value]));
          const statement = sqlite.prepare(numbered ? sql.replace(/\?(\d+)/g, ':$1') : sql);
          return {
            run: async () => numbered ? statement.run(named) : statement.run(...args),
            first: async () => (numbered ? statement.get(named) : statement.get(...args)) ?? null,
          };
        },
      }),
    };
    D1 = { withSession: () => session };
  }
  const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as CryptoKeyPair;
  publicKey = Buffer.from(await crypto.subtle.exportKey('raw', keys.publicKey)).toString('base64url');
  env = {
    DB: D1,
    LICENSE_SIGNING_PRIVATE_KEY: Buffer.from(await crypto.subtle.exportKey('pkcs8', keys.privateKey)).toString('base64url'),
    TRIAL_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TRIAL_CAMPAIGNS: JSON.stringify([
      { id: 'release-a', opens_at: end - 1, closes_at: end + 100 },
      { id: 'release-b', opens_at: end, closes_at: end + 100 },
      { id: 'release-c', opens_at: end + TRIAL_CAMPAIGN_MS, closes_at: end + TRIAL_CAMPAIGN_MS + 100 },
    ]),
  };
}, 20_000);
afterAll(async () => { await dispose?.(); });

const run = async (action: string, machineHash: string, now: number, campaignId?: string) => {
  const request = req(action, { machine_hash: machineHash, ...(campaignId ? { campaign_id: campaignId } : {}) });
  const result = await handleTrialRequest(action, request, env, now);
  return verifyTrialCertificate(result.certificate, publicKey, machineHash);
};

describe('trial Worker', () => {
  it('recovers the same window across separate Setup and Portable profiles', async () => {
    const root = await mkdtemp(join(tmpdir(), 'imh-synthetic-trial-editions-'));
    let clock = issued;
    let calls = 0;
    const options = {
      serverUrl: 'https://trial.invalid', publicKey, now: () => clock, machineHash: async () => hash('e'),
      fetcher: async (url: string, init: RequestInit) => {
        calls++;
        return Response.json(await handleTrialRequest(url.split('/').at(-1)!, new Request(url, init), env, clock));
      },
    };
    try {
      const portableRuntime = resolvePortableRuntime({ platform: 'win32', env: { PORTABLE_EXECUTABLE_DIR: root } });
      const setup = createTrialManager({ ...options, userDataPath: join(root, 'SetupData') });
      expect(await setup.request('activate')).toMatchObject({ success: true, status: { expiresAt: end } });
      clock += 4 * 24 * 60 * 60 * 1000;
      const portablePath = join(root, PORTABLE_DATA_DIRECTORY_NAME);
      if (process.platform === 'win32') expect(portableRuntime.userDataPath).toBe(portablePath);
      const portable = createTrialManager({ ...options, userDataPath: portablePath });
      expect(await portable.status()).toEqual({ state: 'available' });
      expect(await portable.request('recover')).toMatchObject({ success: true, status: { state: 'active', expiresAt: end } });
      clock = end;
      expect(await setup.status()).toMatchObject({ state: 'expired' });
      expect(await portable.status()).toMatchObject({ state: 'expired' });
      expect(calls).toBe(2);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('never creates on recover and preserves one activation under concurrent attempts', async () => {
    const machine = hash('a');
    await expect(run('recover', machine, issued)).rejects.toMatchObject({ code: 'no_trial' });
    const results = await Promise.all([run('activate', machine, issued), run('activate', machine, issued)]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0].expires_at).toBe(end);
    expect(await run('activate', machine, end + 200)).toEqual(results[0]);
    expect(await run('recover', machine, end)).toEqual(results[0]);
  });

  it('prevents overlapping campaigns and returns an existing redemption after closing', async () => {
    const machine = hash('b');
    await expect(run('redeem', machine, end, 'release-a')).rejects.toMatchObject({ code: 'not_eligible' });
    await run('activate', machine, issued);
    await expect(run('redeem', machine, end - 1, 'release-a')).rejects.toMatchObject({ code: 'not_eligible' });
    const outcomes = await Promise.allSettled([
      run('redeem', machine, end, 'release-a'),
      run('redeem', machine, end, 'release-a'),
      run('redeem', machine, end, 'release-b'),
    ]);
    const successes = outcomes.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
    expect(successes.length).toBeGreaterThan(0);
    expect(new Set(successes.map(value => value.campaign_id)).size).toBe(1);
    const [first] = successes;
    expect(first.expires_at).toBe(end + TRIAL_CAMPAIGN_MS);
    expect(await run('redeem', machine, end + 100, first.campaign_id)).toEqual(first);
    expect(await run('recover', machine, end + 100)).toEqual(first);
    const second = await run('redeem', machine, first.expires_at, 'release-c');
    expect(second.expires_at).toBe(first.expires_at + TRIAL_CAMPAIGN_MS);
  });

  it('enforces request shape, rate limit and closed window at the route boundary', async () => {
    const testEnv = env as Parameters<typeof worker.fetch>[1];
    const invalid = await worker.fetch(req('activate', { machine_hash: hash('c'), expires_at: end }), testEnv, undefined);
    expect(invalid.status).toBe(400);
    const limited = await worker.fetch(req('activate', { machine_hash: hash('c') }), {
      ...testEnv, TRIAL_RATE_LIMITER: { limit: async () => ({ success: false }) },
    }, undefined);
    expect(limited.status).toBe(429);
    await expect(run('redeem', hash('b'), end + 100, 'unknown')).rejects.toMatchObject({ code: 'campaign_closed' });
  });
});
