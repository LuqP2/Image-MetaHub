import type { IndexedImage } from '../types';

const STORAGE_KEY = 'image-metahub-auto-tag-generation';
let generation = 0;
let known = false;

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
  return generation;
}

export function currentAutoTagGeneration(): number {
  return generation;
}

export function discardClearedAutoTags<T extends Pick<IndexedImage, 'autoTags' | 'autoTagsGeneration'>>(entry: T): T {
  if (entry.autoTags?.length && (!known || (entry.autoTagsGeneration ?? 0) < generation)) {
    return { ...entry, autoTags: undefined };
  }
  return entry;
}
