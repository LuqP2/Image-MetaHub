/// <reference lib="dom" />

import type { ClusterPreference, ImageAnnotations, IndexedImage, ShadowMetadata, SmartCollection, TagInfo, UserDataSemanticPatch } from '../types';
import { initializeSqliteLibrary, readSqliteLibraryRecords, sqliteLibraryBridge } from './sqliteLibraryUserData';
import { commitLegacyUserDataPatch, type LegacyUserDataDomain } from './legacyUserDataMigrationSource';
import {
  openPreferencesDatabase,
  PREFERENCES_STORE_NAMES,
} from './preferencesDb';

const STORE_NAME = PREFERENCES_STORE_NAMES.imageAnnotations;
const MANUAL_TAGS_STORE_NAME = PREFERENCES_STORE_NAMES.manualTags;
const CLUSTER_PREFERENCES_STORE_NAME = PREFERENCES_STORE_NAMES.clusterPreferences;
const SMART_COLLECTIONS_STORE_NAME = PREFERENCES_STORE_NAMES.smartCollections;
const SHADOW_METADATA_STORE_NAME = PREFERENCES_STORE_NAMES.shadowMetadata;

type ManualTagRecord = {
  name: string;
  createdAt: number;
  updatedAt: number;
};

const inMemoryAnnotations: Map<string, ImageAnnotations> = new Map();

export async function patchLegacyUserData(domain: LegacyUserDataDomain, imageId: string, patch: UserDataSemanticPatch) {
  const sqlite = sqliteLibraryBridge();
  const result = sqlite
    ? await sqlite({ action: 'patch', domain: domain === 'annotation' ? 'annotations' : 'shadows', id: imageId, patch })
    : null;
  const committed = result
    ? { domain, legacyImageId: imageId, payload: result.payload ?? null, tombstone: result.payload == null, sourceVersion: 0, patch }
    : await commitLegacyUserDataPatch(domain, imageId, patch);
  if (domain === 'annotation') {
    if (committed.payload) {
      inMemoryAnnotations.set(imageId, { ...committed.payload, imageId } as unknown as ImageAnnotations);
    } else {
      inMemoryAnnotations.delete(imageId);
    }
  }
  return committed;
}
const inMemoryManualTags: Set<string> = new Set();
let isPersistenceDisabled = false;

function disablePersistence(error?: unknown) {
  if (isPersistenceDisabled) {
    return;
  }

  console.error(
    'IndexedDB open error for image annotations storage. Annotations persistence will be disabled for this session.',
    error,
  );
  isPersistenceDisabled = true;
}

function normalizeManualTagName(tagName: string): string {
  return tagName.trim().toLowerCase();
}

export const normalizeCollectionTagNames = (tagNames: string | null | undefined): string[] => {
  if (typeof tagNames !== 'string') {
    return [];
  }

  return Array.from(
    new Set(
      tagNames
        .split(',')
        .map((tagName) => tagName.trim().toLowerCase())
        .filter((tagName) => tagName.length > 0),
    ),
  );
};

const serializeCollectionTagNames = (tagNames: string[]): string | null =>
  tagNames.length > 0 ? tagNames.join(', ') : null;

const uniqueImageIds = (imageIds: unknown): string[] => {
  if (!Array.isArray(imageIds)) {
    return [];
  }

  return Array.from(
    new Set(
      imageIds
        .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
        .map((value) => value.trim()),
    ),
  );
};

const getExistingImageIdSet = (images: IndexedImage[]): Set<string> => {
  // Performance optimization: Avoid intermediate array allocation from .map()
  const existingIds = new Set<string>();
  for (let i = 0; i < images.length; i++) {
    existingIds.add(images[i].id);
  }
  return existingIds;
};

const filterExistingImageIds = (imageIds: string[], existingImageIdSet: Set<string>): string[] =>
  imageIds.filter((imageId) => existingImageIdSet.has(imageId));

export const resolveTagRuleMatchedImageIds = (
  sourceTag: string | null | undefined,
  images: IndexedImage[],
): string[] => {
  const sourceTags = normalizeCollectionTagNames(sourceTag);
  if (sourceTags.length === 0) {
    return [];
  }

  return uniqueImageIds(
    images
      .filter(
        (image) =>
          Array.isArray(image.tags) &&
          sourceTags.some((tagName) => image.tags.includes(tagName)),
      )
      .map((image) => image.id),
  );
};

async function openDatabase(): Promise<IDBDatabase | null> {
  return openPreferencesDatabase({
    context: 'image annotations storage',
    disablePersistence,
  });
}

/**
 * Load all annotations from IndexedDB
 */
export async function loadAllAnnotations(): Promise<Map<string, ImageAnnotations>> {
  if (sqliteLibraryBridge()) {
    const records = await readSqliteLibraryRecords<ImageAnnotations>('annotations');
    return new Map(records.map(record => [record.imageId, record]));
  }
  const db = await openDatabase();
  if (!db) throw new Error('Image annotation storage is unavailable.');

  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      const close = () => {
        try {
          db.close();
        } catch (error) {
          console.warn('Failed to close image annotations storage after load', error);
        }
      };

      transaction.oncomplete = close;
      transaction.onabort = close;
      transaction.onerror = close;

      request.onsuccess = () => {
        const results = request.result as ImageAnnotations[];
        inMemoryAnnotations.clear();
        for (const annotation of results) {
          inMemoryAnnotations.set(annotation.imageId, annotation);
        }
        resolve(new Map(inMemoryAnnotations));
      };

      request.onerror = () => {
        console.error('Failed to load image annotations', request.error);
        reject(request.error);
      };
    });
  } catch (error) {
    db.close();
    console.error('Failed to load image annotations from IndexedDB:', error);
    throw error;
  }
}

