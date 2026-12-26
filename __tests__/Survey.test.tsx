// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SurveyInvite, SurveyQuiz } from '../components/Survey';
import { useSurvey } from '../hooks/useSurvey';
import { useSettingsStore } from '../store/useSettingsStore';
import { useLicenseStore } from '../store/useLicenseStore';
import type { ElectronAPI } from '../types';
import type { SurveyDraft, SurveyResult } from '../utils/surveyContract.mjs';
import { captureSurveyInstall, readSurveyState } from '../utils/surveyEligibility';

const info = { app_version: '0.24.2', platform: 'windows' } as const;
const submit = vi.fn<(draft: SurveyDraft) => Promise<SurveyResult>>();
const getInfo = vi.fn(async () => info);
let menuOpen: (() => void) | undefined;

const button = (name: string | RegExp) => {
  const activeDialog = screen.queryByRole('dialog');
  return (activeDialog ? within(activeDialog) : screen).getByRole('button', { name });
};
const click = (name: string | RegExp) => fireEvent.click(button(name));
const heading = () => within(screen.getByRole('dialog')).getByRole('heading');
const tick = () => act(() => { vi.advanceTimersByTime(240); });

function Harness({ finished = () => {} }: { finished?: () => void }) {
  const survey = useSurvey({
    settingsReady: true, licenseReady: true, libraryOpen: true, inviteLocation: true,
    blockingModal: false, busy: false, priorityNotice: false, onboardingVisible: false,
  });
  return (
    <>
      {survey.showInvite && survey.audience && <SurveyInvite
        audience={survey.audience} onVisible={survey.markVisible} onDismiss={survey.dismiss}
        onChoose={value => { survey.markVisible(); survey.open(value); }} onAnsweredByEmail={survey.complete} />}
      {survey.session && survey.info && <SurveyQuiz {...survey.session} info={survey.info} onClose={survey.close}
        onSuccess={() => { survey.complete(); finished(); }} />}
    </>
  );
}

