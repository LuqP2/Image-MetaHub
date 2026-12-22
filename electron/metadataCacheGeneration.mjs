import fs from 'node:fs/promises';
import path from 'node:path';

export function cacheChunkName(cacheId, index, manifest) {
  if (!Number.isSafeInteger(index) || index < 0) throw new Error('Invalid metadata chunk index');
  const name = manifest?.chunkFiles?.[index] ?? `${cacheId}_${index}.json`;
  if (typeof name !== 'string' || !name.startsWith(`${cacheId}_`) || !/^[\w-]+\.json$/.test(name)) {
    throw new Error('Invalid metadata chunk reference');
  }
  return name;
}

export async function inspectCacheChunks(cacheDir, cacheId, record) {
  const count = record.chunkCount ?? 0;
  const missing = [];
  let lastChunkBytes;
  for (let index = 0; index < count; index += 1) {
    const stats = await fs.stat(path.join(cacheDir, cacheChunkName(cacheId, index, record))).catch(error => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    if (!stats?.isFile() || !stats.size || stats.size > 64 * 1024 * 1024) missing.push(index);
    else if (index === count - 1) lastChunkBytes = stats.size;
  }
  return { missing, lastChunkBytes };
}

export async function createCacheManifest({
  cacheDir, cacheId, record, previous, sourceCacheId, mergeChunks, tombstoneIds,
}) {
  const count = record.chunkCount ?? 0;
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid metadata chunk count');
  if (sourceCacheId && !sourceCacheId.startsWith(`${cacheId}_stage-`)) {
    throw new Error('Invalid metadata cache staging identifier');
  }
  const chunkFiles = [];
  for (let index = 0; index < count; index += 1) {
    const staged = sourceCacheId && cacheChunkName(sourceCacheId, index);
    let name = staged || cacheChunkName(cacheId, index, previous);
    if (staged && mergeChunks) {
      try {
        await fs.access(path.join(cacheDir, staged));
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        if (index >= (previous?.chunkCount ?? 0)) throw error;
        name = cacheChunkName(cacheId, index, previous);
      }
    }
    chunkFiles.push(name);
  }
  const manifest = { ...record, chunkFiles, tombstoneIds, tombstoneCount: tombstoneIds.length };
  const { missing } = await inspectCacheChunks(cacheDir, cacheId, manifest);
  if (missing.length) throw new Error(`Metadata cache is missing or has oversized chunks: ${missing.join(', ')}`);
  return manifest;
}