/**
 * Save a single annotation to IndexedDB
 */
export async function saveAnnotation(annotation: ImageAnnotations): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'put', domain: 'annotations', records: [annotation] });
    return;
  }
  if (isPersistenceDisabled) {
    throw new Error('Image annotation persistence is unavailable for this session.');
  }

  const db = await openDatabase();
  if (!db) {
    throw new Error('Image annotation persistence is unavailable.');
  }

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put(annotation);

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after save', error);
      }
    };

    transaction.oncomplete = () => {
      inMemoryAnnotations.set(annotation.imageId, annotation);
      close();
      resolve();
    };
    transaction.onabort = () => {
      close();
      reject(transaction.error ?? new Error('Image annotation transaction was aborted.'));
    };
    transaction.onerror = () => {
      close();
      reject(transaction.error ?? new Error('Image annotation transaction failed.'));
    };
  }).catch((error) => {
    console.error('IndexedDB save error for image annotation:', error);
    disablePersistence(error);
    throw error;
  });
}

/**
 * Delete an annotation from IndexedDB
 */

/**
 * Bulk delete multiple annotations in a single transaction
 */
export async function bulkDeleteAnnotations(imageIds: string[]): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'delete', domain: 'annotations', ids: imageIds });
    return;
  }
  if (imageIds.length === 0) {
    return;
  }
  if (isPersistenceDisabled) throw new Error('Image annotation persistence is unavailable for this session.');

  const db = await openDatabase();
  if (!db) {
    throw new Error('Image annotation persistence is unavailable.');
  }

  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    transaction.oncomplete = () => {
      for (const imageId of imageIds) inMemoryAnnotations.delete(imageId);
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      console.error('Failed to bulk delete image annotations', transaction.error);
      reject(transaction.error);
    };

    // Add all deletes to the transaction
    for (const imageId of imageIds) {
      store.delete(imageId);
    }
  }).catch((error) => {
    console.error('IndexedDB bulk delete error for image annotations:', error);
    disablePersistence(error);
    throw error;
  });
}

export async function deleteAnnotation(imageId: string): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'delete', domain: 'annotations', ids: [imageId] });
    return;
  }
  if (isPersistenceDisabled) {
    throw new Error('Image annotation persistence is unavailable for this session.');
  }

  const db = await openDatabase();
  if (!db) {
    throw new Error('Image annotation persistence is unavailable.');
  }

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.delete(imageId);

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after delete', error);
      }
    };

    transaction.oncomplete = () => {
      inMemoryAnnotations.delete(imageId);
      close();
      resolve();
    };
    transaction.onabort = () => {
      close();
      reject(transaction.error ?? new Error('Image annotation delete transaction was aborted.'));
    };
    transaction.onerror = () => {
      close();
      reject(transaction.error ?? new Error('Image annotation delete transaction failed.'));
    };
  }).catch((error) => {
    console.error('IndexedDB delete error for image annotation:', error);
    disablePersistence(error);
    throw error;
  });
}

async function cloneShadowMetadata(sourceImageId: string, targetImageId: string): Promise<boolean> {
  const currentShadow = await getShadowMetadata(sourceImageId);
  if (!currentShadow) {
    return false;
  }

  await saveShadowMetadata({
    ...currentShadow,
    imageId: targetImageId,
    updatedAt: Date.now(),
  });

  return true;
}


export async function bulkTransferImagePersistence(
  transfers: Array<{ sourceImageId: string; targetImageId: string }>,
  mode: 'copy' | 'move'
): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'transfer', transfers, move: mode === 'move' });
    return;
  }
  if (transfers.length === 0) return;

  // We can just loop and get them sequentially for simplicity, or we could do a bulkGet.
  // Given we have in-memory cache for annotations, sequential is relatively fast.
  const annotationsToSave: ImageAnnotations[] = [];
  const shadowsToSave: ShadowMetadata[] = [];

  for (const transfer of transfers) {
    if (transfer.sourceImageId === transfer.targetImageId) continue;

    const currentAnnotation = await getAnnotation(transfer.sourceImageId);
    if (currentAnnotation) {
      annotationsToSave.push({
        ...currentAnnotation,
        imageId: transfer.targetImageId,
        updatedAt: Date.now(),
      });
    }

    const currentShadow = await getShadowMetadata(transfer.sourceImageId);
    if (currentShadow) {
      shadowsToSave.push({
        ...currentShadow,
        imageId: transfer.targetImageId,
        updatedAt: Date.now(),
      });
    }
  }

  // 2. Bulk Save
  if (annotationsToSave.length > 0) {
    await bulkSaveAnnotations(annotationsToSave);
  }
  if (shadowsToSave.length > 0) {
    await bulkSaveShadowMetadata(shadowsToSave);
  }

  // 3. Bulk Delete for move
  if (mode === 'move') {
    const idsToDelete = transfers
      .filter(t => t.sourceImageId !== t.targetImageId)
      .map(t => t.sourceImageId);

    if (idsToDelete.length > 0) {
      await bulkDeleteAnnotations(idsToDelete);
      await bulkDeleteShadowMetadata(idsToDelete);
    }
  }
}

export async function transferImagePersistence(
  sourceImageId: string,
  targetImageId: string,
  mode: 'copy' | 'move',
): Promise<void> {
  if (sqliteLibraryBridge()) {
    await bulkTransferImagePersistence([{ sourceImageId, targetImageId }], mode);
    return;
  }
  if (!sourceImageId || !targetImageId || sourceImageId === targetImageId) {
    return;
  }

  const currentAnnotation = await getAnnotation(sourceImageId);
  if (currentAnnotation) {
    await saveAnnotation({
      ...currentAnnotation,
      imageId: targetImageId,
      updatedAt: Date.now(),
    });
  }

  const clonedShadow = await cloneShadowMetadata(sourceImageId, targetImageId);

  if (mode === 'move') {
    if (currentAnnotation) {
      await deleteAnnotation(sourceImageId);
    }
    if (clonedShadow) {
      await deleteShadowMetadata(sourceImageId);
    }
  }
}

