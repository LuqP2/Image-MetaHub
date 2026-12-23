import type { IndexedImage } from '../types';
import { readSqliteLibraryRecords, sqliteLibraryBridge } from './sqliteLibraryUserData';

const STORAGE_KEY = 'image-metahub-auto-tag-generation';
let generation = 0;
let known = false;
const suppressedByImage = new Map<string, Set<string>>();
let loadingOverrides: Promise<void> | undefined;
let pendingWrite: Promise<unknown> = Promise.resolve();

function writeOverrides<T>(work: () => Promise<T>) {
  const operation = pendingWrite.then(work);
  pendingWrite = operation.catch(() => {});
  return operation;
}

async function loadOverrides() {
  if (!sqliteLibraryBridge()) return;
  loadingOverrides ??= readSqliteLibraryRecords<{ imageId: string; tags: string[] }>('autoTagOverrides')
    .then(records => {
      for (const { imageId, tags } of records) {
        suppressedByImage.set(imageId, new Set(tags));
      }
    }).catch(error => {
      loadingOverrides = undefined;
      throw error;
    });
  await loadingOverrides;
}

export async function suppressAutoTags(imageId: string, tags: string[]): Promise<boolean> {
  const bridge = sqliteLibraryBridge();
  if (!bridge) return false;
  return writeOverrides(async () => {
    await loadOverrides();
    await bridge({ action: 'suppress-auto-tags', domain: 'autoTagOverrides', id: imageId, tags });
    const suppressed = suppressedByImage.get(imageId) ?? new Set<string>();
    for (const tag of tags) suppressed.add(tag);
    suppressedByImage.set(imageId, suppressed);
    return true;
  });
}

export async function transferAutoTagOverrides(
  transfers: Array<{ sourceImageId: string; targetImageId: string }>,
  mode: 'copy' | 'move',
): Promise<void> {
  const bridge = sqliteLibraryBridge();
  if (!bridge || !transfers.length) return;
  await writeOverrides(async () => {
    await loadOverrides();
    const { records } = await bridge({ action: 'transfer-auto-tag-overrides', transfers, move: mode === 'move' });
    if (!records) throw new Error('Could not transfer auto-tag overrides.');
    for (const { imageId, tags } of records as Array<{ imageId: string; tags: string[] }>) {
      if (tags.length) suppressedByImage.set(imageId, new Set(tags));
      else suppressedByImage.delete(imageId);
    }
  });
}

export async function loadAutoTagGeneration(clear = false): Promise<number> {
  if (window.electronAPI?.autoTagGeneration) {
    generation = Math.max(generation, await window.electronAPI.autoTagGeneration({ clear }));
  } else {
    const persisted = Number(window.localStorage.getItem(STORAGE_KEY)) || 0;
    generation = Math.max(persisted, generation);
    if (clear) {
      window.localStorage.setItem(STORAGE_KEY, String(generation + 1));
      generation += 1;
    }
  }
  known = true;
  if (!clear) await loadOverrides();
  return generation;
}

export function currentAutoTagGeneration(): number {
  return generation;
}

export function discardClearedAutoTags<T extends Pick<IndexedImage, 'id' | 'autoTags' | 'autoTagsGeneration'>>(entry: T): T {
  if (entry.autoTags?.length && (!known || (entry.autoTagsGeneration ?? 0) < generation)) {
    return { ...entry, autoTags: undefined };
  }
  const suppressed = suppressedByImage.get(entry.id);
  if (!suppressed || !entry.autoTags?.some(tag => suppressed.has(tag))) return entry;
  return { ...entry, autoTags: entry.autoTags.filter(tag => !suppressed.has(tag)) };
}
