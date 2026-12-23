import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useTrialExpiryWatcher } from '../hooks/useTrialExpiryWatcher';
import { useLicenseStore } from '../store/useLicenseStore';

afterEach(() => { cleanup(); vi.useRealTimers(); Reflect.deleteProperty(window, 'electronAPI'); });

it('downgrades at the signed deadline with a local status check', async () => {
  vi.useFakeTimers();
  const issuedAt = Date.now();
  const expiresAt = issuedAt + 1000;
  const getTrialStatus = vi.fn(async () => ({ state: 'expired', issuedAt, expiresAt }));
  Object.defineProperty(window, 'electronAPI', { configurable: true, value: { getTrialStatus } });
  useLicenseStore.setState({ initialized: true, licenseStatus: 'trial', trial: { state: 'active', issuedAt, expiresAt } });
  renderHook(useTrialExpiryWatcher);
  await act(() => vi.advanceTimersByTimeAsync(999));
  expect(getTrialStatus).not.toHaveBeenCalled();
  expect(useLicenseStore.getState().licenseStatus).toBe('trial');
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(getTrialStatus).toHaveBeenCalledOnce();
  expect(useLicenseStore.getState().licenseStatus).toBe('expired');
});
