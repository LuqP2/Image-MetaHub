import { useEffect } from 'react';
import { useLicenseStore } from '../store/useLicenseStore';

export const useTrialExpiryWatcher = (): void => {
  const expiresAt = useLicenseStore(state => state.trial.state === 'active' ? state.trial.expiresAt : null);

  useEffect(() => {
    if (expiresAt === null) return;
    const timer = setTimeout(() => {
      void useLicenseStore.getState().refreshTrialStatus();
    }, Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [expiresAt]);
};
