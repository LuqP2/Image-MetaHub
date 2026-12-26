export const legacySurveyOptions = {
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

export const SURVEY_VERSION = 2;
export const SURVEY_PATH = '/v1/survey';
export const SURVEY_BODY_LIMIT = 16 * 1024;
export const SURVEY_DETAIL_LIMIT = 100;
export const SURVEY_COMMENT_LIMIT = 1000;

const legacyCommon = ['improvement', 'primary_use', 'generator', 'alternative', 'discovery'];
const legacyPaths = {
  free: [...legacyCommon, 'pro_exposure', 'free_reason'],
  trial_active: [...legacyCommon, 'trial_goal', 'trial_result'],
  trial_expired: [...legacyCommon, 'trial_usage', 'purchase_barrier'],
  pro: [...legacyCommon, 'purchase_reason', 'most_missed'],
};
const locales = ['en', 'pt-BR', 'es', 'de', 'fr', 'ja', 'ko', 'zh-CN', 'zh-TW'];

export function legacySurveyQuestions(audience) {
  return typeof audience === 'string' && Object.hasOwn(legacyPaths, audience) ? legacyPaths[audience] : [];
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
  if ((survey_version !== 1 && survey_version !== SURVEY_VERSION)
    || typeof submission_id !== 'string' || submission_id.length !== 36
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submission_id)
    || !isSurveyAppVersion(app_version)
    || !['windows', 'macos', 'linux'].includes(platform)
    || !locales.includes(locale) || !validText(comment, SURVEY_COMMENT_LIMIT)) return false;

  if (survey_version === SURVEY_VERSION) return isV2Response(audience, answers, details);

  const questions = legacySurveyQuestions(audience);
  return questions.length === 7 && hasExactKeys(answers, questions)
    && questions.every(id => answers[id] === null || legacySurveyOptions[id].includes(answers[id]))
    && questions.some(id => answers[id] !== null)
    && isRecord(details)
    && Object.entries(details).every(([id, text]) =>
      Object.hasOwn(answers, id) && answers[id] === 'other' && validText(text, SURVEY_DETAIL_LIMIT));
}

const features = ['compare', 'canvas', 'comfyui', 'a1111', 'models', 'prompts', 'editor', 'visual', 'batch', 'smart', 'analytics'];
const previousTools = ['file_manager', 'gallery', 'diffusion_toolkit', 'iib', 'sdpr', 'eagle', 'viewers', 'adobe', 'ai_manager', 'media_manager', 'specialized', 'scripts', 'none'];

