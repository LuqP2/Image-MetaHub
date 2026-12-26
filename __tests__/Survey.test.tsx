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
const choose = (name: string) => { click(name); tick(); };
const skip = (count: number) => { for (let index = 0; index < count; index++) click('Skip'); };
const checkbox = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });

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
    fireEvent.click(screen.getByText('More options'));
    expect(screen.queryByRole('dialog')).toBeNull();
    click('Recover prompts & settings');
    expect(screen.getByText('2 of 8')).toBeTruthy();
    expect(document.activeElement).toBe(heading());
    click('Back');
    expect(button('Recover prompts & settings').getAttribute('aria-pressed')).toBe('true');
    click('Skip');
    fireEvent.click(checkbox('Personal creative projects'));
    fireEvent.click(checkbox('Professional or client work'));
    expect(checkbox('Personal creative projects').checked).toBe(true);
    click('Back');
    tick();
    expect(screen.getByText('1 of 8')).toBeTruthy();
    click('Find files faster');
    fireEvent.keyDown(window, { key: 'Escape' });
    tick();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readSurveyState(localStorage)?.invited).toBe(true);
    act(() => menuOpen?.());
    expect(screen.getByText('1 of 8')).toBeTruthy();
    expect(button('Find files faster').getAttribute('aria-pressed')).toBe('false');
    expect(submit).not.toHaveBeenCalled();
  });

  it('reviews eight answers, clears details on edit, and retries the same explicit payload', async () => {
    const finished = vi.fn();
    submit.mockResolvedValueOnce('unavailable').mockResolvedValueOnce('success');
    render(<Harness finished={finished} />);
    await init();
    click('Recover prompts & settings');
    fireEvent.click(checkbox('Something else'));
    click('Continue');
    for (let index = 0; index < 6; index++) click('Skip');
    expect(heading().textContent).toBe('Review your answers');
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(screen.getByText('Anonymous feedback · What gets sent?')).toBeTruthy();
    expect(screen.getByText(/access tier \(Free\), app version \(0.24.2\)/)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Add details' })).toBeNull();
    click('Add details');
    fireEvent.change(screen.getByRole('textbox', { name: 'Add details' }), { target: { value: 'Synthetic detail' } });
    click(/Edit Which of these describe/);
    fireEvent.click(checkbox('Something else'));
    fireEvent.click(checkbox('Professional or client work'));
    click('Continue');
    expect(heading().textContent).toBe('Review your answers');
    expect(screen.queryByRole('textbox', { name: 'Add details' })).toBeNull();
    click(/Edit Which of these describe/);
    fireEvent.click(checkbox('Professional or client work'));
    fireEvent.click(checkbox('Something else'));
    click('Continue');
    click('Add details');
    const detail = screen.getByRole('textbox', { name: 'Add details' }) as HTMLInputElement;
    expect(detail.value).toBe('');
    fireEvent.change(detail, { target: { value: '😀'.repeat(101) } });
    fireEvent.change(screen.getByRole('textbox', { name: "Anything else you'd like to share?" }), { target: { value: 'Synthetic feedback' } });
    expect(submit).not.toHaveBeenCalled();

    const send = button('Send feedback');
    await act(async () => { fireEvent.click(send); fireEvent.click(send); });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert').textContent).toMatch(/Couldn’t confirm/);
    expect(finished).not.toHaveBeenCalled();
    expect(readSurveyState(localStorage)?.completed).toBeUndefined();
    expect(submit.mock.calls[0][0]).toEqual({
      submission_id: expect.stringMatching(/^[\da-f-]{36}$/i),
      locale: 'en', audience: 'free',
      answers: {
        first_goal: 'recover', context: ['other'], generators: null, previous_tool: null, discovery: null,
        frequency: null, trial_barrier: null, pro_wish: null,
      },
      details: { 'context.other': '😀'.repeat(100) },
      comment: 'Synthetic feedback',
    });
    await act(async () => { click('Send feedback'); });
    expect(submit.mock.calls[1][0]).toEqual(submit.mock.calls[0][0]);
    expect(heading().textContent).toMatch(/^Thanks for taking the time/);
    expect(readSurveyState(localStorage)?.completed).toBe(true);
    expect(finished).toHaveBeenCalledOnce();
  });

  it('resumes local progress after reopening the app', async () => {
    const first = render(<Harness />);
    await init();
    click('Recover prompts & settings');
    fireEvent.click(checkbox('Personal creative projects'));
    fireEvent.click(checkbox('Professional or client work'));
    fireEvent.keyDown(window, { key: 'Escape' });
    first.unmount();

    render(<Harness />);
    await init();
    act(() => menuOpen?.());
    expect(screen.getByText('2 of 8')).toBeTruthy();
    expect(checkbox('Personal creative projects').checked).toBe(true);
    expect(checkbox('Professional or client work').checked).toBe(true);
    click('Continue');
    expect(screen.getByText('3 of 8')).toBeTruthy();
    expect(submit).not.toHaveBeenCalled();
  });

  it('opens manually after dismissal and blocks a fully skipped survey', async () => {
    render(<Harness />);
    await init();
    click('Dismiss');
    expect(readSurveyState(localStorage)?.dismissed).toBe(true);
    act(() => menuOpen?.());
    for (let index = 0; index < 8; index++) click('Skip');
    expect((button('Send feedback') as HTMLButtonElement).disabled).toBe(true);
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

  it.each(['invited', 'dismissed', 'completed'])('preserves the saved v1 %s state', async flag => {
    localStorage.setItem('survey.v1', JSON.stringify({ existing: true, libraryDays: 0, [flag]: true }));
    render(<Harness />);
    await init();
    expect(screen.queryByRole('button', { name: 'Find files faster' })).toBeNull();
    expect(readSurveyState(localStorage)?.[flag as 'invited' | 'dismissed' | 'completed']).toBe(true);
  });

  it('supports multiple generator details, cleans a deselected option, and keeps the shared Free branch', () => {
    render(<SurveyQuiz audience="free" info={info} onClose={vi.fn()} onSuccess={vi.fn()} />);
    skip(2);
    fireEvent.click(checkbox('Other video generators'));
    fireEvent.click(checkbox('Other 3D generators'));
    fireEvent.click(checkbox("I don't generate media with AI"));
    expect(checkbox('Other 3D generators').checked).toBe(false);
    fireEvent.click(checkbox('Other video generators'));
    expect(checkbox("I don't generate media with AI").checked).toBe(false);
    fireEvent.click(checkbox('Other 3D generators'));
    click('Continue');
    skip(3);
    choose("I didn't know there was a free trial");
    choose('Another feature');
    click('Which video tools?');
    fireEvent.change(screen.getByRole('textbox', { name: 'Which video tools?' }), { target: { value: 'Synthetic video' } });
    click('Which 3D tools?');
    fireEvent.change(screen.getByRole('textbox', { name: 'Which 3D tools?' }), { target: { value: 'Synthetic 3D' } });
    click('Add details');
    fireEvent.change(screen.getByRole('textbox', { name: 'Add details' }), { target: { value: 'Synthetic feature' } });
    click(/Edit Which AI generation tools/);
    fireEvent.click(checkbox('Other video generators'));
    click('Continue');
    expect(screen.queryByRole('button', { name: 'Which video tools?' })).toBeNull();
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Which 3D tools?' }).value).toBe('Synthetic 3D');
    click(/Edit What's the main reason/);
    choose("I haven't explored the Pro features yet");
    expect(heading().textContent).toBe('Review your answers');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Add details' }).value).toBe('Synthetic feature');

    click(/Edit What's the main reason/);
    choose("I've already tried Pro before");
    expect(screen.getByText('8 of 8')).toBeTruthy();
    expect(heading().textContent).toBe("What's the main reason you haven't purchased Pro?");
    choose('The price');
    expect(heading().textContent).toBe('Review your answers');
    expect(screen.queryByText('Which Pro feature would you be most interested in trying?')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Add details' })).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(submit).not.toHaveBeenCalled();
  });

  it('replaces an active-trial follow-up when its controller is skipped', () => {
    render(<SurveyQuiz audience="trial_active" info={info} onClose={vi.fn()} onSuccess={vi.fn()} />);
    skip(6);
    choose("I couldn't get a feature to work");
    // The optional detail stays collapsed until the user asks to add it.
    choose('Canvas');
    click('What happened?');
    fireEvent.change(screen.getByRole('textbox', { name: 'What happened?' }), { target: { value: 'Synthetic problem' } });
    click(/Edit Which Pro feature has been most useful/);
    click('Skip');
    expect(heading().textContent).toBe('Where do you stand on getting Pro after the trial?');
    click('Skip');
    expect(screen.queryByRole('textbox', { name: 'What happened?' })).toBeNull();
    click(/Edit Which Pro feature has been most useful/);
    choose("I couldn't get a feature to work");
    expect(button('Canvas').getAttribute('aria-pressed')).toBe('false');
    choose('Canvas');
    click('What happened?');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'What happened?' }).value).toBe('');
  });

  it('uses Pro Q6 when Q7 is skipped and preserves Q7 when Q6 is edited', async () => {
    submit.mockResolvedValueOnce('success');
    render(<SurveyQuiz audience="pro" info={info} onClose={vi.fn()} onSuccess={vi.fn()} />);
    skip(5);
    choose('Privacy and local processing');
    click('Skip');
    expect(heading().textContent).toBe('Which aspect of privacy mattered most to you?');
    choose('I can work offline');
    click(/Edit What ultimately convinced/);
    choose('It saved me a significant amount of time');
    expect(heading().textContent).toMatch(/Roughly how much time/);
    choose('3 to 5 hours');
    expect(submit).not.toHaveBeenCalled();
    await act(async () => { click('Send feedback'); });
    expect(submit.mock.calls[0][0].answers).toEqual({
      first_goal: null, context: null, generators: null, previous_tool: null, discovery: null,
      purchase_motive: 'time', purchase_feature: null, time_saved: 'h3',
    });
  });

  it('applies both expired-trial exclusives and accepts optional text at Q8', async () => {
    submit.mockResolvedValueOnce('success');
    render(<SurveyQuiz audience="trial_expired" info={info} onClose={vi.fn()} onSuccess={vi.fn()} />);
    skip(5);
    fireEvent.click(checkbox('Canvas'));
    fireEvent.click(checkbox("I didn't get around to trying any"));
    fireEvent.click(checkbox("I'm not sure which features were Pro"));
    expect(checkbox('Canvas').checked).toBe(false);
    expect(checkbox("I didn't get around to trying any").checked).toBe(false);
    click('Continue');
    click('Skip');
    const text = "What would need to change for you to consider Pro?";
    expect(heading().textContent).toBe(text);
    fireEvent.change(screen.getByRole('textbox', { name: text }), { target: { value: '😀'.repeat(1001) } });
    click('Continue');
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    await act(async () => { click('Send feedback'); });
    expect(submit.mock.calls[0][0].answers).toMatchObject({
      tried_features: ['unsure'], purchase_barrier: null, change_needed: '😀'.repeat(1000),
    });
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
