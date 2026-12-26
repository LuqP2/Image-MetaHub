// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  canInviteToSurvey, captureSurveyInstall, observeSurveySession, readSurveyState,
  surveyAudience, writeSurveyState,
} from '../utils/surveyEligibility';

const free = { state: 'available' } as const;
const starting = new Date(2026, 11, 21, 22).getTime();
const day = 86_400_000;

describe('survey eligibility', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the first install classification and counts only successive distinct local Library days', () => {
    captureSurveyInstall(localStorage, null);
    captureSurveyInstall(localStorage, '0.24.2');
    const initial = readSurveyState(localStorage)!;
    expect(initial.existing).toBe(false);
    const first = observeSurveySession(initial, 'free', true, false, starting);
    expect(observeSurveySession(first, 'free', true, false, starting + 3_600_000)).toEqual(first);
    expect(observeSurveySession(first, 'free', true, false, starting - day)).toEqual(first);
    expect(observeSurveySession(first, 'free', false, false, starting + day)).toEqual(first);
    const second = observeSurveySession(first, 'free', true, false, starting + day);
    expect(canInviteToSurvey(second, 'free', free, starting + day, false, false)).toBe(false);
    const third = observeSurveySession(second, 'free', true, false, starting + 2 * day);
    expect(canInviteToSurvey(third, 'free', free, starting + 2 * day, false, false)).toBe(true);
    expect(observeSurveySession(third, 'free', true, false, starting + 3 * day)).toEqual(third);
  });

  it('takes paid and lifetime before trial, ignores development flags, and defers recovery', () => {
    const active = { state: 'active', issuedAt: starting, expiresAt: starting + 3 * day } as const;
    expect(surveyAudience('pro', active, starting)).toBe('pro');
    expect(surveyAudience('lifetime', { state: 'recovery_required' }, starting)).toBe('pro');
    expect(surveyAudience('trial', active, starting)).toBe('trial_active');
    expect(surveyAudience('trial', active, starting + 3 * day)).toBe('trial_expired');
    expect(surveyAudience('expired', { ...active, state: 'expired' }, starting)).toBe('trial_expired');
    expect(surveyAudience('free', { state: 'recovery_required' }, starting)).toBeNull();
    expect(surveyAudience('free', { ...active, state: 'suspended' }, starting)).toBeNull();
    expect(surveyAudience('free', free, starting)).toBe('free');
  });

  it('waits for the last two trial days and three days after a paid activation', () => {
    const existing = { existing: true, libraryDays: 0 };
    const active = { state: 'active', issuedAt: starting, expiresAt: starting + 3 * day } as const;
    expect(canInviteToSurvey(existing, 'trial_active', active, starting, false, false)).toBe(false);
    expect(canInviteToSurvey(existing, 'trial_active', active, starting + day, false, false)).toBe(true);
    expect(canInviteToSurvey(observeSurveySession(existing, 'pro', true, false, starting),
      'pro', free, starting, false, false)).toBe(true);
    const observedFree = observeSurveySession(existing, 'free', true, false, starting);
    const activated = observeSurveySession(observedFree, 'pro', true, false, starting + day);
    expect(canInviteToSurvey(activated, 'pro', free, starting + 3 * day, false, false)).toBe(false);
    expect(canInviteToSurvey(activated, 'pro', free, starting + 4 * day, false, false)).toBe(true);
  });

  it('gives notices and onboarding priority, and keeps dismissal across updates and plan changes', () => {
    captureSurveyInstall(localStorage, '0.23.1');
    const initial = readSurveyState(localStorage)!;
    expect(canInviteToSurvey(initial, 'free', free, starting, true, false)).toBe(false);
    expect(canInviteToSurvey(initial, 'free', free, starting, false, true)).toBe(false);
    const observed = observeSurveySession(initial, 'free', true, true, starting);
    expect(observed.onboardingHadPriority).toBe(true);
    expect(canInviteToSurvey(observed, 'free', free, starting, false, false)).toBe(true);
    writeSurveyState(localStorage, { ...observed, invited: true });
    captureSurveyInstall(localStorage, '0.24.2');
    const paid = observeSurveySession(readSurveyState(localStorage)!, 'pro', true, false, starting + day);
    expect(canInviteToSurvey(paid, 'pro', free, starting + 5 * day, false, false)).toBe(false);
    expect(canInviteToSurvey({ ...initial, completed: true }, 'free', free, starting, false, false)).toBe(false);
  });
});