async function init() {
  await act(async () => { await Promise.resolve(); });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    disconnect() {}
  });
  localStorage.clear();
  captureSurveyInstall(localStorage, '0.24.1');
  submit.mockReset();
  getInfo.mockClear();
  menuOpen = undefined;
  useSettingsStore.setState({ language: 'en' });
  useLicenseStore.setState({
    initialized: true, licenseStatusKnown: true, trialStatusKnown: true,
    licenseStatus: 'free', trial: { state: 'available' }, trialExpiredNoticeDismissed: false,
  });
  Object.defineProperty(window, 'electronAPI', { configurable: true, value: {
    getSurveyInfo: getInfo, submitSurvey: submit,
    onMenuOpenSurvey: callback => { menuOpen = callback; return () => { menuOpen = undefined; }; },
  } satisfies Partial<ElectronAPI> });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'electronAPI');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('voluntary survey', () => {
  it('starts on Q2 from the card, supports back and skip, and cancels a pending selection on close', async () => {
    render(<Harness />);
    await init();
    expect(screen.queryByRole('button', { name: 'I already responded by email' })).toBeNull();
    click('Read metadata and recover workflows');
    expect(screen.getByText('2 of 7')).toBeTruthy();
    expect(document.activeElement).toBe(heading());
    click('Back');
    expect(button('Read metadata and recover workflows').getAttribute('aria-pressed')).toBe('true');
    click('Skip');
    click('Find old images');
    click('Recover prompts or workflows');
    expect(button('Find old images').getAttribute('aria-pressed')).toBe('true');
    click('Back');
    tick();
    expect(screen.getByText('1 of 7')).toBeTruthy();
    click('Find images more easily');
    fireEvent.keyDown(window, { key: 'Escape' });
    tick();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readSurveyState(localStorage)?.invited).toBe(true);
    act(() => menuOpen?.());
    expect(screen.getByText('1 of 7')).toBeTruthy();
    expect(button('Find images more easily').getAttribute('aria-pressed')).toBe('false');
    expect(submit).not.toHaveBeenCalled();
  });

  it('reviews exactly seven answers, clears details on edit, and retries the same explicit payload', async () => {
    const finished = vi.fn();
    submit.mockResolvedValueOnce('unavailable').mockResolvedValueOnce('success');
    render(<Harness finished={finished} />);
    await init();
    click('Read metadata and recover workflows');
    click('Another task');
    tick();
    ['Skip', 'Skip', 'Skip', 'Skip', 'Skip'].forEach(click);
    expect(heading().textContent).toBe('Review your answers');
    expect(screen.getAllByRole('listitem')).toHaveLength(7);
    expect(screen.getByText(/Free profile, app version 0.24.2, operating system Windows, and language en/)).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: /Optional detail/ }), { target: { value: 'Synthetic detail' } });
    click(/Edit What most often/);
    click('Compare and pick results');
    tick();
    expect(heading().textContent).toBe('Review your answers');
    expect(screen.queryByRole('textbox', { name: /Optional detail/ })).toBeNull();
    click(/Edit What most often/);
    click('Another task');
    tick();
    const detail = screen.getByRole('textbox', { name: /Optional detail/ }) as HTMLInputElement;
    expect(detail.value).toBe('');
    fireEvent.change(detail, { target: { value: '😀'.repeat(101) } });
    fireEvent.change(screen.getByRole('textbox', { name: 'General comment (optional)' }), { target: { value: 'Synthetic feedback' } });
    expect(submit).not.toHaveBeenCalled();

    const send = button('Send responses');
    await act(async () => { fireEvent.click(send); fireEvent.click(send); });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toMatch(/could not confirm/);
    expect(finished).not.toHaveBeenCalled();
    expect(readSurveyState(localStorage)?.completed).toBeUndefined();
    expect(submit.mock.calls[0][0]).toEqual({
      submission_id: expect.stringMatching(/^[\da-f-]{36}$/i),
      locale: 'en', audience: 'free',
      answers: {
        improvement: 'metadata', primary_use: 'other', generator: null, alternative: null, discovery: null,
        pro_exposure: null, free_reason: null,
      },
      details: { primary_use: '😀'.repeat(100) },
      comment: 'Synthetic feedback',
    });
    await act(async () => { click('Send responses'); });
    expect(submit.mock.calls[1][0]).toEqual(submit.mock.calls[0][0]);
    expect(heading().textContent).toBe('Thank you for your feedback');
    expect(readSurveyState(localStorage)?.completed).toBe(true);
    expect(finished).toHaveBeenCalledOnce();
  });

  it('opens manually after dismissal and blocks a fully skipped survey', async () => {
    render(<Harness />);
    await init();
    click('Dismiss');
    expect(readSurveyState(localStorage)?.dismissed).toBe(true);
    act(() => menuOpen?.());
    for (let index = 0; index < 7; index++) click('Skip');
    expect((button('Send responses') as HTMLButtonElement).disabled).toBe(true);
    expect(submit).not.toHaveBeenCalled();
  });

  it('offers email completion to paid Pro only and suppresses later manual entry', async () => {
    useLicenseStore.setState({ licenseStatus: 'lifetime' });
    render(<Harness />);
    await init();
    click('I already responded by email');
    act(() => menuOpen?.());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readSurveyState(localStorage)?.completed).toBe(true);
    expect(submit).not.toHaveBeenCalled();
  });

  it('reserves priority notices plus the first onboarding session, and defers unknown license state', async () => {
    useLicenseStore.setState({ licenseStatus: 'expired', trial: { state: 'expired', issuedAt: 1, expiresAt: 2 } });
    const base = {
      settingsReady: true, licenseReady: true, libraryOpen: true, inviteLocation: true, blockingModal: false,
      busy: false, priorityNotice: false, onboardingVisible: false,
    };
    const first = renderHook(options => useSurvey(options), { initialProps: base });
    await init();
    expect(first.result.current.showInvite).toBe(false);
    act(() => useLicenseStore.setState({ trialExpiredNoticeDismissed: true }));
    expect(first.result.current.showInvite).toBe(false);
    first.unmount();

    const second = renderHook(options => useSurvey(options), { initialProps: { ...base, onboardingVisible: true } });
    await init();
    expect(second.result.current.showInvite).toBe(false);
    second.rerender(base);
    expect(second.result.current.showInvite).toBe(false);
    second.unmount();

    useLicenseStore.setState({ licenseStatusKnown: false });
    const third = renderHook(options => useSurvey(options), { initialProps: { ...base, onboardingVisible: true } });
    await init();
    expect(third.result.current.showInvite).toBe(false);
    act(() => useLicenseStore.setState({ licenseStatusKnown: true }));
    expect(third.result.current.showInvite).toBe(true);
  });
});