/**
 * Bulk save multiple annotations in a single transaction (for performance)
 */
export async function bulkSaveAnnotations(annotations: ImageAnnotations[]): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'put', domain: 'annotations', records: annotations });
    return;
  }
  if (isPersistenceDisabled) {
    throw new Error('Image annotation persistence is unavailable for this session.');
  }

  const db = await openDatabase();
  if (!db) {
    throw new Error('Image annotation persistence is unavailable.');
  }

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after bulk save', error);
      }
    };

    transaction.oncomplete = () => {
      for (const annotation of annotations) inMemoryAnnotations.set(annotation.imageId, annotation);
      close();
      resolve();
    };
    transaction.onabort = () => {
      close();
      reject(transaction.error);
    };
    transaction.onerror = () => {
      close();
      console.error('Failed to bulk save image annotations', transaction.error);
      reject(transaction.error);
    };

    // Add all puts to the transaction
    for (const annotation of annotations) {
      store.put(annotation);
    }
  }).catch((error) => {
    console.error('IndexedDB bulk save error for image annotations:', error);
    disablePersistence(error);
    throw error;
  });
}

/**
 * Get a single annotation by imageId
 */
export async function getAnnotation(imageId: string): Promise<ImageAnnotations | null> {
  if (sqliteLibraryBridge()) return (await readSqliteLibraryRecords<ImageAnnotations>('annotations', [imageId]))[0] ?? null;
  // First check in-memory cache
  if (inMemoryAnnotations.has(imageId)) {
    return inMemoryAnnotations.get(imageId) || null;
  }

  if (isPersistenceDisabled) {
    return null;
  }

  const db = await openDatabase();
  if (!db) {
    return null;
  }

  return new Promise((resolve) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(imageId);

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after get', error);
      }
    };

    transaction.oncomplete = close;
    transaction.onabort = close;
    transaction.onerror = close;

    request.onsuccess = () => {
      const result = request.result as ImageAnnotations | undefined;
      if (result) {
        inMemoryAnnotations.set(imageId, result);
        resolve(result);
      } else {
        resolve(null);
      }
    };

    request.onerror = () => {
      console.error('Failed to get image annotation', request.error);
      resolve(null);
    };
  });
}

/**
 * Get all image IDs that are marked as favorites
 */
export async function getFavoriteImageIds(): Promise<string[]> {
  if (sqliteLibraryBridge()) {
    const records = await readSqliteLibraryRecords<ImageAnnotations>('annotations');
    return records.filter(record => record.isFavorite).map(record => record.imageId);
  }
  if (isPersistenceDisabled) {
    return Array.from(inMemoryAnnotations.values())
      .filter(ann => ann.isFavorite)
      .map(ann => ann.imageId);
  }

  const db = await openDatabase();
  if (!db) {
    return [];
  }

  return new Promise((resolve) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('isFavorite');
    const request = index.getAll(IDBKeyRange.only(true)); // Get all where isFavorite === true

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after favorite query', error);
      }
    };

    transaction.oncomplete = close;
    transaction.onabort = close;
    transaction.onerror = close;

    request.onsuccess = () => {
      const results = request.result as ImageAnnotations[];
      resolve(results.map(ann => ann.imageId));
    };

    request.onerror = () => {
      console.error('Failed to query favorite image IDs', request.error);
      resolve([]);
    };
  });
}

/**
 * Get all image IDs that have a specific tag
 */
export async function getImageIdsByTag(tag: string): Promise<string[]> {
  if (sqliteLibraryBridge()) {
    const records = await readSqliteLibraryRecords<ImageAnnotations>('annotations');
    return records.filter(record => record.tags.includes(tag)).map(record => record.imageId);
  }
  if (isPersistenceDisabled) {
    return Array.from(inMemoryAnnotations.values())
      .filter(ann => ann.tags.includes(tag))
      .map(ann => ann.imageId);
  }

  const db = await openDatabase();
  if (!db) {
    return [];
  }

  return new Promise((resolve) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const index = store.index('tags');
    const request = index.getAll(tag); // Get all with this tag (multiEntry index)

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after tag query', error);
      }
    };

    transaction.oncomplete = close;
    transaction.onabort = close;
    transaction.onerror = close;

    request.onsuccess = () => {
      const results = request.result as ImageAnnotations[];
      resolve(results.map(ann => ann.imageId));
    };

    request.onerror = () => {
      console.error('Failed to query image IDs by tag', request.error);
      resolve([]);
    };
  });
}

export async function ensureManualTagExists(tagName: string): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    const name = normalizeManualTagName(tagName);
    if (!name) return;
    await sqlite({ action: 'put', domain: 'manualTags', records: [{ name, createdAt: Date.now(), updatedAt: Date.now() }] });
    return;
  }
  const normalizedTag = normalizeManualTagName(tagName);
  if (!normalizedTag) {
    return;
  }

  const db = await openDatabase();
  if (!db) throw new Error('Manual tag storage is unavailable.');

  const timestamp = Date.now();

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(MANUAL_TAGS_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(MANUAL_TAGS_STORE_NAME);
    const request = store.get(normalizedTag);

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after ensuring manual tag', error);
      }
    };

    transaction.oncomplete = () => {
      inMemoryManualTags.add(normalizedTag);
      close();
      resolve();
    };
    transaction.onabort = () => {
      close();
      reject(transaction.error);
    };
    transaction.onerror = () => {
      close();
      reject(transaction.error);
    };

    request.onsuccess = () => {
      const existing = request.result as ManualTagRecord | undefined;
      const record: ManualTagRecord = existing
        ? { ...existing, updatedAt: timestamp }
        : { name: normalizedTag, createdAt: timestamp, updatedAt: timestamp };
      store.put(record);
    };

    request.onerror = () => {
      console.error('Failed to ensure manual tag exists', request.error);
      reject(request.error);
    };
  }).catch((error) => {
    console.error('IndexedDB ensure manual tag error:', error);
    throw error;
  });
}

