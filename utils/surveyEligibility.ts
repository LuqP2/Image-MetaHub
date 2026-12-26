import type { TrialClientStatus } from '../types';
import type { SurveyAudience } from './surveyContract.mjs';

const DAY_MS = 86_400_000;
export const SURVEY_STORAGE_KEY = 'survey.v1';

export type SurveyLocalState = {
  existing: boolean;
  libraryDays: number;
  lastLibraryDay?: string;
  onboardingHadPriority?: boolean;
  paid?: boolean;
  activatedAt?: number;
  invited?: boolean;
  dismissed?: boolean;
  completed?: boolean;
};

export function surveyAudience(status: string, trial: TrialClientStatus, now: number): SurveyAudience | null {
  if (status === 'pro' || status === 'lifetime') return 'pro';
  if (trial.state === 'active') return now < trial.expiresAt ? 'trial_active' : 'trial_expired';
  if (trial.state === 'expired') return 'trial_expired';
  return trial.state === 'available' && status === 'free' ? 'free' : null;
}

export function readSurveyState(storage: Storage): SurveyLocalState | null {
  try {
    const state = JSON.parse(storage.getItem(SURVEY_STORAGE_KEY) ?? 'null') as SurveyLocalState | null;
    return state && typeof state.existing === 'boolean'
      && Number.isInteger(state.libraryDays) && state.libraryDays >= 0 && state.libraryDays <= 3 ? state : null;
  } catch {
    return null;
  }
}

export function writeSurveyState(storage: Storage, state: SurveyLocalState) {
  storage.setItem(SURVEY_STORAGE_KEY, JSON.stringify(state));
}

export function captureSurveyInstall(storage: Storage, lastViewedVersion: string | null | undefined) {
  if (!readSurveyState(storage)) {
    writeSurveyState(storage, { existing: Boolean(lastViewedVersion), libraryDays: 0 });
  }
}

export function observeSurveySession(state: SurveyLocalState, audience: SurveyAudience | null,
  libraryOpen: boolean, onboardingVisible: boolean, now: number): SurveyLocalState {
  const next = { ...state };
  if (audience && next.paid !== (audience === 'pro')) {
    if (next.paid === false && audience === 'pro') next.activatedAt = now;
    next.paid = audience === 'pro';
  }
  if (libraryOpen && !next.existing && next.libraryDays < 3) {
    const date = new Date(now);
    const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map(part => String(part).padStart(2, '0')).join('-');
    if (!next.lastLibraryDay || day > next.lastLibraryDay) {
      next.lastLibraryDay = day;
      next.libraryDays++;
    }
  }
  if (onboardingVisible) next.onboardingHadPriority = true;
  return next;
}

export function canInviteToSurvey(state: SurveyLocalState, audience: SurveyAudience, trial: TrialClientStatus,
  now: number, noticesReserved: boolean, onboardingReserved: boolean) {
  if (state.completed || state.invited || state.dismissed || noticesReserved || onboardingReserved
    || (!state.existing && state.libraryDays < 3)) return false;
  if (audience === 'trial_active') return trial.state === 'active' && trial.expiresAt - now <= 2 * DAY_MS;
  if (audience === 'pro' && state.activatedAt !== undefined) return now - state.activatedAt >= 3 * DAY_MS;
  return true;
}
