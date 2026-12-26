import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import type { LicenseClientStatus, LicensePlan, TrialActivationResult, TrialClientStatus } from '../types';

export { TRIAL_DURATION_DAYS, TRIAL_EXTENSION_DAYS } from '../utils/trialPeriod.mjs';

type LicenseStatus = 'free' | 'trial' | 'expired' | 'pro' | 'lifetime';

interface LicenseState {
  initialized: boolean;
  licenseStatusKnown: boolean;
  trialStatusKnown: boolean;
  licenseStatus: LicenseStatus;
  licenseKey: string | null;
  licenseEmail: string | null;
  licensePlan: LicensePlan | null;
  licenseExpiresAt: string | null;
  licenseMessage: string | null;
  trial: TrialClientStatus;
  trialMessage: string | null;
  trialBusy: boolean;
  trialExpiredNoticeDismissed: boolean;
  activateTrial: () => Promise<boolean>;
  recoverTrial: () => Promise<boolean>;
  activateTrialExtension: () => Promise<boolean>;
  refreshTrialStatus: () => Promise<void>;
  checkLicenseStatus: () => Promise<void>;
  activateLicense: (key: string, email: string) => Promise<boolean>;
  refreshLicense: () => Promise<boolean>;
  deactivateLicense: () => Promise<boolean>;
  dismissTrialExpiredNotice: () => void;
  _resetLicense: () => void;
}

const desktop = () => typeof window !== 'undefined' ? window.electronAPI : undefined;
const initialTrial: TrialClientStatus = { state: 'available' };
const dismissedKey = 'imh-trial-expired-dismissed-v1';
// Keep the UI dismissal outside the profile settings read/write path.
const noticeStorage: StateStorage = {
  getItem: () => localStorage.getItem(dismissedKey),
  setItem: (_name, value) => {
    if (localStorage.getItem(dismissedKey) !== value) localStorage.setItem(dismissedKey, value);
  },
  removeItem: () => localStorage.removeItem(dismissedKey),
};

export function mergePersistedLicenseState(persistedState: unknown, current: LicenseState): LicenseState {
  const saved = persistedState as Partial<LicenseState> | undefined;
  return { ...current, trialExpiredNoticeDismissed: saved?.trialExpiredNoticeDismissed === true };
}

const trialStatus = (trial: TrialClientStatus): LicenseStatus =>
  trial.state === 'active' ? 'trial' : trial.state === 'expired' ? 'expired' : 'free';

const hasPaidAccess = (status: LicenseStatus) => status === 'pro' || status === 'lifetime';

