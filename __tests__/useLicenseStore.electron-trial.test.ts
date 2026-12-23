// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LicenseClientStatus, TrialClientStatus } from '../types';

const free: LicenseClientStatus = {
  authorized: false, licenseStatus: 'free', plan: null, licenseEmail: null,
  expiresAt: null, refreshAfter: null, migrationRequired: false, message: null,
};
const active: TrialClientStatus = { state: 'active', issuedAt: Date.now(), expiresAt: Date.now() + 604800000 };

beforeEach(() => { vi.resetModules(); localStorage.clear(); });

async function setup(trial: TrialClientStatus = { state: 'available' }) {
  let publish: (value: TrialClientStatus) => void = () => {};
  const api = {
    getTrialStatus: vi.fn(async () => trial),
    getLicenseStatus: vi.fn(async () => free),
    activateTrial: vi.fn(async () => ({ success: true, status: active })),
    recoverTrial: vi.fn(),
    redeemTrial: vi.fn(),
    onTrialStatusChanged: (callback: typeof publish) => { publish = callback; },
  };
  Object.defineProperty(window, 'electronAPI', { configurable: true, value: api });
  const module = await import('../store/useLicenseStore');
  return { api, ...module, publish: (value: TrialClientStatus) => publish(value) };
}

describe('trial renderer authority', () => {
  it.each(['trial', 'expired'])('resets legacy %s, including before initialization', async status => {
    localStorage.setItem('image-metahub-license', JSON.stringify({ state: { licenseStatus: status, trialStartDate: Date.now(), trialActivated: true } }));
    const { useLicenseStore, api } = await setup();
    expect(useLicenseStore.getState().licenseStatus).toBe('free');
    await useLicenseStore.getState().checkLicenseStatus();
    expect(useLicenseStore.getState().licenseStatus).toBe('free');
    expect(api.activateTrial).not.toHaveBeenCalled();
    expect(await useLicenseStore.getState().activateTrial()).toBe(true);
    expect(useLicenseStore.getState().trial).toEqual(active);
  });

  it('restores only verified state and receives changes from other windows', async () => {
    const { useLicenseStore, publish } = await setup(active);
    await useLicenseStore.getState().checkLicenseStatus();
    expect(useLicenseStore.getState().licenseStatus).toBe('trial');
    publish({ ...active, state: 'expired' });
    expect(useLicenseStore.getState().licenseStatus).toBe('expired');
  });

  it('keeps a paid license authoritative when the trial changes', async () => {
    const { useLicenseStore, api, publish } = await setup(active);
    api.getLicenseStatus.mockResolvedValue({ ...free, authorized: true, licenseStatus: 'pro', plan: 'annual' });
    await useLicenseStore.getState().checkLicenseStatus();
    publish({ ...active, state: 'expired' });
    expect(useLicenseStore.getState().licenseStatus).toBe('pro');
    expect(await useLicenseStore.getState().activateTrial()).toBe(false);
    expect(api.activateTrial).not.toHaveBeenCalled();
  });
});
