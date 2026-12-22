import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IndexedImage } from '../types';

afterEach(() => {
  Reflect.deleteProperty(window, 'electronAPI');
  vi.resetModules();
});

describe('startup reconciles the already hydrated catalog', () => {
  it('does not reread or re-extract 50,000 unchanged synthetic entries', async () => {
    const directory = 'synthetic-library';
    const version = 'synthetic-manifest';
    const getCacheChunk = vi.fn();
    Object.defineProperty(window, 'electronAPI', {
      configurable: true,
      value: {
        getCacheChunk,
        getCacheSummary: vi.fn().mockResolvedValue({
          success: true,
          data: { id: directory + '-recursive', imageCount: 50_000, chunkCount: 50, cacheSchemaVersion: 1, manifestVersion: version },
        }),
      },
    });
    const files = Array.from({ length: 50_000 }, (_, index) => ({
      name: `${index < 29_000 ? 'synthetic-a' : 'synthetic-b'}/fixture-${index}.png`,
      lastModified: 10,
    }));
    const images = files.map(file => ({
      ...file,
      id: 'synthetic::' + file.name,
      enrichmentState: 'enriched',
    })) as IndexedImage[];
    const { cacheManager } = await import('../services/cacheManager');
    const diff = await cacheManager.validateCacheAndGetDiff(directory, directory, files, true, undefined, {
      hydrated: { version, images },
      includeCachedImages: false,
    });
    expect(diff.needsFullRefresh).toBe(false);
    expect(diff.newAndModifiedFiles).toEqual([]);
    expect(diff.deletedFileIds).toEqual([]);
    expect(getCacheChunk).not.toHaveBeenCalled();
  });

  it('keeps intact entries and schedules only the files whose cached data could not be read', async () => {
    const directory = 'synthetic-library';
    const files = ['intact.png', 'missing.png'].map(name => ({ name, lastModified: 10 }));
    Object.defineProperty(window, 'electronAPI', {
      configurable: true,
      value: {
        getCacheSummary: vi.fn().mockResolvedValue({
          success: true,
          data: { id: directory + '-recursive', imageCount: 2, chunkCount: 2, missingChunks: [1], cacheSchemaVersion: 1 },
        }),
        getCacheChunk: vi.fn(({ chunkIndex }) => Promise.resolve(chunkIndex === 0
          ? { success: true, data: [{ ...files[0], id: 'intact', enrichmentState: 'enriched' }] }
          : { success: false, error: 'Synthetic missing chunk' })),
      },
    });
    const { cacheManager } = await import('../services/cacheManager');
    const diff = await cacheManager.validateCacheAndGetDiff(directory, directory, files, true);
    expect(diff.needsCacheRepair).toBe(true);
    expect(diff.newAndModifiedFiles.map(file => file.name)).toEqual(['missing.png']);
    expect(diff.cachedImages.map(file => file.id)).toEqual(['intact']);
    expect(diff.deletedFileIds).toEqual([]);
  });
});