export const surveyOptions = {
  first_goal: ['find', 'recover', 'organize', 'compare', 'integrations', 'models', 'preview', 'replace', 'curious', 'other'],
  context: ['experiment', 'personal', 'audience', 'professional', 'sell', 'training', 'development', 'collect', 'other'],
  generators: ['comfyui', 'forge', 'a1111', 'swarmui', 'invokeai', 'draw_things', 'sdnext', 'fooocus', 'midjourney', 'chatgpt', 'video', 'audio', 'three_d', 'other', 'no_ai'],
  previous_tool: previousTools,
  discovery: ['reddit', 'youtube', 'search', 'assistant', 'github', 'civitai', 'discord', 'twitter', 'article', 'directory', 'referral', 'tool', 'other', 'unknown'],
  frequency: ['daily_plus', 'daily', 'weekly', 'monthly', 'specific', 'new'],
  trial_barrier: ['unaware', 'unexplored', 'enough', 'save', 'interest', 'alternatives', 'no_pay', 'concerns', 'previous', 'other'],
  interest_feature: [...features, 'none', 'unsure', 'other'],
  free_workflow: ['browse', 'metadata', 'organize', 'recover', 'several', 'missing', 'other'],
  waiting_trial: ['time', 'session', 'project', 'larger', 'feature', 'waste', 'other'],
  competing_tool: ['generator', 'manager', 'compare', 'editor', 'models', 'scripts', 'several', 'other'],
  payment_preference: ['free_only', 'spending', 'rare', 'budget', 'value', 'other'],
  trial_concern: ['card', 'charges', 'data', 'privacy', 'end', 'other'],
  trial_trigger: ['locked', 'explore', 'project', 'compare', 'limit', 'purchase', 'curious', 'other'],
  useful_feature: [...features, 'several', 'untested', 'blocked', 'none', 'other'],
  intent: ['buy', 'evaluating', 'rare', 'price', 'competitor', 'temporary', 'free', 'unsure'],
  exploration_barrier: ['time', 'activity', 'start', 'unclear', 'need', 'technical', 'other'],
  blocked_feature: [...features, 'other'],
  low_value: ['free', 'fit', 'better', 'missing', 'hard', 'different', 'other'],
  tried_features: [...features, 'other', 'never', 'unsure'],
  purchase_barrier: ['enough', 'rare', 'price', 'time', 'missing', 'broken', 'competitor', 'unclear', 'checkout', 'later', 'no_pay', 'other'],
  enough_reason: ['unneeded', 'rare', 'alternatives', 'browse', 'size', 'unexplored', 'other'],
  closest_feature: [...features, 'several', 'none', 'other'],
  price_reason: ['budget', 'currency', 'frequency', 'free', 'spending', 'lifetime', 'lower', 'other'],
  time_reason: ['busy', 'activity', 'early', 'learning', 'technical', 'duration', 'other'],
  missing_area: ['compatibility', 'metadata', 'search', 'compare', 'playback', 'three_d', 'models', 'batch', 'editing', 'formats', 'other'],
  issue_area: ['metadata', 'indexing', 'performance', 'comfyui', 'a1111', 'models', 'visual', 'image', 'video', 'audio', 'three_d', 'compare', 'canvas', 'editor', 'files', 'other'],
  preferred_tool: previousTools.filter(option => option !== 'none'),
  unclear_reason: ['exclusive', 'same', 'find', 'benefit', 'small', 'other'],
  checkout_issue: ['method', 'declined', 'page', 'plan', 'concerns', 'activation', 'other'],
  purchase_delay: ['budget', 'project', 'discount', 'update', 'time', 'later', 'other'],
  purchase_motive: ['feature', 'time', 'replace', 'trial', 'value', 'lifetime', 'privacy', 'free_value', 'support', 'tied', 'other'],
  purchase_feature: [...features, 'several', 'core', 'none', 'other'],
  purchase_trigger: ['gate', 'expired', 'project', 'frequent', 'immediate', 'demo', 'recommendation', 'other'],
  time_saved: ['lt15', 'm15', 'm30', 'h1', 'h3', 'gt5', 'varies', 'unknown'],
  advantage: ['central', 'metadata', 'speed', 'scale', 'compare', 'generators', 'preview', 'cost', 'privacy', 'ease', 'other'],
  lifetime_reason: ['subscriptions', 'deal', 'years', 'recurring', 'predictable', 'other'],
  privacy_reason: ['local', 'prompts', 'upload', 'offline', 'tracking', 'client', 'other'],
  support_reason: ['daily', 'unique', 'time', 'updates', 'developer', 'continuity', 'indie', 'other'],
  highlight: ['search', 'workflows', 'library', 'preview', 'compare', 'generators', 'tools', 'privacy', 'value', 'other'],
};

const sharedOptions = {
  interest_feature: true,
  useful_feature: true,
  blocked_feature: true,
  tried_features: true,
  closest_feature: true,
  purchase_feature: true,
};

const detailPrompts = {
  generators: {'video': 'generators.video', 'audio': 'generators.audio', 'three_d': 'generators.three_d', 'other': 'generators.other'},
  previous_tool: {'viewers': 'previous_tool.viewers', 'adobe': 'previous_tool.adobe', 'ai_manager': 'previous_tool.ai_manager', 'media_manager': 'previous_tool.media_manager', 'specialized': 'previous_tool.specialized'},
  discovery: {'reddit': 'discovery.reddit', 'youtube': 'discovery.youtube', 'search': 'discovery.search', 'assistant': 'discovery.assistant', 'github': 'discovery.github', 'discord': 'discovery.discord', 'article': 'discovery.article', 'directory': 'discovery.directory', 'tool': 'discovery.tool', 'other': 'discovery.other'},
  free_workflow: {'missing': 'free_workflow.missing'},
  low_value: {'missing': 'low_value.missing'},
  purchase_delay: {'update': 'purchase_delay.update'},
};

const allOptionDetails = {
  competing_tool: 'whichTools',
  blocked_feature: 'whatHappened',
  missing_area: 'missingArea',
  issue_area: 'whatHappened',
  preferred_tool: 'preferredTool',
};

const common = ['first_goal', 'context', 'generators', 'previous_tool', 'discovery'];
const paths = {
  free: ['frequency', 'trial_barrier'],
  trial_active: ['trial_trigger', 'useful_feature'],
  trial_expired: ['tried_features', 'purchase_barrier'],
  pro: ['purchase_motive', 'purchase_feature'],
};

