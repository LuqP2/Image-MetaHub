import { describe, expect, it, vi } from 'vitest';
import { getSurveyEndpoint, registerSurveyIpc } from '../electron/surveyIpc.mjs';
import { surveyQuestions } from '../utils/surveyContract.mjs';

const rendererUrl = 'file:///isolated-test/index.html';
const endpoint = 'https://survey.test/v1/survey';
const audience = 'pro';
const draft = {
  submission_id: 'c45d298b-51a7-419b-b58d-a9bb96125309',
  locale: 'pt-BR',
  audience,
  answers: Object.fromEntries(surveyQuestions(audience).map(id => [id, id === 'improvement' ? 'metadata' : null])),
  details: {},
  comment: '',
};

function setup(platform = 'win32', configuredEndpoint = endpoint) {
  const handlers = new Map();
  const frame = { url: rendererUrl };
  const sender = { mainFrame: frame };
  const event = { sender, senderFrame: frame };
  const isOnline = vi.fn(() => true);
  const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 200 }));
  registerSurveyIpc({
    ipcMain: { handle: (channel: string, handler: unknown) => handlers.set(channel, handler) },
    getWindow: () => ({ isDestroyed: () => false, webContents: sender }),
    rendererUrl, configuredEndpoint, getVersion: () => '0.24.2',
    platform, isOnline, fetchImpl,
  });
  return {
    event, frame, fetchImpl, isOnline,
    info: (callingEvent = event) => handlers.get('survey-info')(callingEvent),
    submit: (input: unknown = draft, callingEvent = event) => handlers.get('survey-submit')(callingEvent, input),
  };
}

describe('survey IPC', () => {
  it.each([['win32', 'windows'], ['darwin', 'macos'], ['linux', 'linux']])(
    'declares the trusted app version and %s platform with no network request', (platform, name) => {
      const bridge = setup(platform);
      expect(bridge.info()).toEqual({ app_version: '0.24.2', platform: name });
      expect(bridge.fetchImpl).not.toHaveBeenCalled();
    },
  );

  it('requires configuration and the trusted main window and frame', async () => {
    for (const value of ['', 'http://survey.test/v1/survey', 'https://person@survey.test/v1/survey', endpoint + '?key=1']) {
      expect(getSurveyEndpoint(value)).toBeNull();
    }
    expect(setup('win32', '').info()).toBeNull();
    expect(setup('unknown').info()).toBeNull();
    const bridge = setup();
    const foreign = { ...bridge.event, sender: { mainFrame: bridge.frame } };
    const subframe = { ...bridge.event, senderFrame: { url: rendererUrl } };
    expect(bridge.info(subframe)).toBeNull();
    expect(await bridge.submit(draft, foreign)).toBe('invalid');
    expect(await bridge.submit({ ...draft, app_version: '1.0.0' })).toBe('invalid');
    bridge.frame.url = 'https://other.test';
    expect(await bridge.submit()).toBe('invalid');
    expect(bridge.fetchImpl).not.toHaveBeenCalled();
  });

  it('sends only the declared payload and blocks parallel submissions', async () => {
    const bridge = setup();
    const first = bridge.submit();
    expect(await bridge.submit()).toBe('unavailable');
    expect(await first).toBe('success');
    expect(bridge.fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = bridge.fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(endpoint);
    expect(init).toMatchObject({
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      credentials: 'omit', redirect: 'error',
    });
    expect(JSON.parse(init.body as string)).toEqual({ survey_version: 1, ...bridge.info(), ...draft });
  });

  it.each([[400, 'invalid'], [413, 'invalid'], [415, 'invalid'], [429, 'rateLimited'], [503, 'unavailable']])(
    'maps HTTP %s without marking success', async (status, outcome) => {
      const bridge = setup();
      bridge.fetchImpl.mockResolvedValueOnce(new Response(null, { status }));
      expect(await bridge.submit()).toBe(outcome);
    },
  );

  it('distinguishes offline from a timed-out request', async () => {
    const bridge = setup();
    bridge.isOnline.mockReturnValueOnce(false);
    expect(await bridge.submit()).toBe('offline');
    expect(bridge.fetchImpl).not.toHaveBeenCalled();
    bridge.fetchImpl.mockRejectedValueOnce(new DOMException('Timeout', 'TimeoutError'));
    expect(await bridge.submit()).toBe('unavailable');
    expect(await bridge.submit()).toBe('success');
    expect(bridge.fetchImpl.mock.calls[0][1].body).toBe(bridge.fetchImpl.mock.calls[1][1].body);
  });
});