export async function getAllManualTagNames(): Promise<string[]> {
  if (sqliteLibraryBridge()) {
    const records = await readSqliteLibraryRecords<ManualTagRecord>('manualTags');
    return records.map(record => record.name).sort((left, right) => left.localeCompare(right));
  }
  const db = await openDatabase();
  if (!db) throw new Error('Manual tag storage is unavailable.');

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(MANUAL_TAGS_STORE_NAME, 'readonly');
    const store = transaction.objectStore(MANUAL_TAGS_STORE_NAME);
    const request = store.getAllKeys();

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after loading manual tags', error);
      }
    };

    transaction.oncomplete = close;
    transaction.onabort = close;
    transaction.onerror = close;

    request.onsuccess = () => {
      const tagNames = (request.result as IDBValidKey[])
        .map((value) => String(value))
        .sort((a, b) => a.localeCompare(b));

      inMemoryManualTags.clear();
      for (const tagName of tagNames) {
        inMemoryManualTags.add(tagName);
      }

      resolve(tagNames);
    };

    request.onerror = () => {
      console.error('Failed to load manual tags', request.error);
      reject(request.error);
    };
  });
}

export async function renameManualTag(sourceTag: string, targetTag: string): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    const id = normalizeManualTagName(sourceTag);
    const targetId = normalizeManualTagName(targetTag);
    if (id && targetId && id !== targetId) await sqlite({ action: 'rename', domain: 'manualTags', id, targetId });
    return;
  }
  const normalizedSource = normalizeManualTagName(sourceTag);
  const normalizedTarget = normalizeManualTagName(targetTag);

  if (!normalizedSource || !normalizedTarget || normalizedSource === normalizedTarget) {
    return;
  }

  const db = await openDatabase();
  if (!db) throw new Error('Manual tag storage is unavailable.');

  const timestamp = Date.now();

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(MANUAL_TAGS_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(MANUAL_TAGS_STORE_NAME);
    const getSourceRequest = store.get(normalizedSource);
    const getTargetRequest = store.get(normalizedTarget);

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after renaming manual tag', error);
      }
    };

    transaction.oncomplete = () => {
      inMemoryManualTags.delete(normalizedSource);
      inMemoryManualTags.add(normalizedTarget);
      close();
      resolve();
    };
    transaction.onabort = () => {
      close();
      reject(transaction.error);
    };
    transaction.onerror = () => {
      close();
      reject(transaction.error);
    };

    let sourceRecord: ManualTagRecord | undefined;
    let targetRecord: ManualTagRecord | undefined;

    const finalize = () => {
      if (getSourceRequest.readyState !== 'done' || getTargetRequest.readyState !== 'done') {
        return;
      }

      const recordToSave: ManualTagRecord = targetRecord
        ? { ...targetRecord, updatedAt: timestamp }
        : {
            name: normalizedTarget,
            createdAt: sourceRecord?.createdAt ?? timestamp,
            updatedAt: timestamp,
          };

      store.put(recordToSave);
      store.delete(normalizedSource);
    };

    getSourceRequest.onsuccess = () => {
      sourceRecord = getSourceRequest.result as ManualTagRecord | undefined;
      finalize();
    };

    getTargetRequest.onsuccess = () => {
      targetRecord = getTargetRequest.result as ManualTagRecord | undefined;
      finalize();
    };

    getSourceRequest.onerror = () => {
      console.error('Failed to read source manual tag before rename', getSourceRequest.error);
      reject(getSourceRequest.error);
    };

    getTargetRequest.onerror = () => {
      console.error('Failed to read target manual tag before rename', getTargetRequest.error);
      reject(getTargetRequest.error);
    };
  }).catch((error) => {
    console.error('IndexedDB rename manual tag error:', error);
    throw error;
  });
}

export async function deleteManualTag(tagName: string): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'delete', domain: 'manualTags', ids: [normalizeManualTagName(tagName)] });
    return;
  }
  const normalizedTag = normalizeManualTagName(tagName);
  if (!normalizedTag) {
    return;
  }

  const db = await openDatabase();
  if (!db) throw new Error('Manual tag storage is unavailable.');

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(MANUAL_TAGS_STORE_NAME, 'readwrite');
    const store = transaction.objectStore(MANUAL_TAGS_STORE_NAME);
    const request = store.delete(normalizedTag);

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after deleting manual tag', error);
      }
    };

    transaction.oncomplete = () => {
      inMemoryManualTags.delete(normalizedTag);
      close();
      resolve();
    };
    transaction.onabort = () => {
      close();
      reject(transaction.error);
    };
    transaction.onerror = () => {
      close();
      reject(transaction.error);
    };

    request.onsuccess = () => {};
    request.onerror = () => {
      console.error('Failed to delete manual tag', request.error);
      reject(request.error);
    };
  }).catch((error) => {
    console.error('IndexedDB delete manual tag error:', error);
    throw error;
  });
}

/**
 * Get all tags with their usage counts
 */
