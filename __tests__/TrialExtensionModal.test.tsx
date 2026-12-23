import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useSettingsStore } from '../store/useSettingsStore';
import { formatMessage, languages } from '../i18n/messages.mjs';
import TrialExtensionModal from '../components/TrialExtensionModal';
import { useLicenseStore } from '../store/useLicenseStore';

describe('extra trial offer', () => {
  it.each(languages)('keeps the extra trial action unchanged in %s', async (language) => {
    const activate = vi.spyOn(useLicenseStore.getState(), 'activateTrialExtension').mockResolvedValue(false);
    const close = vi.fn();
    render(<TrialExtensionModal isOpen onClose={close} />);
    act(() => useSettingsStore.setState({ language }));
    expect(screen.getByRole('heading', { name: formatMessage(language, 'licensing.extraTitle', { days: 3 }) })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: formatMessage(language, 'shell.extendTrial', { days: 3 }) }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(formatMessage(language, 'licensing.extraFailed')));
    expect(activate).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: formatMessage(language, 'licensing.closeExtra') }));
    expect(close).toHaveBeenCalledOnce();
    expect(useLicenseStore.getState().licenseStatus).toBe('expired');
  });

  beforeEach(() => {
    Object.defineProperty(window, 'electronAPI', { configurable: true, value: {
      redeemTrial: vi.fn(async () => ({ success: true, status: { state: 'active', issuedAt: Date.now(), expiresAt: Date.now() + 259200000 } })),
    } });
    localStorage.clear();
    useSettingsStore.getState().resetState();
    useLicenseStore.setState({ initialized: true, licenseStatus: 'expired', trial: { state: 'expired', issuedAt: 1, expiresAt: 2, campaignId: 'release-a' }, trialMessage: null });
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); Reflect.deleteProperty(window, 'electronAPI'); });

  it('keeps the trial expired until the user explicitly activates the offer', async () => {
    render(<TrialExtensionModal isOpen onClose={() => {}} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(useLicenseStore.getState().licenseStatus).toBe('expired');
    fireEvent.click(screen.getByRole('button', { name: 'Activate 3 extra trial days' }));
    await waitFor(() => expect(useLicenseStore.getState().licenseStatus).toBe('trial'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closing the offer does not consume the extension', () => {
    render(<TrialExtensionModal isOpen onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Maybe later' }));
    expect(window.electronAPI.redeemTrial).not.toHaveBeenCalled();
    expect(useLicenseStore.getState().licenseStatus).toBe('expired');
  });

  it('does not show an already-used extension', () => {
    useLicenseStore.setState({ trial: { state: 'expired', issuedAt: 1, expiresAt: 2 } });
    render(<TrialExtensionModal isOpen onClose={() => {}} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it.each(['trial', 'pro'] as const)('releases the parent modal state when another window changes eligibility to %s', async (licenseStatus) => {
    const Parent = () => {
      const [isOpen, setIsOpen] = React.useState(true);
      return <>
        <output>{isOpen ? 'Workspace suspended' : 'Workspace active'}</output>
        <TrialExtensionModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
      </>;
    };
    render(<Parent />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Workspace suspended')).toBeTruthy();
    act(() => {
      useLicenseStore.setState({ licenseStatus, trial: { state: 'active', issuedAt: 1, expiresAt: Date.now() + 259200000 } });
    });
    await waitFor(() => expect(screen.getByText('Workspace active')).toBeTruthy());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps an activation failure visible after the button becomes available again', async () => {
    vi.spyOn(useLicenseStore.getState(), 'activateTrialExtension').mockResolvedValue(false);
    useLicenseStore.setState({ trialMessage: 'Could not save the trial.' });
    render(<TrialExtensionModal isOpen onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Activate 3 extra trial days' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Could not save the trial.'));
    expect((screen.getByRole('button', { name: 'Activate 3 extra trial days' }) as HTMLButtonElement).disabled).toBe(false);
  });
});