export const useLicenseStore = create<LicenseState>()(
  persist((set, get) => {
    let trialRevision = 0;
    let licenseRevision = 0;
    const refreshTrialStatus = async () => {
      const revision = trialRevision;
      try {
        const trial = await desktop()?.getTrialStatus?.();
        if (trial && revision === trialRevision) applyTrialStatus(trial);
      } catch {
        if (revision === trialRevision) applyTrialStatus({ state: 'recovery_required' });
      }
    };
    const applyTrialStatus = (trial: TrialClientStatus) => {
      trialRevision++;
      set(state => ({
        trial,
        trialStatusKnown: true,
        licenseStatus: hasPaidAccess(state.licenseStatus) ? state.licenseStatus : trialStatus(trial),
        ...(trial.state === 'active' ? { trialExpiredNoticeDismissed: false } : {}),
      }));
    };
    const applyLicenseStatus = (status: LicenseClientStatus) => {
      licenseRevision++;
      set(state => ({
        initialized: true,
        licenseStatusKnown: !status.migrationRequired,
        licenseStatus: status.authorized ? status.licenseStatus : trialStatus(state.trial),
        licenseKey: null,
        licenseEmail: status.licenseEmail,
        licensePlan: status.authorized ? status.plan : null,
        licenseExpiresAt: status.authorized ? status.expiresAt : null,
        licenseMessage: status.message,
      }));
    };
    const runTrial = async (operation: () => Promise<TrialActivationResult> | undefined) => {
      if (get().trialBusy || hasPaidAccess(get().licenseStatus)) return false;
      set({ trialBusy: true, trialMessage: null });
      try {
        const result = await operation();
        if (!result || result.success === false) {
          set({ trialMessage: result && result.success === false ? result.error : 'The trial requires the desktop app.' });
          return false;
        }
        applyTrialStatus(result.status);
        if (result.status.state === 'suspended') {
          set({ trialMessage: 'Correct your system clock to resume the trial.' });
        } else if (result.status.state === 'expired') {
          set({ trialMessage: 'This trial has expired.' });
        } else if (result.status.state !== 'active') {
          set({ trialMessage: 'The trial could not be verified. Try recovering it.' });
        }
        return result.status.state === 'active';
      } catch {
        set({ trialMessage: 'The trial service is temporarily unavailable. Please try again.' });
        return false;
      } finally {
        set({ trialBusy: false });
      }
    };

    // Subscribe after creation so IPC callbacks can safely update the store.
    queueMicrotask(() => {
      desktop()?.onTrialStatusChanged?.(applyTrialStatus);
      desktop()?.onLicenseStatusChanged?.(applyLicenseStatus);
    });

    return {
      initialized: false,
      licenseStatusKnown: false,
      trialStatusKnown: false,
      licenseStatus: 'free',
      licenseKey: null,
      licenseEmail: null,
      licensePlan: null,
      licenseExpiresAt: null,
      licenseMessage: null,
      trial: initialTrial,
      trialMessage: null,
      trialBusy: false,
      trialExpiredNoticeDismissed: false,
      activateTrial: () => runTrial(() => desktop()?.activateTrial()),
      recoverTrial: () => runTrial(() => desktop()?.recoverTrial()),
      activateTrialExtension: () => {
        const trial = get().trial;
        return trial.state === 'expired' && trial.campaignId
          ? runTrial(() => desktop()?.redeemTrial(trial.campaignId!))
          : Promise.resolve(false);
      },
      refreshTrialStatus,
      checkLicenseStatus: async () => {
        const revision = licenseRevision;
        await Promise.all([refreshTrialStatus(), (async () => {
          try {
            const status = await desktop()?.getLicenseStatus?.();
            if (status && revision === licenseRevision) applyLicenseStatus(status);
          } catch {
            if (revision === licenseRevision) set({ licenseStatusKnown: false, licenseMessage: 'License status is temporarily unavailable.' });
          }
        })()]);
        set({ initialized: true });
      },
      activateLicense: async (key, email) => {
        const api = desktop();
        if (!key || !email || !api) {
          set({ licenseMessage: api ? 'Please enter both email and license key.' : 'License activation requires the desktop app.' });
          return false;
        }
        try {
          const result = await api.activateLicense(key, email);
          applyLicenseStatus(result.status);
          return result.activated;
        } catch {
          set({ licenseMessage: 'License service is temporarily unavailable.' });
          return false;
        }
      },
      refreshLicense: async () => {
        const result = await desktop()?.refreshLicense();
        if (result) applyLicenseStatus(result);
        return result?.authorized ?? false;
      },
      deactivateLicense: async () => {
        const result = await desktop()?.deactivateLicense();
        if (result) applyLicenseStatus(result);
        return result ? !result.authorized : false;
      },
      dismissTrialExpiredNotice: () => set({ trialExpiredNoticeDismissed: true }),
      _resetLicense: () => {
        if (process.env.NODE_ENV === 'development') {
          set({ initialized: false, licenseStatusKnown: false, trialStatusKnown: false, licenseStatus: 'free', licenseKey: null, licenseEmail: null,
            licensePlan: null, licenseExpiresAt: null, licenseMessage: null, trial: initialTrial,
            trialMessage: null, trialExpiredNoticeDismissed: false });
        }
      },
    };
  }, {
    name: dismissedKey,
    storage: createJSONStorage(() => noticeStorage),
    partialize: state => ({ trialExpiredNoticeDismissed: state.trialExpiredNoticeDismissed }),
    merge: mergePersistedLicenseState,
  }),
);
