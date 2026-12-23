import { webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { openPreferencesDatabase, PREFERENCES_STORE_NAMES } from '../services/preferencesDb';
import { initializeSqliteLibrary, type LibraryPersonalRequest } from '../services/sqliteLibraryUserData';

afterEach(() => vi.unstubAllGlobals());

it('uses the committed checkpoint instead of sending previously imported records again', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const db = await openPreferencesDatabase({ context: 'synthetic test', disablePersistence: () => {} });
  if (!db) throw new Error('Synthetic IndexedDB was not available.');
  const previouslyImported = { imageId: 'fixture-1', isFavorite: false };
  const pending = { imageId: 'fixture-2', isFavorite: true };
  await new Promise<void>((resolve, reject) => {
    const name = PREFERENCES_STORE_NAMES.imageAnnotations;
    const tx = db.transaction(name, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.objectStore(name).put(previouslyImported);
    tx.objectStore(name).put(pending);
  });
  db.close();
  const bridge = vi.fn(async (request: LibraryPersonalRequest) => {
    switch (request.action) {
      case 'status': return { ready: false };
      case 'prepare-migration-domain': return { written: request.domain === 'annotations' ? 1 : 0 };
      case 'migrate-records': return { written: request.offset + request.records.length };
      case 'finish-migration': return { ready: true };
      default: throw new Error('Unexpected synthetic migration operation.');
    }
  });
  vi.stubGlobal('electronAPI', { libraryPersonalRecords: bridge });

  await initializeSqliteLibrary();
  expect(bridge.mock.calls.map(([request]) => request).filter(request => request.action === 'migrate-records'))
    .toEqual([expect.objectContaining({ domain: 'annotations', offset: 1, records: [pending] })]);
  expect(bridge).toHaveBeenLastCalledWith({ action: 'finish-migration' });
});
