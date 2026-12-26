export const surveyOptions = {
  improvement: ['metadata', 'search', 'organize', 'compare', 'canvas', 'integrations', 'performance', 'other'],
  primary_use: ['find', 'recover', 'compare', 'organize', 'generate', 'canvas', 'models', 'exploring', 'other'],
  generator: ['comfyui', 'forge', 'a1111', 'swarmui', 'invokeai', 'draw_things', 'midjourney', 'online', 'several', 'no_ai', 'other'],
  alternative: ['file_manager', 'generator_gallery', 'ai_manager', 'photo_manager', 'several', 'no_replacement', 'wouldnt_miss', 'other'],
  discovery: ['reddit', 'youtube', 'ai_assistant', 'search', 'github', 'civitai', 'community', 'referral', 'directory', 'other', 'unknown'],
  pro_exposure: ['unaware', 'untried', 'gate', 'used_before', 'unknown'],
  free_reason: ['free_enough', 'exploring', 'unclear', 'rare_use', 'price', 'missing_or_broken', 'intend_to_buy', 'other'],
  trial_goal: ['compare', 'canvas', 'comfyui_a1111', 'smart_library', 'batch', 'analytics', 'unlimited_visual_search', 'model_manager', 'other', 'none'],
  trial_result: ['solved', 'evaluating', 'blocked', 'no_time', 'free_enough', 'other'],
  trial_usage: ['repeated', 'once_or_twice', 'blocked', 'never', 'unsure'],
  purchase_barrier: ['free_enough', 'rare_use', 'price', 'no_time', 'missing_or_broken', 'unclear', 'intend_to_buy', 'other'],
  purchase_reason: ['needed_feature', 'free_value', 'continuity', 'support_indie_dev', 'privacy', 'tied', 'other'],
  most_missed: ['compare', 'canvas', 'comfyui_a1111', 'smart_library', 'batch', 'analytics', 'unlimited_visual_search', 'model_manager', 'other', 'none'],
};

export const SURVEY_VERSION = 1;
export const SURVEY_PATH = '/v1/survey';
export const SURVEY_BODY_LIMIT = 16 * 1024;
export const SURVEY_DETAIL_LIMIT = 100;
export const SURVEY_COMMENT_LIMIT = 1000;

const common = ['improvement', 'primary_use', 'generator', 'alternative', 'discovery'];
const paths = {
  free: [...common, 'pro_exposure', 'free_reason'],
  trial_active: [...common, 'trial_goal', 'trial_result'],
  trial_expired: [...common, 'trial_usage', 'purchase_barrier'],
  pro: [...common, 'purchase_reason', 'most_missed'],
};
const locales = ['en', 'pt-BR', 'es', 'de', 'fr', 'ja', 'ko', 'zh-CN', 'zh-TW'];

export function surveyQuestions(audience) {
  return typeof audience === 'string' && Object.hasOwn(paths, audience) ? paths[audience] : [];
}

export function surveyPlatform(platform) {
  switch (platform) {
    case 'win32': return 'windows';
    case 'darwin': return 'macos';
    case 'linux': return 'linux';
    default: return null;
  }
}

export function isSurveyAppVersion(version) {
  return typeof version === 'string' && version.length <= 64
    && /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/.test(version)
    && version.trim() === version;
}

export const hasExactKeys = (value, keys) => isRecord(value)
  && Object.keys(value).length === keys.length
  && keys.every(key => Object.hasOwn(value, key));

function isRecord(value) {
  return value !== null && typeof value === 'object'
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

export const codePointCount = text => Array.from(text).length;
const validText = (text, limit) => typeof text === 'string' && codePointCount(text) <= limit;

export function isSurveySubmission(value) {
  if (!hasExactKeys(value, ['survey_version', 'submission_id', 'app_version', 'platform',
    'locale', 'audience', 'answers', 'details', 'comment'])) return false;
  const { survey_version, submission_id, app_version, platform, locale, audience, answers, details, comment } = value;
  if (survey_version !== SURVEY_VERSION
    || typeof submission_id !== 'string' || submission_id.length !== 36
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submission_id)
    || !isSurveyAppVersion(app_version)
    || !['windows', 'macos', 'linux'].includes(platform)
    || !locales.includes(locale)) return false;

  const questions = surveyQuestions(audience);
  return questions.length === 7 && hasExactKeys(answers, questions)
    && questions.every(id => answers[id] === null || surveyOptions[id].includes(answers[id]))
    && questions.some(id => answers[id] !== null)
    && isRecord(details)
    && Object.entries(details).every(([id, text]) =>
      Object.hasOwn(answers, id) && answers[id] === 'other' && validText(text, SURVEY_DETAIL_LIMIT))
    && validText(comment, SURVEY_COMMENT_LIMIT);
}
