// @vitest-environment node
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerLibraryUserData } from '../electron/libraryUserData.mjs';

let profile: string;
let close: (() => void) | undefined;
const sender = {};
const detachedViewer = {};
type Handler = (event: { sender: object }, request?: unknown) => unknown;

function open() {
  const handlers = new Map<string, Handler>();
  close = registerLibraryUserData({
    ipcMain: { handle: (name: string, handler: Handler) => handlers.set(name, handler) },
    userDataPath: profile,
    isAuthorized: (candidate: object) => candidate === sender,
    getDetachedViewerImageId: (candidate: object) => candidate === detachedViewer ? 'viewer-image' : undefined,
  });
  return (name: string, request?: unknown, caller = sender) => handlers.get(name)!({ sender: caller }, request);
}

beforeEach(async () => {
  profile = await fs.mkdtemp(path.join(os.tmpdir(), 'imh-library-user-data-test-'));
});

afterEach(async () => {
  close?.();
  close = undefined;
  await fs.rm(profile, { recursive: true, force: true });
});

describe('isolated SQLite library storage', () => {
  it('resumes a committed import batch after restart and discards checkpoints for a changed source', () => {
    const ipc = open();
    const channel = 'library-personal-records';
    const domain = 'annotations';
    const first = { imageId: 'synthetic-1', isFavorite: true };
    const second = { imageId: 'synthetic-2', isFavorite: false };
    ipc(channel, { action: 'prepare-migration-domain', domain, fingerprint: 'original', total: 2 });
    ipc(channel, { action: 'migrate-records', domain, fingerprint: 'original', offset: 0, records: [first] });
    close?.();

    const restarted = open();
    expect(restarted(channel, { action: 'prepare-migration-domain', domain, fingerprint: 'original', total: 2 }))
      .toEqual({ written: 1 });
    expect(() => restarted(channel, { action: 'finish-migration' })).toThrow('incomplete');
    expect(() => restarted(channel, { action: 'read', domain })).toThrow('still being migrated');
    restarted(channel, { action: 'migrate-records', domain, fingerprint: 'original', offset: 1, records: [second] });

    expect(restarted(channel, { action: 'prepare-migration-domain', domain, fingerprint: 'changed', total: 1 }))
      .toEqual({ written: 0 });
    expect(() => restarted(channel, { action: 'migrate-records', domain, fingerprint: 'original', offset: 0, records: [first] }))
      .toThrow('stale');
    restarted(channel, { action: 'migrate-records', domain, fingerprint: 'changed', offset: 0, records: [second] });
    for (const empty of ['shadows', 'manualTags', 'clusterPreferences', 'automationRules']) {
      restarted(channel, { action: 'prepare-migration-domain', domain: empty, fingerprint: 'empty', total: 0 });
    }
    expect(restarted(channel, { action: 'finish-migration' })).toEqual({ ready: true });
    expect(restarted(channel, { action: 'read', domain })).toEqual({ records: [second] });
  });

  it('blocks writes before import, validates the import and preserves membership across reopening', async () => {
    const ipc = open();
    const collection = { id: 'fixture', name: 'Fixture', imageIds: ['file-1', 'offline-file'] };
    expect(ipc('library-collections', { action: 'status' })).toEqual({ ready: false });
    expect(() => ipc('library-collections', { action: 'put', collections: [collection] })).toThrow('migrat');
    expect(() => ipc('library-collections', { action: 'migrate', collections: [collection, collection] })).toThrow('count');
    expect(ipc('library-collections', { action: 'status' })).toEqual({ ready: false });
    ipc('library-collections', { action: 'migrate', collections: [collection] });
    const backupFolder = path.join(profile, 'provenance', 'library-user-data-backups');
    const [backupName] = await fs.readdir(backupFolder);
    const snapshot = new DatabaseSync(path.join(backupFolder, backupName), { readOnly: true });
    try {
      expect(JSON.parse(String(snapshot.prepare('SELECT payload FROM collections').get()?.payload))).toEqual(collection);
    } finally {
      snapshot.close();
    }
    close?.();
    const restarted = open();
    expect(restarted('library-collections', { action: 'list' })).toEqual({ collections: [collection] });
    restarted('library-collections', { action: 'migrate', collections: [] });
    expect(restarted('library-collections', { action: 'list' })).toEqual({ collections: [collection] });
  });

  it('lets a detached viewer edit shadow metadata for its image only', () => {
    const ipc = open();
    const channel = 'library-personal-records';
    ipc(channel, {
      action: 'migrate',
      snapshot: { annotations: [], shadows: [], manualTags: [], clusterPreferences: [], automationRules: [] },
    });
    expect(ipc(channel, { action: 'status' }, detachedViewer)).toEqual({ ready: true });
    ipc(channel, { action: 'patch', domain: 'shadows', id: 'viewer-image', patch: { set: { notes: 'Synthetic note' } } }, detachedViewer);
    expect(ipc(channel, { action: 'read', domain: 'shadows', ids: ['viewer-image'] }, detachedViewer)).toMatchObject({
      records: [{ imageId: 'viewer-image', notes: 'Synthetic note' }],
    });
    for (const request of [
      { action: 'read', domain: 'shadows' },
      { action: 'read', domain: 'shadows', ids: ['other-image'] },
      { action: 'patch', domain: 'annotations', id: 'viewer-image' },
      { action: 'migrate' },
    ]) {
      expect(() => ipc(channel, request, detachedViewer)).toThrow('unavailable in this window');
    }
    expect(() => ipc('library-user-data-backup', { action: 'list' }, detachedViewer)).toThrow('unavailable in this window');
  });

  it('keeps per-image auto-tag removals through repeated edits and restart', () => {
    const ipc = open();
    const channel = 'library-personal-records';
    const domain = 'autoTagOverrides';
    ipc(channel, {
      action: 'migrate',
      snapshot: { annotations: [], shadows: [], manualTags: [], clusterPreferences: [], automationRules: [] },
    });
    ipc(channel, { action: 'suppress-auto-tags', domain, id: 'fixture-image', tags: ['trees'] });
    ipc(channel, { action: 'suppress-auto-tags', domain, id: 'fixture-image', tags: ['trees', 'rocks'] });
    ipc(channel, { action: 'put', domain: 'annotations', records: [{ imageId: 'fixture-image', isFavorite: true }] });
    expect(ipc(channel, {
      action: 'transfer-auto-tag-overrides', move: true,
      transfers: [{ sourceImageId: 'fixture-image', targetImageId: 'moved-image' }],
    })).toEqual({ records: [{ imageId: 'fixture-image', tags: [] }, { imageId: 'moved-image', tags: ['trees', 'rocks'] }] });
    expect(ipc(channel, { action: 'read', domain: 'annotations' })).toEqual({
      records: [{ imageId: 'fixture-image', isFavorite: true }],
    });
    close?.();
    const restarted = open();
    expect(restarted(channel, { action: 'read', domain })).toEqual({
      records: [{ imageId: 'moved-image', tags: ['trees', 'rocks'] }],
    });
  });

  it('keeps the auto-tag removal generation after restarting', () => {
    const ipc = open();
    expect(ipc('auto-tag-generation')).toBe(0);
    expect(ipc('auto-tag-generation', { clear: true })).toBe(1);
    close?.();
    const restarted = open();
    expect(restarted('auto-tag-generation')).toBe(1);
    expect(restarted('auto-tag-generation', { clear: true })).toBe(2);
  });

  it('preserves annotations, notes and collection membership in a validated restore', () => {
    const ipc = open();
    const fixture = {
      annotations: [{ imageId: 'offline-file', isFavorite: true, tags: ['synthetic'], addedAt: 1, updatedAt: 1 }],
      shadows: [{ imageId: 'offline-file', notes: 'synthetic note', updatedAt: 1 }],
      manualTags: [{ name: 'synthetic', createdAt: 1, updatedAt: 1 }],
      clusterPreferences: [],
      automationRules: [],
    };
    expect(() => ipc('library-personal-records', { action: 'migrate', snapshot: { annotations: [] } })).toThrow('incomplete');
    expect(ipc('library-personal-records', { action: 'status' })).toEqual({ ready: false });
    ipc('library-personal-records', { action: 'migrate', snapshot: fixture });
    const collection = { id: 'fixture', name: 'Fixture', imageIds: ['offline-file'] };
    ipc('library-collections', { action: 'migrate', collections: [collection] });
    const snapshot = ipc('library-user-data-backup', { action: 'create' }) as { id: string };
    ipc('library-personal-records', {
      action: 'patch', domain: 'annotations', id: 'offline-file',
      patch: { set: { isFavorite: false }, removeTags: ['synthetic'] },
    });
    ipc('library-collections', { action: 'delete', id: 'fixture' });
    ipc('library-user-data-backup', { action: 'restore', id: snapshot.id });
    close?.();
    const restarted = open();
    for (const [domain, records] of Object.entries(fixture)) {
      expect(restarted('library-personal-records', { action: 'read', domain })).toEqual({ records });
    }
    expect(restarted('library-collections', { action: 'list' })).toEqual({ collections: [collection] });
  });

  it.each(['missing', 'corrupt'])('lists and restores backups with a %s database', async condition => {
    const ipc = open();
    ipc('library-personal-records', {
      action: 'migrate',
      snapshot: { annotations: [], shadows: [], manualTags: [], clusterPreferences: [], automationRules: [] },
    });
    const collection = { id: 'fixture', name: 'Fixture', imageIds: ['offline-file'] };
    ipc('library-collections', { action: 'migrate', collections: [collection] });
    const snapshot = ipc('library-user-data-backup', { action: 'create' }) as { id: string };
    close?.();
    const directory = path.join(profile, 'provenance');
    const active = path.join(directory, 'library-user-data.sqlite');
    if (condition === 'missing') await fs.unlink(active);
    else await fs.writeFile(active, 'synthetic corruption');

    const restarted = open();
    expect(restarted('library-user-data-backup', { action: 'list' })).toMatchObject({
      snapshots: expect.arrayContaining([expect.objectContaining({ id: snapshot.id })]),
    });
    expect(() => restarted('library-user-data-backup', { action: 'create' })).toThrow();
    restarted('library-user-data-backup', { action: 'restore', id: snapshot.id });
    expect(restarted('library-collections', { action: 'list' })).toEqual({ collections: [collection] });
    if (condition === 'corrupt') {
      const [preserved] = (await fs.readdir(directory)).filter(name => name.endsWith('.unreadable.sqlite'));
      expect(await fs.readFile(path.join(directory, preserved), 'utf8')).toBe('synthetic corruption');
    }
  });

  it('imports and reads a batch from 50,000 synthetic records', () => {
    const ipc = open();
    const annotations = Array.from({ length: 50_000 }, (_, index) => ({
      imageId: (index < 29_000 ? 'synthetic-folder-a::' : 'synthetic-folder-b::') + index,
      tags: [index % 2 ? 'odd' : 'even'],
      isFavorite: index % 10 === 0,
    }));
    ipc('library-personal-records', {
      action: 'migrate',
      snapshot: { annotations, shadows: [], manualTags: [], clusterPreferences: [], automationRules: [] },
    });
    const selected = [annotations[0], annotations[28_999], annotations[49_999]];
    expect(ipc('library-personal-records', {
      action: 'read', domain: 'annotations', ids: selected.map(record => record.imageId),
    })).toEqual({ records: selected });
  }, 30_000);
});
