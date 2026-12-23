import type { UserDataSemanticPatch } from '../types';
import { openPreferencesDatabase, PREFERENCES_STORE_NAMES } from './preferencesDb';

const legacyStores = {
  annotations: PREFERENCES_STORE_NAMES.imageAnnotations,
  shadows: PREFERENCES_STORE_NAMES.shadowMetadata,
  manualTags: PREFERENCES_STORE_NAMES.manualTags,
  clusterPreferences: PREFERENCES_STORE_NAMES.clusterPreferences,
  automationRules: PREFERENCES_STORE_NAMES.automationRules,
} as const;

type LegacyDomain = keyof typeof legacyStores;
type Domain = LegacyDomain | 'autoTagOverrides';
type Transfer = { sourceImageId: string; targetImageId: string };
type Snapshot = Record<LegacyDomain, unknown[]>;

export type LibraryPersonalRequest =
  | { action: 'status' }
  | { action: 'migrate'; snapshot: Snapshot }
  | { action: 'prepare-migration-domain'; domain: LegacyDomain; fingerprint: string; total: number }
  | { action: 'migrate-records'; domain: LegacyDomain; fingerprint: string; offset: number; records: unknown[] }
  | { action: 'finish-migration' }
  | { action: 'read'; domain: Domain; ids?: string[] }
  | { action: 'put'; domain: Domain; records: unknown[] }
  | { action: 'delete'; domain: Domain; ids: string[] }
  | { action: 'rename'; domain: Domain; id: string; targetId: string }
  | { action: 'patch'; domain: Domain; id: string; patch: UserDataSemanticPatch }
  | { action: 'suppress-auto-tags'; domain: 'autoTagOverrides'; id: string; tags: string[] }
  | { action: 'transfer' | 'transfer-auto-tag-overrides'; transfers: Transfer[]; move: boolean };

export function sqliteLibraryBridge() {
  return typeof window !== 'undefined' ? window.electronAPI?.libraryPersonalRecords : undefined;
}

const migrationBatchSize = 512;

function readLegacyRecords(db: IDBDatabase, domain: LegacyDomain): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const name = legacyStores[domain];
    const tx = db.transaction(name, 'readonly');
    const request = tx.objectStore(name).getAll();
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? new Error('Library migration read was aborted.'));
    tx.onerror = () => reject(tx.error ?? new Error('Library migration read failed.'));
  });
}

async function prepareLegacyImport(bridge: NonNullable<ReturnType<typeof sqliteLibraryBridge>>) {
  const db = await openPreferencesDatabase({ context: 'library migration', disablePersistence: () => {} });
  if (!db) throw new Error('Could not open the previous library database.');
  try {
    for (const domain of Object.keys(legacyStores) as LegacyDomain[]) {
      const records = await readLegacyRecords(db, domain);
      // Verify the source before reusing a checkpoint after restart or downgrade.
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(records)));
      const fingerprint = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      const prepared = await bridge({ action: 'prepare-migration-domain', domain, fingerprint, total: records.length });
      if (prepared.ready) return;
      if (prepared.written === undefined || prepared.written < 0 || prepared.written > records.length) {
        throw new Error('Invalid library migration checkpoint.');
      }
      for (let offset = prepared.written; offset < records.length; offset += migrationBatchSize) {
        const batch = records.slice(offset, offset + migrationBatchSize);
        const result = await bridge({ action: 'migrate-records', domain, fingerprint, offset, records: batch });
        if (result.ready) return;
        if (result.written !== offset + batch.length) throw new Error('Library migration batch was not confirmed.');
      }
    }
    if (!(await bridge({ action: 'finish-migration' })).ready) {
      throw new Error('Library migration is still incomplete.');
    }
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
      await prepareLegacyImport(bridge);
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
