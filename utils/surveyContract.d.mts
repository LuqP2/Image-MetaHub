import type { Language } from '../i18n/useTranslation';

export type SurveyAudience = 'free' | 'trial_active' | 'trial_expired' | 'pro';
export type SurveyPlatform = 'windows' | 'macos' | 'linux';
export type SurveyQuestion = 'improvement' | 'primary_use' | 'generator' | 'alternative'
  | 'discovery' | 'pro_exposure' | 'free_reason' | 'trial_goal' | 'trial_result'
  | 'trial_usage' | 'purchase_barrier' | 'purchase_reason' | 'most_missed';
export type SurveyAnswers = Partial<Record<SurveyQuestion, string | null>>;
export type SurveyDetails = Partial<Record<SurveyQuestion, string>>;
export type SurveyTechnicalInfo = { app_version: string; platform: SurveyPlatform };
export type SurveyDraft = {
  submission_id: string;
  locale: Language;
  audience: SurveyAudience;
  answers: SurveyAnswers;
  details: SurveyDetails;
  comment: string;
};
export type SurveySubmission = SurveyDraft & SurveyTechnicalInfo & { survey_version: 1 };
export type SurveyResult = 'success' | 'invalid' | 'rateLimited' | 'offline' | 'unavailable';

export const SURVEY_VERSION: 1;
export const SURVEY_PATH: '/v1/survey';
export const SURVEY_BODY_LIMIT: number;
export const SURVEY_DETAIL_LIMIT: number;
export const SURVEY_COMMENT_LIMIT: number;
export const surveyOptions: Readonly<Record<SurveyQuestion, readonly string[]>>;
export function surveyQuestions(audience: unknown): readonly SurveyQuestion[];
export function surveyPlatform(platform: string): SurveyPlatform | null;
export function isSurveyAppVersion(version: unknown): version is string;
export function hasExactKeys(value: unknown, keys: string[]): value is Record<string, unknown>;
export function codePointCount(text: string): number;
export function isSurveySubmission(value: unknown): value is SurveySubmission;