export async function getAllTags(): Promise<TagInfo[]> {
  const annotations = await loadAllAnnotations();
  const manualTags = await getAllManualTagNames();

  const tagCounts = new Map<string, number>();

  for (const tagName of manualTags) {
    tagCounts.set(tagName, 0);
  }

  for (const annotation of annotations.values()) {
    for (const tag of annotation.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }

  const tags: TagInfo[] = Array.from(tagCounts.entries()).map(([name, count]) => ({
    name,
    count,
  }));

  // Sort alphabetically by default
  tags.sort((a, b) => a.name.localeCompare(b.name));

  return tags;
}

/**
 * Clear all annotations (for testing/reset)
 */
export async function clearAllAnnotations(): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    const records = await readSqliteLibraryRecords<ImageAnnotations>('annotations');
    await sqlite({ action: 'delete', domain: 'annotations', ids: records.map(record => record.imageId) });
    return;
  }
  inMemoryAnnotations.clear();

  if (isPersistenceDisabled) {
    return;
  }

  const db = await openDatabase();
  if (!db) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.clear();

    const close = () => {
      try {
        db.close();
      } catch (error) {
        console.warn('Failed to close image annotations storage after clear', error);
      }
    };

    transaction.oncomplete = close;
    transaction.onabort = close;
    transaction.onerror = close;

    request.onsuccess = () => resolve();
    request.onerror = () => {
      console.error('Failed to clear image annotations', request.error);
      reject(request.error);
    };
  }).catch((error) => {
    console.error('IndexedDB clear error for image annotations:', error);
    disablePersistence(error);
  });
}

// ===== Cluster Preferences Functions (Phase 1) =====

/**
 * Get cluster preference by ID
 */
export async function getClusterPreference(clusterId: string): Promise<ClusterPreference | null> {
  if (sqliteLibraryBridge()) return (await readSqliteLibraryRecords<ClusterPreference>('clusterPreferences', [clusterId]))[0] ?? null;
  const db = await openDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    const transaction = db.transaction([CLUSTER_PREFERENCES_STORE_NAME], 'readonly');
    const store = transaction.objectStore(CLUSTER_PREFERENCES_STORE_NAME);
    const request = store.get(clusterId);

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => {
      console.error('Error getting cluster preference:', request.error);
      resolve(null);
    };
  });
}

/**
 * Save cluster preference
 */
export async function saveClusterPreference(preference: ClusterPreference): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'put', domain: 'clusterPreferences', records: [preference] });
    return;
  }
  const db = await openDatabase();
  if (!db) return;

  preference.updatedAt = Date.now();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([CLUSTER_PREFERENCES_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(CLUSTER_PREFERENCES_STORE_NAME);
    const request = store.put(preference);

    request.onsuccess = () => resolve();
    request.onerror = () => {
      console.error('Error saving cluster preference:', request.error);
      reject(request.error);
    };
  });
}

/**
 * Delete cluster preference
 */
