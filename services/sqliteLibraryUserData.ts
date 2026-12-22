import type { UserDataSemanticPatch } from '../types';
import { openPreferencesDatabase, PREFERENCES_STORE_NAMES } from './preferencesDb';

const legacyStores = {
  annotations: PREFERENCES_STORE_NAMES.imageAnnotations,
  shadows: PREFERENCES_STORE_NAMES.shadowMetadata,
  manualTags: PREFERENCES_STORE_NAMES.manualTags,
  clusterPreferences: PREFERENCES_STORE_NAMES.clusterPreferences,
  automationRules: PREFERENCES_STORE_NAMES.automationRules,
} as const;

type Domain = keyof typeof legacyStores;
type Transfer = { sourceImageId: string; targetImageId: string };
type Snapshot = Record<Domain, unknown[]>;

export type LibraryPersonalRequest =
  | { action: 'status' }
  | { action: 'migrate'; snapshot: Snapshot }
  | { action: 'read'; domain: Domain; ids?: string[] }
  | { action: 'put'; domain: Domain; records: unknown[] }
  | { action: 'delete'; domain: Domain; ids: string[] }
  | { action: 'rename'; domain: Domain; id: string; targetId: string }
  | { action: 'patch'; domain: Domain; id: string; patch: UserDataSemanticPatch }
  | { action: 'transfer'; transfers: Transfer[]; move: boolean };

export function sqliteLibraryBridge() {
  return typeof window !== 'undefined' ? window.electronAPI?.libraryPersonalRecords : undefined;
}

async function readLegacySnapshot(): Promise<Snapshot> {
  const db = await openPreferencesDatabase({ context: 'library migration', disablePersistence: () => {} });
  if (!db) throw new Error('Could not open the previous library database.');
  try {
    return await new Promise<Snapshot>((resolve, reject) => {
      const tx = db.transaction(Object.values(legacyStores), 'readonly');
      const requests = Object.entries(legacyStores).map(([domain, name]) =>
        [domain, tx.objectStore(name).getAll()] as const);
      tx.oncomplete = () => resolve(Object.fromEntries(
        requests.map(([domain, request]) => [domain, request.result]),
      ) as Snapshot);
      tx.onabort = () => reject(tx.error ?? new Error('Library migration read was aborted.'));
      tx.onerror = () => reject(tx.error ?? new Error('Library migration read failed.'));
    });
  } finally {
    db.close();
  }
}

let migrating = false;
const migrationListeners = new Set<() => void>();

export const isSqliteLibraryMigrating = () => migrating;
export function subscribeToSqliteLibraryMigration(listener: () => void) {
  migrationListeners.add(listener);
  return () => { migrationListeners.delete(listener); };
}

function setMigrating(next: boolean) {
  if (migrating === next) return;
  migrating = next;
  for (const listener of migrationListeners) listener();
}

let initializing: Promise<void> | undefined;
let ready = false;

export async function initializeSqliteLibrary(): Promise<void> {
  const bridge = sqliteLibraryBridge();
  if (!bridge || ready) return;
  initializing ??= (async () => {
    if (!(await bridge({ action: 'status' })).ready) {
      setMigrating(true);
      await bridge({ action: 'migrate', snapshot: await readLegacySnapshot() });
    }
    ready = true;
  })().finally(() => {
    initializing = undefined;
    setMigrating(false);
  });
  await initializing;
}

export async function readSqliteLibraryRecords<T>(domain: Domain, ids?: string[]): Promise<T[]> {
  const bridge = sqliteLibraryBridge();
  if (!bridge) throw new Error('SQLite library storage is unavailable.');
  await initializeSqliteLibrary();
  const result = await bridge({ action: 'read', domain, ids });
  if (!result.records) throw new Error('The SQLite library could not be read.');
  return result.records as T[];
}
