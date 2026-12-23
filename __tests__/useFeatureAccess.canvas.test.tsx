import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useFeatureAccess } from '../hooks/useFeatureAccess';
import { useLicenseStore } from '../store/useLicenseStore';
beforeEach(() => { localStorage.clear(); useLicenseStore.setState({ initialized: true, licenseStatus: 'free', trial: { state: 'available' } }); });
afterEach(cleanup);
describe('Canvas entitlement', () => {
  it('unlocks Canvas for a verified campaign period', () => {
    useLicenseStore.setState({
      licenseStatus: 'trial',


      trial: { state: 'active', issuedAt: Date.now(), expiresAt: Date.now() + 259200000 },
    });
    const access = renderHook(() => useFeatureAccess()).result.current;
    expect(access.canUseCanvas).toBe(true);
    expect(access.canStartTrial).toBe(false);
    expect(access.canExtendTrial).toBe(false);
  });
  it.each(['free', 'expired'] as const)('keeps %s accounts read-only', licenseStatus => { useLicenseStore.setState({ licenseStatus }); expect(renderHook(() => useFeatureAccess()).result.current.canUseCanvas).toBe(false); });
  it.each(['pro', 'lifetime'] as const)('allows editing for %s', licenseStatus => { useLicenseStore.setState({ licenseStatus }); expect(renderHook(() => useFeatureAccess()).result.current.canUseCanvas).toBe(true); });
  it('waits for license initialization and ends editing when the trial expires', () => {
    useLicenseStore.setState({ initialized: false, licenseStatus: 'pro' });
    const hook = renderHook(() => useFeatureAccess()); expect(hook.result.current.canUseCanvas).toBe(false);
    act(() => useLicenseStore.setState({ initialized: true, licenseStatus: 'trial', trial: { state: 'active', issuedAt: Date.now(), expiresAt: Date.now() + 604800000 } })); expect(hook.result.current.canUseCanvas).toBe(true);
    act(() => useLicenseStore.setState({ trial: { state: 'expired', issuedAt: 1, expiresAt: 2 } })); expect(hook.result.current.canUseCanvas).toBe(false);
  });
});