export async function deleteClusterPreference(clusterId: string): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'delete', domain: 'clusterPreferences', ids: [clusterId] });
    return;
  }
  const db = await openDatabase();
  if (!db) return;

  return new Promise((resolve, reject) => {
    const transaction = db.transaction([CLUSTER_PREFERENCES_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(CLUSTER_PREFERENCES_STORE_NAME);
    const request = store.delete(clusterId);

    request.onsuccess = () => resolve();
    request.onerror = () => {
      console.error('Error deleting cluster preference:', request.error);
      reject(request.error);
    };
  });
}

/**
 * Get all cluster preferences
 */
export async function getAllClusterPreferences(): Promise<ClusterPreference[]> {
  if (sqliteLibraryBridge()) return readSqliteLibraryRecords<ClusterPreference>('clusterPreferences');
  const db = await openDatabase();
  if (!db) return [];

  return new Promise((resolve) => {
    const transaction = db.transaction([CLUSTER_PREFERENCES_STORE_NAME], 'readonly');
    const store = transaction.objectStore(CLUSTER_PREFERENCES_STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => {
      console.error('Error getting all cluster preferences:', request.error);
      resolve([]);
    };
  });
}

/**
 * Mark images as best in a cluster
 */
export async function markAsBest(clusterId: string, imageIds: string[]): Promise<void> {
  const existing = await getClusterPreference(clusterId);

  const preference: ClusterPreference = existing || {
    clusterId,
    bestImageIds: [],
    archivedImageIds: [],
    isExpanded: false,
    updatedAt: Date.now(),
  };

  // Add to best images (avoid duplicates)
  preference.bestImageIds = [...new Set([...preference.bestImageIds, ...imageIds])];

  // Remove from archived if present
  preference.archivedImageIds = preference.archivedImageIds.filter(
    (id) => !imageIds.includes(id)
  );

  await saveClusterPreference(preference);
}

/**
 * Mark images for archival in a cluster
 */
export async function markForArchive(clusterId: string, imageIds: string[]): Promise<void> {
  const existing = await getClusterPreference(clusterId);

  const preference: ClusterPreference = existing || {
    clusterId,
    bestImageIds: [],
    archivedImageIds: [],
    isExpanded: false,
    updatedAt: Date.now(),
  };

  // Add to archived (avoid duplicates)
  preference.archivedImageIds = [...new Set([...preference.archivedImageIds, ...imageIds])];

  // Remove from best if present
  preference.bestImageIds = preference.bestImageIds.filter((id) => !imageIds.includes(id));

  await saveClusterPreference(preference);
}

// ===== Smart Collections Functions (Phase 1) =====

export function normalizeSmartCollection(
  collection: Partial<SmartCollection> & Pick<SmartCollection, 'id' | 'name' | 'createdAt' | 'updatedAt'>,
  fallbackSortIndex = 0,
): SmartCollection {
  const imageIds = uniqueImageIds(collection.imageIds);
  const snapshotImageIds = uniqueImageIds(collection.snapshotImageIds);
  const excludedImageIds = uniqueImageIds(collection.excludedImageIds);
  const sourceTag = serializeCollectionTagNames(normalizeCollectionTagNames(collection.sourceTag));
  const kind = collection.kind === 'tag_rule' ? 'tag_rule' : 'manual';
  const autoUpdate = kind === 'tag_rule' ? collection.autoUpdate !== false : false;
  const coverImageId =
    typeof collection.coverImageId === 'string'
      ? collection.coverImageId
      : typeof collection.thumbnailId === 'string'
      ? collection.thumbnailId
      : null;
  const normalizedCount = Number.isFinite(collection.imageCount)
    ? Math.max(0, Number(collection.imageCount))
    : kind === 'tag_rule'
    ? (autoUpdate ? 0 : snapshotImageIds.length)
    : imageIds.length;

  return {
    id: collection.id,
    kind,
    name: collection.name.trim(),
    description: collection.description?.trim() || undefined,
    coverImageId,
    sortIndex: Number.isFinite(collection.sortIndex) ? Number(collection.sortIndex) : fallbackSortIndex,
    sourceTag,
    autoUpdate,
    imageIds,
    snapshotImageIds,
    excludedImageIds,
    imageCount: normalizedCount,
    thumbnailId: coverImageId ?? undefined,
    createdAt: collection.createdAt,
    updatedAt: collection.updatedAt,
    type: collection.type,
    query: collection.query,
  };
}

export function resolveSmartCollectionImageIds(collection: SmartCollection, images: IndexedImage[]): string[] {
  const existingImageIdSet = getExistingImageIdSet(images);
  const manualImageIds = filterExistingImageIds(uniqueImageIds(collection.imageIds), existingImageIdSet);

  if (collection.kind === 'manual') {
    return manualImageIds;
  }

  if (collection.autoUpdate !== false) {
    const excludedImageIdSet = new Set(uniqueImageIds(collection.excludedImageIds));
    const matchedImageIds = resolveTagRuleMatchedImageIds(collection.sourceTag, images);
    if (matchedImageIds.length === 0) {
      return manualImageIds.filter((imageId) => !excludedImageIdSet.has(imageId));
    }

    return uniqueImageIds([...manualImageIds, ...matchedImageIds]).filter(
      (imageId) => !excludedImageIdSet.has(imageId),
    );
  }

  return uniqueImageIds([
    ...manualImageIds,
    ...filterExistingImageIds(uniqueImageIds(collection.snapshotImageIds), existingImageIdSet),
  ]);
}

export function resolveSmartCollectionImages(collection: SmartCollection, images: IndexedImage[]): IndexedImage[] {
  const imageLookup = new Map<string, IndexedImage>();
  for (const image of images) {
    imageLookup.set(image.id, image);
  }
  return resolveSmartCollectionImageIds(collection, images)
    .map((imageId) => imageLookup.get(imageId))
    .filter((image): image is IndexedImage => Boolean(image));
}

export function resolveSmartCollectionImageCount(collection: SmartCollection, images: IndexedImage[]): number {
  return resolveSmartCollectionImageIds(collection, images).length;
}

export async function getSmartCollection(id: string): Promise<SmartCollection | null> {
  return (await getAllSmartCollections()).find(collection => collection.id === id) ?? null;
}

type CollectionWrite = { action: 'put'; collections: SmartCollection[] } | { action: 'delete'; id: string };

async function writeCollections(operation: CollectionWrite): Promise<void> {
  const desktop = typeof window !== 'undefined' && window.electronAPI?.libraryCollections;
  if (desktop) {
    await desktop(operation);
    return;
  }
  const db = await openDatabase();
  if (!db) throw new Error('Collection storage is unavailable.');
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SMART_COLLECTIONS_STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Collection change was aborted.'));
      tx.onerror = () => reject(tx.error ?? new Error('Collection change failed.'));
      const store = tx.objectStore(SMART_COLLECTIONS_STORE_NAME);
      if (operation.action === 'delete') {
        store.delete(operation.id);
      } else {
        for (const collection of operation.collections) store.put(collection);
      }
    });
  } finally {
    db.close();
  }
}

export async function saveSmartCollection(collection: SmartCollection): Promise<void> {
  await bulkSaveSmartCollections([collection]);
}

export async function bulkSaveSmartCollections(collections: SmartCollection[]): Promise<void> {
  if (collections.length === 0) return;
  const updatedAt = Date.now();
  await writeCollections({
    action: 'put',
    collections: collections.map(collection => normalizeSmartCollection({ ...collection, updatedAt }, collection.sortIndex)),
  });
}

export async function deleteSmartCollection(id: string): Promise<void> {
  await writeCollections({ action: 'delete', id });
}

async function readLegacyCollections(): Promise<SmartCollection[]> {
  const db = await openDatabase();
  if (!db) throw new Error('Collection storage is unavailable.');
  try {
    return await new Promise<SmartCollection[]>((resolve, reject) => {
      const tx = db.transaction(SMART_COLLECTIONS_STORE_NAME, 'readonly');
      const request = tx.objectStore(SMART_COLLECTIONS_STORE_NAME).getAll();
      tx.oncomplete = () => resolve(request.result as SmartCollection[]);
      tx.onabort = () => reject(tx.error ?? new Error('Collection read was aborted.'));
      tx.onerror = () => reject(tx.error ?? new Error('Collection read failed.'));
    });
  } finally {
    db.close();
  }
}

