import type { Language } from '../i18n/useTranslation';

export type SurveyAudience = 'free' | 'trial_active' | 'trial_expired' | 'pro';
export type SurveyPlatform = 'windows' | 'macos' | 'linux';
export type SurveyQuestion =
  | 'first_goal' | 'context' | 'generators' | 'previous_tool' | 'discovery'
  | 'frequency' | 'trial_barrier' | 'interest_feature' | 'free_workflow' | 'waiting_trial'
  | 'competing_tool' | 'payment_preference' | 'trial_concern' | 'pro_wish'
  | 'trial_trigger' | 'useful_feature' | 'intent' | 'exploration_barrier' | 'blocked_feature' | 'low_value'
  | 'tried_features' | 'purchase_barrier' | 'enough_reason' | 'closest_feature' | 'price_reason'
  | 'time_reason' | 'missing_area' | 'issue_area' | 'preferred_tool' | 'unclear_reason'
  | 'checkout_issue' | 'purchase_delay' | 'change_needed'
  | 'purchase_motive' | 'purchase_feature' | 'purchase_trigger' | 'time_saved'
  | 'advantage' | 'lifetime_reason' | 'privacy_reason' | 'support_reason' | 'highlight';
export type SurveyTextQuestion = 'pro_wish' | 'change_needed';
export type SurveyAnswer = string | string[] | null;
export type SurveyAnswers = Partial<Record<SurveyQuestion, SurveyAnswer>>;
export type SurveyDetails = Record<string, string>;
export type SurveyTechnicalInfo = { app_version: string; platform: SurveyPlatform };
export type SurveyDraft = {
  submission_id: string;
  locale: Language;
  audience: SurveyAudience;
  answers: SurveyAnswers;
  details: SurveyDetails;
  comment: string;
};
export type SurveySubmission = SurveyDraft & SurveyTechnicalInfo & { survey_version: 2 };
type LegacySurveySubmission = Omit<SurveySubmission, 'survey_version' | 'answers'> & {
  survey_version: 1;
  answers: Record<string, string | null>;
};
export type SurveyResult = 'success' | 'invalid' | 'tooLarge' | 'rateLimited' | 'offline' | 'unavailable';

export const SURVEY_VERSION: 2;
export const SURVEY_PATH: '/v1/survey';
export const SURVEY_BODY_LIMIT: number;
export const SURVEY_DETAIL_LIMIT: number;
export const SURVEY_COMMENT_LIMIT: number;
export const legacySurveyOptions: Readonly<Record<string, readonly string[]>>;
export function legacySurveyQuestions(audience: unknown): readonly string[];
export const surveyOptions: Readonly<Record<Exclude<SurveyQuestion, SurveyTextQuestion>, readonly string[]>>;
export const surveyTextQuestions: readonly SurveyQuestion[];
export const surveyExclusiveOptions: Readonly<Partial<Record<SurveyQuestion, readonly string[]>>>;
export function surveyQuestions(audience: unknown, answers?: SurveyAnswers): readonly SurveyQuestion[];
export function surveyOptionGroup(question: SurveyQuestion, option: string): SurveyQuestion | 'features';
export function surveyDetailPrompt(question: SurveyQuestion, option: string): string | undefined;
export function surveySelectedOptions(answer: SurveyAnswer | undefined): string[];
export function surveyPlatform(platform: string): SurveyPlatform | null;
export function isSurveyAppVersion(version: unknown): version is string;
export function hasExactKeys(value: unknown, keys: string[]): value is Record<string, unknown>;
export function codePointCount(text: string): number;
export function surveyBodySize(body: string): number;
export function isSurveySubmission(value: unknown): value is SurveySubmission | LegacySurveySubmission;
