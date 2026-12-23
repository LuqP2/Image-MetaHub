import { beforeEach, describe, expect, it } from 'vitest';
import { mergePersistedLicenseState, TRIAL_DURATION_DAYS, useLicenseStore } from '../store/useLicenseStore';

describe('license renderer persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    Reflect.deleteProperty(window, 'electronAPI');
    useLicenseStore.setState({ initialized: false, licenseStatus: 'free', licensePlan: null,
      trial: { state: 'available' }, trialExpiredNoticeDismissed: false });
  });

  it('has a seven-day base trial', () => expect(TRIAL_DURATION_DAYS).toBe(7));

  it('rejects both legacy trial and paid permission from storage', () => {
    for (const licenseStatus of ['trial', 'expired', 'pro', 'lifetime']) {
      const result = mergePersistedLicenseState({
        licenseStatus, licenseKey: 'synthetic-key', initialized: true, trial: { state: 'active' },
        trialExpiredNoticeDismissed: true,
      }, useLicenseStore.getState());
      expect(result).toMatchObject({ licenseStatus: 'free', initialized: false,
        trial: { state: 'available' }, trialExpiredNoticeDismissed: true });
    }
  });

  it('retains verified paid data during rehydration', () => {
    useLicenseStore.setState({ initialized: true, licenseStatus: 'pro', licensePlan: 'annual', licenseExpiresAt: '2028-01-01T00:00:00Z' });
    expect(mergePersistedLicenseState({ licenseStatus: 'expired', licensePlan: null }, useLicenseStore.getState()))
      .toMatchObject({ licenseStatus: 'pro', licensePlan: 'annual', licenseExpiresAt: '2028-01-01T00:00:00Z' });
  });

  it('keeps the dismissal without conferring access in a browser', async () => {
    useLicenseStore.setState({ trial: { state: 'expired', issuedAt: 1, expiresAt: 2 }, licenseStatus: 'expired' });
    useLicenseStore.getState().dismissTrialExpiredNotice();
    expect(await useLicenseStore.getState().activateTrial()).toBe(false);
    expect(useLicenseStore.getState()).toMatchObject({ licenseStatus: 'expired', trialExpiredNoticeDismissed: true });
  });
});
