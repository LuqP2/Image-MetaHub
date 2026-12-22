// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { cacheChunkName, createCacheManifest, inspectCacheChunks } from '../electron/metadataCacheGeneration.mjs';
import { createAtomicCacheChunkWriter } from '../electron/atomicCacheChunk.mjs';

const id = 'synthetic-recursive';
const stage = id + '_stage-first';
let directory: string;
const writeJson = createAtomicCacheChunkWriter();
const manifest = { id, chunkCount: 2 };

beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'imh-meta-generation-'));
  await writeJson(path.join(directory, id + '_0.json'), [{ id: 'fixture-0' }]);
  await writeJson(path.join(directory, id + '_1.json'), [{ id: 'fixture-1' }]);
});

afterEach(async () => {
  await fs.rm(directory, { recursive: true, force: true });
});

describe('metadata cache generation', () => {
  it('rejects an interrupted replacement and preserves the committed chunks', async () => {
    await writeJson(path.join(directory, stage + '_0.json'), [{ id: 'new-fixture-0' }]);
    await expect(createCacheManifest({
      cacheDir: directory, cacheId: id, record: manifest,
      previous: manifest, sourceCacheId: stage, mergeChunks: false, tombstoneIds: [],
    })).rejects.toThrow('missing');
    expect((await inspectCacheChunks(directory, id, manifest)).missing).toEqual([]);
    expect(await fs.readFile(path.join(directory, cacheChunkName(id, 0, manifest)), 'utf8'))
      .toContain('fixture-0');
  });

  it('reuses untouched chunks and includes removals in the published manifest', async () => {
    await writeJson(path.join(directory, stage + '_1.json'), [{ id: 'edited-fixture-1' }]);
    const next = await createCacheManifest({
      cacheDir: directory, cacheId: id, record: manifest,
      previous: manifest, sourceCacheId: stage, mergeChunks: true, tombstoneIds: ['fixture-0'],
    });
    expect(next.chunkFiles).toEqual([id + '_0.json', stage + '_1.json']);
    expect(next.tombstoneIds).toEqual(['fixture-0']);
    expect(next.tombstoneCount).toBe(1);
    expect(await fs.readFile(path.join(directory, cacheChunkName(id, 1, manifest)), 'utf8'))
      .toBe('[{"id":"fixture-1"}]');
  });
});