const followUps = {
  free: {
    controller: 'trial_barrier',
    fallback: 'pro_wish',
    branches: {
      unaware: 'interest_feature', unexplored: 'interest_feature',
      enough: 'free_workflow', interest: 'free_workflow',
      save: 'waiting_trial', alternatives: 'competing_tool', no_pay: 'payment_preference',
      concerns: 'trial_concern', previous: 'purchase_barrier', other: 'pro_wish',
    },
  },
  trial_active: {
    controller: 'useful_feature',
    fallback: 'intent',
    branches: { untested: 'exploration_barrier', blocked: 'blocked_feature', none: 'low_value' },
  },
  trial_expired: {
    controller: 'purchase_barrier',
    fallback: 'change_needed',
    branches: {
      enough: 'enough_reason', rare: 'closest_feature', price: 'price_reason', time: 'time_reason',
      missing: 'missing_area', broken: 'issue_area', competitor: 'preferred_tool', unclear: 'unclear_reason',
      checkout: 'checkout_issue', later: 'purchase_delay', no_pay: 'payment_preference', other: 'change_needed',
    },
  },
  pro: {
    controller: 'purchase_motive',
    fallback: 'highlight',
    branches: {
      feature: 'purchase_trigger', trial: 'purchase_trigger', time: 'time_saved',
      replace: 'advantage', value: 'advantage', lifetime: 'lifetime_reason', privacy: 'privacy_reason',
      free_value: 'support_reason', support: 'support_reason', tied: 'highlight', other: 'highlight',
    },
  },
};

export const surveyTextQuestions = ['pro_wish', 'change_needed'];
export const surveyExclusiveOptions = {
  context: [],
  generators: ['no_ai'],
  tried_features: ['never', 'unsure'],
};

export function surveyQuestions(audience, answers) {
  if (typeof audience !== 'string' || !Object.hasOwn(paths, audience)) return [];
  const { controller, fallback, branches } = followUps[audience];
  const answer = answers?.[controller];
  const last = typeof answer === 'string' && Object.hasOwn(branches, answer) ? branches[answer] : fallback;
  return [...common, ...paths[audience], last];
}

export function surveyOptionGroup(question, option) {
  if (Object.hasOwn(sharedOptions, question) && features.includes(option)) return 'features';
  return question === 'preferred_tool' ? 'previous_tool' : question;
}

export function surveyDetailPrompt(question, option) {
  if (!Object.hasOwn(surveyOptions, question) || !surveyOptions[question].includes(option)) return undefined;
  return allOptionDetails[question] ?? detailPrompts[question]?.[option] ?? (option === 'other' ? 'more' : undefined);
}

export function surveySelectedOptions(answer) {
  return Array.isArray(answer) ? answer : typeof answer === 'string' ? [answer] : [];
}

function isSurveyAnswer(question, answer) {
  if (answer === null) return true;
  if (surveyTextQuestions.includes(question)) {
    return validText(answer, SURVEY_COMMENT_LIMIT) && answer.trim().length > 0;
  }
  const choices = surveyOptions[question];
  const exclusive = surveyExclusiveOptions[question];
  // Accept the single-choice context sent by earlier v2 clients.
  if (exclusive && !(question === 'context' && typeof answer === 'string')) {
    return Array.isArray(answer) && answer.length > 0 && answer.length <= choices.length
      && Array.from(answer).every(option => choices.includes(option))
      && new Set(answer).size === answer.length
      && (answer.length === 1 || !answer.some(option => exclusive.includes(option)));
  }
  return choices.includes(answer);
}

function isV2Response(audience, answers, details) {
  if (!isRecord(answers)) return false;
  const questions = surveyQuestions(audience, answers);
  return questions.length === 8 && hasExactKeys(answers, questions)
    && questions.every(question => isSurveyAnswer(question, answers[question]))
    && questions.some(question => answers[question] !== null)
    && isRecord(details)
    && Object.entries(details).every(([key, text]) => {
      const [question, option, ...rest] = key.split('.');
      return rest.length === 0 && Object.hasOwn(answers, question)
        && surveyDetailPrompt(question, option) !== undefined
        && surveySelectedOptions(answers[question]).includes(option)
        && validText(text, SURVEY_DETAIL_LIMIT) && text.trim().length > 0;
    });
}

export const surveyBodySize = body => new TextEncoder().encode(body).length;