export async function getAllSmartCollections(): Promise<SmartCollection[]> {
  const desktop = typeof window !== 'undefined' && window.electronAPI?.libraryCollections;
  let records: SmartCollection[];
  if (desktop) {
    await initializeSqliteLibrary();
    const status = await desktop({ action: 'status' });
    if (!status.ready) {
      // Read a complete committed legacy transaction before attempting cutover.
      // The main process serializes imports and excludes ordinary writes until
      // the data and completion marker have both committed.
      await desktop({ action: 'migrate', collections: await readLegacyCollections() });
    }
    const result = await desktop({ action: 'list' });
    if (!result.collections) throw new Error('Could not read collections.');
    records = result.collections;
  } else {
    records = await readLegacyCollections();
  }

  return records.map((collection, index) => normalizeSmartCollection(collection, index))
    .sort((a, b) => a.sortIndex - b.sortIndex || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export async function getSmartCollectionsByType(type: SmartCollection['type']): Promise<SmartCollection[]> {
  return (await getAllSmartCollections()).filter(collection => collection.type === type);
}

export async function reorderSmartCollections(collections: SmartCollection[]): Promise<SmartCollection[]> {
  const normalizedCollections = collections.map((collection, index) =>
    normalizeSmartCollection(
      {
        ...collection,
        sortIndex: index,
        updatedAt: Date.now(),
      },
      index,
    ),
  );

  await bulkSaveSmartCollections(normalizedCollections);
  return normalizedCollections;
}

export async function addImagesToSmartCollection(
  collection: SmartCollection,
  imageIds: string[],
): Promise<SmartCollection> {
  const targetIds = uniqueImageIds(imageIds);
  const targetIdSet = new Set(targetIds);
  const nextCollection = normalizeSmartCollection(
    {
      ...collection,
      imageIds: [...uniqueImageIds(collection.imageIds), ...targetIds],
      excludedImageIds: uniqueImageIds(collection.excludedImageIds).filter((imageId) => !targetIdSet.has(imageId)),
      imageCount: uniqueImageIds([...(collection.imageIds ?? []), ...targetIds]).length,
      updatedAt: Date.now(),
    },
    collection.sortIndex,
  );

  await saveSmartCollection(nextCollection);
  return nextCollection;
}

export async function removeImagesFromSmartCollection(
  collection: SmartCollection,
  imageIds: string[],
): Promise<SmartCollection> {
  const targetIdSet = new Set(uniqueImageIds(imageIds));
  const nextIds = uniqueImageIds(collection.imageIds).filter((imageId) => !targetIdSet.has(imageId));
  const nextSnapshotIds = uniqueImageIds(collection.snapshotImageIds).filter(
    (imageId) => !targetIdSet.has(imageId),
  );
  const nextExcludedIds =
    collection.kind === 'tag_rule' && collection.autoUpdate !== false
      ? uniqueImageIds([...uniqueImageIds(collection.excludedImageIds), ...Array.from(targetIdSet)])
      : uniqueImageIds(collection.excludedImageIds).filter((imageId) => !targetIdSet.has(imageId));
  const nextImageCount =
    collection.kind === 'tag_rule' && collection.autoUpdate === false
      ? uniqueImageIds([...nextIds, ...nextSnapshotIds]).length
      : nextIds.length;
  const nextCollection = normalizeSmartCollection(
    {
      ...collection,
      imageIds: nextIds,
      snapshotImageIds: nextSnapshotIds,
      excludedImageIds: nextExcludedIds,
      imageCount: nextImageCount,
      updatedAt: Date.now(),
    },
    collection.sortIndex,
  );

  await saveSmartCollection(nextCollection);
  return nextCollection;
}

// ===== Shadow Metadata Functions =====

export async function loadLegacyShadowNotes(): Promise<Map<string, { notes: string }>> {
  if (sqliteLibraryBridge()) {
    const records = await readSqliteLibraryRecords<ShadowMetadata>('shadows');
    return new Map(records.filter(record => Boolean(record.notes))
      .map(record => [record.imageId, { notes: record.notes! }]));
  }
  const db = await openDatabase();
  if (!db || !db.objectStoreNames.contains(SHADOW_METADATA_STORE_NAME)) return new Map();
  return new Promise((resolve, reject) => {
    const request = db.transaction(SHADOW_METADATA_STORE_NAME, 'readonly')
      .objectStore(SHADOW_METADATA_STORE_NAME).getAll();
    request.onsuccess = () => {
      const notes = new Map<string, { notes: string }>();
      for (const shadow of request.result as ShadowMetadata[]) {
        if (typeof shadow.notes === 'string') notes.set(shadow.imageId, { notes: shadow.notes });
      }
      resolve(notes);
    };
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get shadow metadata for an image
 */
/** Read a batch with one connection and a consistent view of both stores. */
export async function readLegacyImageData(imageIds: string[]): Promise<{
  annotations: Map<string, ImageAnnotations>;
  shadows: Map<string, ShadowMetadata>;
}> {
  if (sqliteLibraryBridge()) {
    if (imageIds.length === 0) return { annotations: new Map(), shadows: new Map() };
    const [annotations, shadows] = await Promise.all([
      readSqliteLibraryRecords<ImageAnnotations>('annotations', imageIds),
      readSqliteLibraryRecords<ShadowMetadata>('shadows', imageIds),
    ]);
    return {
      annotations: new Map(annotations.map(record => [record.imageId, record])),
      shadows: new Map(shadows.map(record => [record.imageId, record])),
    };
  }
  const annotations = new Map<string, ImageAnnotations>();
  const shadows = new Map<string, ShadowMetadata>();
  if (imageIds.length === 0) return { annotations, shadows };
  const db = await openDatabase();
  if (!db) throw new Error('Image data storage is unavailable.');

  try {
    const batchSize = 512;
    for (let offset = 0; offset < imageIds.length; offset += batchSize) {
      const batch = imageIds.slice(offset, offset + batchSize);
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_NAME, SHADOW_METADATA_STORE_NAME], 'readonly');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error('Image data read was aborted.'));
        tx.onerror = () => reject(tx.error ?? new Error('Image data read failed.'));
        const annotationStore = tx.objectStore(STORE_NAME);
        const shadowStore = tx.objectStore(SHADOW_METADATA_STORE_NAME);
        for (const id of batch) {
          const annotation = annotationStore.get(id);
          annotation.onsuccess = () => {
            if (annotation.result) annotations.set(id, annotation.result);
          };
          const shadow = shadowStore.get(id);
          shadow.onsuccess = () => {
            if (shadow.result) shadows.set(id, shadow.result);
          };
        }
      });
    }
    return { annotations, shadows };
  } finally {
    db.close();
  }
}

