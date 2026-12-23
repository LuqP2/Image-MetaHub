// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('trial IPC registration', () => {
  it('checks the sender and delegates signed activation in both Windows editions', () => {
    const source = readFileSync(new URL('../electron.mjs', import.meta.url), 'utf8');
    const handlers = source.slice(source.indexOf('function setupLicenseHandlers()'), source.indexOf('function broadcastLicenseStatusChanged'));
    expect(handlers).toContain('event.senderFrame === event.sender.mainFrame');
    expect(handlers).toContain('isTrialRenderer(event.senderFrame)');
    expect(handlers).toContain("['activate', 'recover', 'redeem']");
    expect(handlers).toContain('licenseManager.getStatus()).authorized');
    expect(handlers).toContain('trialManager.request(action, campaignId)');
    expect(handlers).not.toContain('isPortable');
    expect(handlers).not.toContain('trial:extend');
    expect(source).not.toContain('applyReleaseTrialExtension');
  });
});
