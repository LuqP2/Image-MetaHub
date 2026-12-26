import { SURVEY_VERSION, surveyQuestions, type SurveyAnswer, type SurveyAnswers,
  type SurveyAudience, type SurveyDetails } from './surveyContract.mjs';

const key = `survey.progress.${SURVEY_VERSION}`;

export type SurveyProgress = {
  audience: SurveyAudience;
  step: number;
  editing: boolean;
  answers: SurveyAnswers;
  details: SurveyDetails;
  comment: string;
  selection: SurveyAnswer;
  attempt: { content: string; id: string } | null;
};

export function readSurveyProgress(): SurveyProgress | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as SurveyProgress | null;
    if (!value?.answers || !value.details || typeof value.comment !== 'string') return null;
    const count = surveyQuestions(value.audience, value.answers).length;
    return count && Number.isInteger(value.step) && value.step >= 0 && value.step <= count ? value : null;
  } catch {
    return null;
  }
}

export function saveSurveyProgress(value: SurveyProgress | null) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {
    // The quiz can still run without local storage.
  }
}
