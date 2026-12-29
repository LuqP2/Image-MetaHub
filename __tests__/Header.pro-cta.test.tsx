import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { formatMessage, languages } from '../i18n/messages.mjs';
import Header from '../components/Header';
import { useImageStore } from '../store/useImageStore';
import { useSettingsStore } from '../store/useSettingsStore';

vi.mock('../services/comfyUIApiClient', () => ({
  ComfyUIApiClient: class {
    async testConnection() {
      return { success: true };
    }
  },
}));

vi.mock('../services/a1111ApiClient', () => ({
  A1111ApiClient: class {
    async testConnection() {
      return { success: true };
    }
  },
}));

vi.mock('../components/ProPlanSelector', () => ({
  ProPlanSelectorModal: ({ isOpen, ctx }: { isOpen: boolean; ctx?: string }) =>
    isOpen ? <div data-testid="pro-plan-selector" data-ctx={ctx} /> : null,
}));

const accessState = vi.hoisted(() => ({
  canUseAnalytics: false,
  canUseComfyUI: false,
  canUseImageEditor: false,
  canUseModelManager: false,
  showProModal: vi.fn(),
  isTrialActive: false,
  trialDaysRemaining: 0,
  isPro: false,
  initialized: true,
  isExpired: false,
  isFree: true,
  canStartTrial: true,
  canExtendTrial: false,
}));

vi.mock('../hooks/useFeatureAccess', () => ({
  useFeatureAccess: () => accessState,
}));

const renderHeader = (overrides: Partial<React.ComponentProps<typeof Header>> = {}) =>
  render(
    <Header
      onOpenSettings={() => {}}
      onOpenLicense={() => {}}
      libraryView="library"
      onLibraryViewChange={() => {}}
      {...overrides}
    />,
  );

describe('Header Pro CTA visibility and Free pill label', () => {
  beforeEach(() => {
    Object.assign(accessState, {
      canUseAnalytics: false,
      canUseComfyUI: false,
      canUseImageEditor: false,
      canUseModelManager: false,
      isTrialActive: false,
      trialDaysRemaining: 0,
      isPro: false,
      initialized: true,
      isExpired: false,
      isFree: true,
      canStartTrial: true,
      canExtendTrial: false,
    });
    accessState.showProModal.mockClear();
    useSettingsStore.getState().resetState();
    useImageStore.getState().resetState();
  });

  afterEach(() => cleanup());

  it.each(languages)('labels Free pill as Try Pro Free when trial is available in %s', (language) => {
    const onOpenLicense = vi.fn();
    renderHeader({ onOpenLicense });
    act(() => useSettingsStore.setState({ language }));

    const pill = screen.getByRole('button', { name: formatMessage(language, 'shell.tryProFree') });
    expect(pill).toBeTruthy();
    fireEvent.click(pill);
    expect(onOpenLicense).toHaveBeenCalledOnce();
  });

  it('shows Get Pro below lg when canExtendTrial is false and opens the plan selector', () => {
    renderHeader();

    const getProButton = screen.getByRole('button', { name: formatMessage('en', 'shell.getPro') });
    const wrapper = getProButton.parentElement;
    expect(wrapper).toBeTruthy();
    expect(wrapper?.className).toContain('flex');
    expect(wrapper?.className).not.toContain('hidden');
    expect(wrapper?.className).not.toContain('lg:flex');

    expect(screen.queryByTestId('pro-plan-selector')).toBeNull();
    fireEvent.click(getProButton);
    expect(screen.getByTestId('pro-plan-selector').getAttribute('data-ctx')).toBe('menu');
  });

  it('keeps Free label when canStartTrial is false', () => {
    accessState.canStartTrial = false;
    renderHeader();

    expect(screen.getByRole('button', { name: formatMessage('en', 'settings.license.free') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: formatMessage('en', 'shell.tryProFree') })).toBeNull();
  });

  it('shows Trial expired pill and keeps Get Pro visible when trial is expired', () => {
    accessState.isFree = false;
    accessState.isExpired = true;
    accessState.canStartTrial = false;
    accessState.canExtendTrial = false;
    renderHeader();

    expect(screen.getByRole('button', { name: formatMessage('en', 'settings.license.trialExpired') })).toBeTruthy();
    const getProButton = screen.getByRole('button', { name: formatMessage('en', 'shell.getPro') });
    expect(getProButton.parentElement?.className).toContain('flex');
    expect(getProButton.parentElement?.className).not.toContain('hidden');
  });

  it('hides license pill and Get Pro button for Pro users', () => {
    accessState.isPro = true;
    accessState.isFree = false;
    accessState.isTrialActive = false;
    accessState.isExpired = false;
    accessState.canStartTrial = false;
    renderHeader();

    expect(screen.queryByRole('button', { name: formatMessage('en', 'shell.tryProFree') })).toBeNull();
    expect(screen.queryByRole('button', { name: formatMessage('en', 'settings.license.free') })).toBeNull();
    expect(screen.queryByRole('button', { name: formatMessage('en', 'shell.getPro') })).toBeNull();
  });
});
