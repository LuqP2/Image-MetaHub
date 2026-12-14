import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useMetadataMigrations } from '../hooks/useMetadataMigrations';
import { getMetadataMigrationTarget } from '../services/metadataMigrations';
import { useImageStore } from '../store/useImageStore';
import type { Directory, IndexedImage } from '../types';

const { reparse, patch } = vi.hoisted(() => ({ reparse: vi.fn(), patch: vi.fn() }));
vi.mock('../services/fileIndexer', () => ({ reparseIndexedImage: reparse }));
vi.mock('../services/cacheManager', async importActual => {
  const actual = await importActual<typeof import('../services/cacheManager')>();
  return { ...actual, default: { patchMigratedMetadata: patch } };
});

const directory: Directory = {
  id: 'fixture', path: 'D:/synthetic', name: 'Synthetic', visible: true, handle: {} as FileSystemDirectoryHandle,
};

const candidate: IndexedImage = {
  id: 'fixture::candidate.png', name: 'candidate.png', directoryId: directory.id,
  handle: {} as FileSystemFileHandle, lastModified: 100, contentModifiedMs: 100, fileSize: 32,
  metadata: { normalizedMetadata: { prompt: 'old text' } } as IndexedImage['metadata'],
  metadataString: '{}', models: [], loras: [], sampler: '', scheduler: '', prompt: 'old text',
  workflowNodes: ['TextGenerateV2'], enrichmentState: 'enriched', metadataParserRevision: 17,
};

const updated = {
  ...candidate,
  prompt: 'recovered text', metadataParserRevision: 18,
  metadata: { normalizedMetadata: { prompt: 'recovered text' } } as IndexedImage['metadata'],
};

const tick = async (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('selective metadata migration', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    reparse.mockReset().mockResolvedValue(updated);
    patch.mockReset().mockImplementation(async (_path, _name, _recursive, _result, canReplace) => canReplace(candidate, 17));
    Object.defineProperty(window, 'electronAPI', {
      configurable: true,
      value: {
        joinPaths: vi.fn(async () => ({ success: true, path: 'D:/synthetic/candidate.png' })),
        getFileStats: vi.fn(async () => ({ success: true, stats: { mtimeMs: 100, size: 32 } })),
      },
    });
    useImageStore.getState().resetState();
    useImageStore.setState({ directories: [directory], images: [candidate], filteredImages: [candidate] });
  });

  afterEach(() => {
    useImageStore.getState().resetState();
    Reflect.deleteProperty(window, 'electronAPI');
    vi.useRealTimers();
  });

  it('matches cached graph evidence and leaves ambiguous videos alone', () => {
    expect(getMetadataMigrationTarget(candidate)).toBe(18);
    expect(getMetadataMigrationTarget({ ...candidate, name: 'unknown.mp4', workflowNodes: [], prompt: '' })).toBe(0);
    expect(getMetadataMigrationTarget(candidate, [], 19)).toBe(0);
    expect(getMetadataMigrationTarget(updated, undefined, 19)).toBe(0);
    expect(getMetadataMigrationTarget({ ...candidate, metadataParserRevision: 14 }, [
      { revision: 16, select: () => 'candidate' },
      { revision: 18, select: () => 'candidate' },
    ], 19)).toBe(18);
  });

  it('keeps the old records searchable while waiting for a confirmed write', async () => {
    let release!: () => void;
    patch.mockImplementationOnce(async () => new Promise<boolean>(resolve => { release = () => resolve(true); }));
    const { unmount } = renderHook(() => useMetadataMigrations(true));
    await tick(1_500);
    expect(reparse).toHaveBeenCalledTimes(1);
    expect(useImageStore.getState().images[0].prompt).toBe('old text');
    await act(async () => { release(); });
    await tick(500);
    expect(useImageStore.getState().images[0].prompt).toBe('recovered text');
    unmount();
  });

  it('does no migration I/O for entries already at the latest applicable rule', async () => {
    useImageStore.setState({ images: [updated], filteredImages: [updated] });
    const { unmount } = renderHook(() => useMetadataMigrations(true));
    await tick(2_000);
    expect(reparse).not.toHaveBeenCalled();
    expect(patch).not.toHaveBeenCalled();
    expect(localStorage.getItem('image-metahub-metadata-migrations-v1')).toBeNull();
    unmount();
  });

  it('opens only the confirmed candidate in a 30,000-entry library', async () => {
    const otherImages = Array.from({ length: 29_999 }, (_, index) => ({
      ...candidate, id: `fixture::${index}.mp4`, name: `${index}.mp4`, workflowNodes: [], prompt: '',
      metadata: {}, fileType: 'video/mp4',
    } as IndexedImage));
    useImageStore.setState({ images: [candidate, ...otherImages], filteredImages: [candidate, ...otherImages] });
    const { unmount } = renderHook(() => useMetadataMigrations(true));
    await tick(5_000);
    expect(reparse).toHaveBeenCalledTimes(1);
    expect(reparse).toHaveBeenCalledWith(candidate, directory.path, { compactRawMetadata: true });
    expect(patch).toHaveBeenCalledTimes(1);
    expect(useImageStore.getState().images).toHaveLength(30_000);
    unmount();
  });

  it('preserves cancellation across mounting and resumes only on request', async () => {
    const first = renderHook(() => useMetadataMigrations(true));
    act(() => first.result.current.cancel());
    first.unmount();
    const second = renderHook(() => useMetadataMigrations(true));
    await tick(3_000);
    expect(second.result.current.progress?.cancelled).toBe(true);
    expect(reparse).not.toHaveBeenCalled();
    act(() => second.result.current.resume());
    await tick(3_000);
    expect(reparse).toHaveBeenCalledTimes(1);
    second.unmount();
  });

  it('observes the retry delay and caps attempts even after remounting', async () => {
    reparse.mockRejectedValue(new Error('Synthetic read failure'));
    const first = renderHook(() => useMetadataMigrations(true));
    await tick(2_000);
    expect(reparse).toHaveBeenCalledTimes(1);
    first.unmount();
    const second = renderHook(() => useMetadataMigrations(true));
    await tick(30_000);
    expect(reparse).toHaveBeenCalledTimes(1);
    await tick(31_000);
    expect(reparse).toHaveBeenCalledTimes(2);
    await tick(15 * 60_000 + 1_000);
    expect(reparse).toHaveBeenCalledTimes(3);
    await tick(24 * 60 * 60_000);
    expect(reparse).toHaveBeenCalledTimes(3);
    expect(second.result.current.progress?.failed).toBe(1);
    expect(useImageStore.getState().images[0].prompt).toBe('old text');
    second.unmount();
  });
});
