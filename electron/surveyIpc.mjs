import {
  SURVEY_PATH, SURVEY_VERSION, hasExactKeys, isSurveyAppVersion, isSurveySubmission, surveyPlatform,
} from '../utils/surveyContract.mjs';

export function getSurveyEndpoint(config) {
  try {
    const url = new URL(config);
    if (url.protocol === 'https:' && url.pathname === SURVEY_PATH
        && !url.username && !url.password && !url.search && !url.hash) return url.href;
  } catch {
    return null;
  }
  return null;
}

function isTrustedFrame(event, window, rendererUrl) {
  return Boolean(window && !window.isDestroyed() && event.sender === window.webContents
    && event.senderFrame && event.senderFrame === event.sender.mainFrame
    && event.senderFrame.url.split(/[?#]/, 1)[0] === rendererUrl);
}

export function registerSurveyIpc({ ipcMain, getWindow, rendererUrl, configuredEndpoint,
  getVersion, platform, isOnline, fetchImpl = fetch }) {
  const endpoint = getSurveyEndpoint(configuredEndpoint);
  const system = surveyPlatform(platform);
  const getInfo = event => {
    if (!endpoint || !system || !isTrustedFrame(event, getWindow(), rendererUrl)) return null;
    const app_version = getVersion();
    return isSurveyAppVersion(app_version) ? { app_version, platform: system } : null;
  };

  ipcMain.handle('survey-info', getInfo);

  let sending = false;
  ipcMain.handle('survey-submit', async (event, draft) => {
    const info = getInfo(event);
    if (!info || !hasExactKeys(draft, ['submission_id', 'locale', 'audience', 'answers', 'details', 'comment'])) {
      return 'invalid';
    }

    const payload = { survey_version: SURVEY_VERSION, ...info, ...draft };
    if (!isSurveySubmission(payload)) return 'invalid';
    if (sending) return 'unavailable';
    if (!isOnline()) return 'offline';
    sending = true;
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(12_000),
        body: JSON.stringify(payload),
      });
      void response.body?.cancel().catch(() => {});
      if (response.status === 200) return 'success';
      if ([400, 413, 415].includes(response.status)) return 'invalid';
      if (response.status === 429) return 'rateLimited';
      return 'unavailable';
    } catch {
      return isOnline() ? 'unavailable' : 'offline';
    } finally {
      sending = false;
    }
  });
}