export async function getShadowMetadata(imageId: string): Promise<ShadowMetadata | null> {
  if (sqliteLibraryBridge()) return (await readSqliteLibraryRecords<ShadowMetadata>('shadows', [imageId]))[0] ?? null;
  const db = await openDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    // Check if store exists first (safety check for old versions or partial migrations)
    if (!db.objectStoreNames.contains(SHADOW_METADATA_STORE_NAME)) {
      db.close();
      resolve(null);
      return;
    }

    const transaction = db.transaction([SHADOW_METADATA_STORE_NAME], 'readonly');
    const store = transaction.objectStore(SHADOW_METADATA_STORE_NAME);
    const request = store.get(imageId);
    transaction.oncomplete = () => db.close();
    transaction.onabort = () => db.close();

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => {
      console.error('Error getting shadow metadata:', request.error);
      resolve(null);
    };
  });
}

/**
 * Save shadow metadata for an image
 */
export async function saveShadowMetadata(metadata: ShadowMetadata): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'put', domain: 'shadows', records: [{ ...metadata, updatedAt: metadata.updatedAt ?? Date.now() }] });
    return;
  }
  const db = await openDatabase();
  if (!db) return;

  const record = { ...metadata, updatedAt: metadata.updatedAt ?? Date.now() };

  return new Promise((resolve, reject) => {
     // Check if store exists
    if (!db.objectStoreNames.contains(SHADOW_METADATA_STORE_NAME)) {
      reject(new Error('Shadow metadata store not found'));
      return;
    }

    const transaction = db.transaction([SHADOW_METADATA_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(SHADOW_METADATA_STORE_NAME);
    const transactionDone = () => db.close();
    store.put(record);
    transaction.oncomplete = () => { transactionDone(); resolve(); };
    transaction.onabort = () => { transactionDone(); reject(transaction.error ?? new Error('Shadow metadata transaction was aborted.')); };
    transaction.onerror = () => { transactionDone(); reject(transaction.error ?? new Error('Shadow metadata transaction failed.')); };
  });
}

/**
 * Save shadow metadata for multiple images in a single transaction.
 */
export async function bulkSaveShadowMetadata(metadataRecords: ShadowMetadata[]): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'put', domain: 'shadows', records: metadataRecords });
    return;
  }
  const db = await openDatabase();
  if (!db || metadataRecords.length === 0) return;

  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(SHADOW_METADATA_STORE_NAME)) {
      reject(new Error('Shadow metadata store not found'));
      return;
    }

    const transaction = db.transaction([SHADOW_METADATA_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(SHADOW_METADATA_STORE_NAME);

    for (const record of metadataRecords) {
      store.put({
        ...record,
        updatedAt: record.updatedAt ?? Date.now(),
      });
    }

    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => {
      console.error('Error bulk saving shadow metadata:', transaction.error);
      db.close();
      reject(transaction.error);
    };
  });
}

/**
 * Delete shadow metadata for an image
 */

/**
 * Delete shadow metadata for multiple images
 */
export async function bulkDeleteShadowMetadata(imageIds: string[]): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'delete', domain: 'shadows', ids: imageIds });
    return;
  }
  const db = await openDatabase();
  if (!db || imageIds.length === 0) return;

  return new Promise((resolve, reject) => {
    // Check if store exists
    if (!db.objectStoreNames.contains(SHADOW_METADATA_STORE_NAME)) {
      resolve(); // Treat as success if store doesn't exist
      return;
    }

    const transaction = db.transaction([SHADOW_METADATA_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(SHADOW_METADATA_STORE_NAME);

    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => {
      console.error('Error bulk deleting shadow metadata:', transaction.error);
      db.close();
      reject(transaction.error);
    };

    for (const imageId of imageIds) {
      store.delete(imageId);
    }
  });
}

export async function deleteShadowMetadata(imageId: string): Promise<void> {
  const sqlite = sqliteLibraryBridge();
  if (sqlite) {
    await sqlite({ action: 'delete', domain: 'shadows', ids: [imageId] });
    return;
  }
  const db = await openDatabase();
  if (!db) return;

  return new Promise((resolve, reject) => {
     // Check if store exists
    if (!db.objectStoreNames.contains(SHADOW_METADATA_STORE_NAME)) {
      resolve(); // Treat as success if store doesn't exist
      return;
    }

    const transaction = db.transaction([SHADOW_METADATA_STORE_NAME], 'readwrite');
    const store = transaction.objectStore(SHADOW_METADATA_STORE_NAME);
    store.delete(imageId);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error('Shadow metadata delete transaction was aborted.')); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('Shadow metadata delete transaction failed.')); };
  });
}

