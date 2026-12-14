import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Directory, IndexedImage } from '../types';
import { useImageStore } from '../store/useImageStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { patchShadowMetadata } from '../services/userDataPersistenceAdapter';

const directory: Directory = {
  id: 'dir-1',
  name: 'Library',
  path: 'D:/library',
  handle: {} as FileSystemDirectoryHandle,
  visible: true,
};

const secondDirectory: Directory = {
  id: 'dir-2',
  name: 'Archive',
  path: 'D:/archive',
  handle: {} as FileSystemDirectoryHandle,
  visible: true,
};

const createImage = (overrides: Partial<IndexedImage>): IndexedImage => ({
  id: `dir-1::${overrides.name ?? 'image.png'}`,
  name: overrides.name ?? 'image.png',
  handle: {} as FileSystemFileHandle,
  metadata: {} as any,
  metadataString: '',
  lastModified: 1,
  models: [],
  loras: [],
  sampler: '',
  scheduler: '',
  directoryId: 'dir-1',
  ...overrides,
});

const imageA = createImage({
  name: 'a.png',
  isFavorite: true,
  rating: 5,
  tags: ['portrait', 'warm'],
  autoTags: ['cinematic'],
  models: ['modelA'],
  loras: ['loraA'],
  steps: 20,
  cfgScale: 7,
  sampler: 'euler_a',
  scheduler: 'euler',
});

const imageB = createImage({
  name: 'b.png',
  isFavorite: false,
  rating: 3,
  tags: ['portrait'],
  autoTags: ['studio'],
  models: ['modelB'],
  loras: ['loraB'],
  steps: 35,
  cfgScale: 5,
  sampler: 'dpmpp_2m',
  scheduler: 'ddim',
});

const imageC = createImage({
  name: 'c.png',
  isFavorite: true,
  rating: 1,
  tags: ['landscape'],
  autoTags: ['cinematic', 'nature'],
  models: ['modelA'],
  loras: ['loraC'],
  steps: 50,
  cfgScale: 9,
  sampler: 'dpmpp_2m',
  scheduler: 'ddim',
});

const imageD = createImage({
  name: 'd.png',
  isFavorite: false,
});

const imageE = createImage({
  name: 'e.png',
  metadata: { normalizedMetadata: { generator: 'ComfyUI', _analytics: { gpu_device: 'RTX 4090', generation_time_ms: 4200, steps_per_second: 9.5, vram_peak_mb: 6144 } } } as any,
});

const imageF = createImage({
  name: 'f.png',
  metadata: { normalizedMetadata: { generator: 'InvokeAI', _analytics: { gpu_device: 'RTX 3060', generation_time_ms: 900, steps_per_second: 3.2, vram_peak_mb: 3072 } } } as any,
});

const imageG = createImage({
  name: 'g.png',
  metadata: { normalizedMetadata: { generator: 'ComfyUI', _analytics: { gpu_device: 'RTX 4070' } } } as any,
});

const imageH = createImage({
  name: 'h.png',
  metadata: { normalizedMetadata: { generator: 'ComfyUI', _analytics: { generation_time_ms: 5000, steps_per_second: 20, vram_peak_mb: 4096 } } } as any,
});

const imageI = createImage({
  name: 'i.png',
  lastModified: new Date(2026, 3, 3, 22, 0, 0, 0).getTime(),
});

const mockWorkerInstances: MockSearchWorker[] = [];

class MockSearchWorker {
  onmessage: ((event: MessageEvent<any>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  readonly postMessage = vi.fn((message: any) => {
    if (message?.type === 'syncDataset') {
      this.dataset = message.payload.images;
      return;
    }

    if (message?.type === 'updateDataset') {
      const updates = new Map<string, typeof this.dataset[number]>(message.payload.images.map((image: typeof this.dataset[number]) => [image.id, image]));
      this.dataset = this.dataset.map(image => updates.get(image.id) ?? image);
      return;
    }

    if (message?.type === 'compute') {
      const filteredIds = this.computeFilteredIds(message.payload.criteria.searchQuery);
      queueMicrotask(() => {
        this.onmessage?.({
          data: {
            type: 'complete',
            payload: {
              criteriaKey: message.payload.criteriaKey,
              filteredIds,
              facets: {
                availableModels: [],
                availableLoras: [],
                availableSamplers: [],
                availableSchedulers: [],
                availableGenerators: [],
                availableGpuDevices: [],
                availableDimensions: [],
                modelFacetCounts: [],
                loraFacetCounts: [],
                samplerFacetCounts: [],
                schedulerFacetCounts: [],
              },
            },
          },
        } as MessageEvent);
      });
    }
  });
  readonly terminate = vi.fn();
  private dataset: Array<{ id: string; catalogText: string; searchText: string; notesText?: string }> = [];

  constructor() {
    mockWorkerInstances.push(this);
  }

  private computeFilteredIds(searchQuery: string): string[] {
    const terms = searchQuery.toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) {
      return this.dataset.map((image) => image.id);
    }

    return this.dataset
      .filter((image) => {
        const catalogMatch = terms.every((term) => image.catalogText.includes(term));
        if (catalogMatch) {
          return true;
        }
        return terms.every((term) => image.searchText.includes(term) || image.notesText?.includes(term));
      })
      .map((image) => image.id);
  }
}

const flushSearchWorker = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

const seedStore = () => {
  useSettingsStore.setState({
    enableSafeMode: false,
    blurSensitiveImages: true,
    sensitiveTags: ['nsfw', 'private', 'hidden'],
  });

  useImageStore.getState().resetState();
  useImageStore.setState({
    directories: [directory],
    images: [imageA, imageB, imageC, imageD, imageE, imageF, imageG, imageH, imageI],
    filteredImages: [imageA, imageB, imageC, imageD, imageE, imageF, imageG, imageH, imageI],
    sortOrder: 'asc',
  });
  useImageStore.getState().filterAndSortImages();
};

describe('useImageStore tri-state filters', () => {
  beforeEach(() => {
    vi.stubGlobal('Worker', MockSearchWorker as unknown as typeof Worker);
    mockWorkerInstances.length = 0;
    seedStore();
  });

  afterEach(() => {
    // Unconditional: tests that opt into fake timers must not leak them into
    // the rest of the file if an assertion throws before restoring.
    vi.useRealTimers();
    useImageStore.getState().resetState();
    vi.unstubAllGlobals();
    mockWorkerInstances.length = 0;
  });

  it('filters favorites with include and exclude modes', () => {
    useImageStore.getState().setFavoriteFilterMode('include');
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'c.png']);

    useImageStore.getState().setFavoriteFilterMode('exclude');
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['b.png', 'd.png', 'e.png', 'f.png', 'g.png', 'h.png', 'i.png']);
  });

  it('keeps root folder selection working when the directory id contains the id separator', () => {
    const separatorDirectory: Directory = {
      ...directory,
      id: '/tmp/a::b/c',
      path: '/tmp/a::b/c',
    };
    const rootImage = createImage({
      id: `${separatorDirectory.id}::root.png`,
      directoryId: separatorDirectory.id,
      name: 'root.png',
    });
    const nestedImage = createImage({
      id: `${separatorDirectory.id}::nested/child.png`,
      directoryId: separatorDirectory.id,
      name: 'child.png',
    });

    useImageStore.setState({
      directories: [separatorDirectory],
      images: [rootImage, nestedImage],
      filteredImages: [rootImage, nestedImage],
      selectedFolders: new Set([separatorDirectory.path]),
      includeSubfolders: false,
    });

    useImageStore.getState().filterAndSortImages();

    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['root.png']);
  });

  it('supports include and exclude for tags and auto-tags', () => {
    useImageStore.getState().setSelectedTags(['portrait']);
    useImageStore.getState().setExcludedTags(['warm']);
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['b.png']);

    useImageStore.getState().setSelectedTags([]);
    useImageStore.getState().setExcludedTags([]);
    useImageStore.getState().setSelectedAutoTags(['cinematic']);
    useImageStore.getState().setExcludedAutoTags(['nature']);
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png']);
  });

  it('supports matching all selected manual tags', () => {
    useImageStore.getState().setSelectedTags(['portrait', 'warm']);
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'b.png']);

    useImageStore.getState().setSelectedTagsMatchMode('all');
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png']);

    useImageStore.getState().setSelectedTagsMatchMode('any');
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'b.png']);
  });

  it('supports include and exclude for checkpoints, loras, samplers, and schedulers', () => {
    useImageStore.getState().setSelectedFilters({
      models: ['modelA'],
      excludedModels: ['modelB'],
      loras: ['loraA', 'loraC'],
      excludedLoras: ['loraC'],
      samplers: ['euler_a', 'dpmpp_2m'],
      excludedSamplers: ['dpmpp_2m'],
      schedulers: ['euler', 'ddim'],
      excludedSchedulers: ['ddim'],
    });

    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png']);
  });

  it('keeps checkpoint facets scoped to the library instead of the filtered grid', () => {
    useImageStore.getState().setSelectedFilters({
      models: ['modelA'],
    });

    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'c.png']);
    expect(useImageStore.getState().availableModels).toEqual(['modelA', 'modelB']);
    expect(useImageStore.getState().modelFacetCounts.get('modelA')).toBe(2);
    expect(useImageStore.getState().modelFacetCounts.get('modelB')).toBe(1);
  });

  it('excludes hidden safe-mode images from checkpoint facets', () => {
    const sensitiveImage = createImage({
      id: 'dir-1::sensitive.png',
      name: 'sensitive.png',
      tags: ['private'],
      models: ['sensitiveModel'],
      loras: ['sensitiveLora'],
      sampler: 'sensitiveSampler',
      scheduler: 'sensitiveScheduler',
    });

    useSettingsStore.setState({
      enableSafeMode: true,
      blurSensitiveImages: false,
      sensitiveTags: ['private'],
    });
    useImageStore.setState({
      images: [...useImageStore.getState().images, sensitiveImage],
    });
    useImageStore.getState().filterAndSortImages();

    expect(useImageStore.getState().filteredImages.map((image) => image.name)).not.toContain('sensitive.png');
    expect(useImageStore.getState().availableModels).not.toContain('sensitiveModel');
    expect(useImageStore.getState().availableLoras).not.toContain('sensitiveLora');
    expect(useImageStore.getState().availableSamplers).not.toContain('sensitiveSampler');
    expect(useImageStore.getState().availableSchedulers).not.toContain('sensitiveScheduler');
  });

  it('searches prompt, model, lora, scheduler, and workflow node terms through the compact worker corpus', async () => {
    const searchable = createImage({
      id: 'dir-1::searchable.png',
      name: 'searchable.png',
      prompt: 'Galactic cat portrait',
      models: ['NovaXL'],
      loras: ['detailer'],
      scheduler: 'karras',
      workflowNodes: ['KSampler', 'CLIPTextEncode'],
      metadataString: '{"workflow":{"huge":"blob"}}',
      enrichmentState: 'enriched',
    });
    const plain = createImage({
      id: 'dir-1::plain.png',
      name: 'plain.png',
      prompt: 'forest landscape',
      models: ['OtherModel'],
      loras: ['other-lora'],
      scheduler: 'normal',
      workflowNodes: ['LoadImage'],
      enrichmentState: 'enriched',
    });

    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [searchable, plain],
      filteredImages: [searchable, plain],
      sortOrder: 'asc',
    });

    useImageStore.getState().setSearchQuery('galactic');
    await flushSearchWorker();
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['searchable.png']);

    useImageStore.getState().setSearchQuery('novaxl');
    await flushSearchWorker();
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['searchable.png']);

    useImageStore.getState().setSearchQuery('detailer');
    await flushSearchWorker();
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['searchable.png']);

    useImageStore.getState().setSearchQuery('karras');
    await flushSearchWorker();
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['searchable.png']);

    useImageStore.getState().setSearchQuery('ksampler');
    await flushSearchWorker();
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['searchable.png']);
  });

  it('keeps an exact long prompt searchable when its trailing term is outside the metadata budget', async () => {
    const prompt = 'portrait '.repeat(1024) + 'unique-outside-index';
    const image = createImage({ name: 'long-prompt.png', prompt });
    useImageStore.getState().resetState();
    useImageStore.setState({ directories: [directory], images: [image], filteredImages: [image], sortOrder: 'asc' });
    useImageStore.getState().setSearchQuery(prompt);
    await flushSearchWorker();
    expect(useImageStore.getState().filteredImages).toEqual([]);
    useImageStore.getState().setSearchQuery('');
    await flushSearchWorker();
    useImageStore.getState().setActiveImageScope({ type: 'prompt', id: prompt, label: prompt });
    expect(useImageStore.getState().getScopedFilteredImages().map(entry => entry.id)).toEqual([image.id]);
    // Standalone blocks also match beyond the indexed prefix.
    useImageStore.getState().setActiveImageScope({ type: 'prompt', id: 'unique-outside-index', label: 'Block' });
    expect(useImageStore.getState().getScopedFilteredImages().map(entry => entry.id)).toEqual([image.id]);
    useImageStore.getState().setActiveImageScope(null);
    expect(useImageStore.getState().getScopedFilteredImages().map(entry => entry.id)).toEqual([image.id]);
  });
  it('rebuilds memoized search text when an image is replaced by a new object', async () => {
    // buildCatalogSearchText/buildCompactSearchText are memoized in WeakMaps keyed
    // by the IndexedImage object itself. That is only sound because every store
    // path replaces images instead of mutating them in place. If a future change
    // ever mutates an image, the memoized text goes stale and search silently
    // returns wrong results with no other symptom — this test is the guard.
    const original = createImage({
      id: 'dir-1::memoized.png',
      name: 'memoized.png',
      prompt: 'alpha-marker prompt',
      enrichmentState: 'enriched',
    });

    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [original],
      filteredImages: [original],
      sortOrder: 'asc',
    });

    useImageStore.getState().setSearchQuery('alpha-marker');
    await flushSearchWorker();
    expect(useImageStore.getState().filteredImages.map((image) => image.id)).toEqual(['dir-1::memoized.png']);

    // Same id, new object, different prompt — the enrichment/merge shape.
    useImageStore.getState().mergeImages([{ ...original, prompt: 'beta-marker prompt' }]);
    expect(mockWorkerInstances[0].postMessage.mock.calls.map(([message]) => message.type))
      .toContain('updateDataset');

    useImageStore.getState().setSearchQuery('beta-marker');
    await flushSearchWorker();
    expect(useImageStore.getState().filteredImages.map((image) => image.id)).toEqual(['dir-1::memoized.png']);

    useImageStore.getState().setSearchQuery('alpha-marker');
    await flushSearchWorker();
    expect(useImageStore.getState().filteredImages).toEqual([]);
  });

  it('does not match search terms that exist only inside raw metadata JSON blobs', async () => {
    const rawOnly = createImage({
      id: 'dir-1::raw-only.png',
      name: 'raw-only.png',
      metadataString: '{"workflow":{"secret_token":"raw-json-only-marker"}}',
      enrichmentState: 'enriched',
    });

    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [rawOnly],
      filteredImages: [rawOnly],
      sortOrder: 'asc',
    });

    useImageStore.getState().setSearchQuery('raw-json-only-marker');
    await flushSearchWorker();

    expect(useImageStore.getState().filteredImages).toEqual([]);
  });

  it('updates note matches after local edits and reloads saved notes with cached images', async () => {
    const embedded = createImage({
      name: 'note-search-embedded.png',
      metadata: { normalizedMetadata: { notes: 'Original paper texture' } } as IndexedImage['metadata'],
    });
    const local = createImage({ name: 'note-search-local.png' });
    const images = [embedded, local];
    await patchShadowMetadata(local.id, { set: { notes: 'A local contact sheet' } });
    useImageStore.setState({ directories: [directory], images });
    const { hydrateSearchNotesForImages, setSearchQuery } = useImageStore.getState();
    const matches = () => useImageStore.getState().filteredImages.map(image => image.id);

    await hydrateSearchNotesForImages(images);
    setSearchQuery('CONTACT sheet');
    await flushSearchWorker();
    expect(matches()).toEqual([local.id]);

    setSearchQuery('paper texture');
    await flushSearchWorker();
    expect(matches()).toEqual([embedded.id]);
    await patchShadowMetadata(embedded.id, { set: { notes: 'Edited linen grain' } });
    expect(matches()).toEqual([]);
    setSearchQuery('linen grain');
    await flushSearchWorker();
    expect(matches()).toEqual([embedded.id]);

    await patchShadowMetadata(embedded.id, { set: { notes: '' } });
    expect(matches()).toEqual([]);
    setSearchQuery('paper texture');
    await flushSearchWorker();
    expect(matches()).toEqual([]);
    await patchShadowMetadata(embedded.id, { remove: ['notes'] });
    expect(matches()).toEqual([embedded.id]);
  });

  it('matches LoRA filters when metadata only provides model_name', () => {
    const objectLoraImage = createImage({
      name: 'object-lora.png',
      id: 'dir-1::object-lora.png',
      loras: [{ model_name: 'detailer' } as any],
    });
    const plainImage = createImage({
      name: 'plain.png',
      id: 'dir-1::plain.png',
      loras: [],
    });

    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [objectLoraImage, plainImage],
      filteredImages: [objectLoraImage, plainImage],
      sortOrder: 'asc',
    });
    useImageStore.getState().filterAndSortImages();

    useImageStore.getState().setSelectedFilters({
      loras: ['detailer'],
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['object-lora.png']);

    useImageStore.getState().setSelectedFilters({
      loras: [],
      excludedLoras: ['detailer'],
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['plain.png']);
  });

  it('treats sampler as an independent filter from scheduler', () => {
    useImageStore.getState().setSelectedFilters({
      samplers: ['dpmpp_2m'],
      schedulers: ['ddim'],
    });

    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['b.png', 'c.png']);

    useImageStore.getState().setSelectedFilters({
      samplers: ['euler_a'],
      schedulers: ['ddim'],
    });

    expect(useImageStore.getState().filteredImages).toEqual([]);
  });

  it('keeps images without sampler when only excluded samplers are active', () => {
    useImageStore.getState().setSelectedFilters({
      excludedSamplers: ['dpmpp_2m'],
    });

    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'd.png', 'e.png', 'f.png', 'g.png', 'h.png', 'i.png']);
  });

  it('sanitizes malformed facet values during silent append', () => {
    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [],
      filteredImages: [],
      sortOrder: 'asc',
    });

    const malformed = createImage({
      name: 'broken-cache.png',
      models: ['modelA', { name: 'modelB' } as any] as any,
      loras: [{ model_name: 'detailer' } as any, 'style-pack'] as any,
      sampler: { name: 'euler_a' } as any,
      scheduler: { name: 'karras' } as any,
      dimensions: { name: '1024x1024' } as any,
    });

    // Install fake timers BEFORE the call so the deferred reconciliation
    // timer is tracked and can be advanced.
    vi.useFakeTimers();
    expect(() => useImageStore.getState().appendImagesSilently([malformed])).not.toThrow();

    const stored = useImageStore.getState().images[0];
    expect(stored.models).toEqual(['modelA', 'modelB']);
    expect(stored.loras).toEqual([{ model_name: 'detailer', name: 'detailer' }, 'style-pack']);
    expect(stored.sampler).toBe('euler_a');
    expect(stored.scheduler).toBe('karras');
    expect(stored.dimensions).toBe('1024x1024');
    // Facet counts are deferred (~400ms) in the incremental path.
    vi.advanceTimersByTime(500);
    expect(useImageStore.getState().availableSamplers).toEqual(['euler_a']);
    expect(useImageStore.getState().availableSchedulers).toEqual(['karras']);
    expect(useImageStore.getState().availableDimensions).toEqual(['1024x1024']);
  });

  it('drains pending image batches before applying merge updates', () => {
    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [],
      filteredImages: [],
      sortOrder: 'asc',
    });

    const queuedImages = Array.from({ length: 1405 }, (_, index) =>
      createImage({
        name: `queued-${index}.png`,
        id: `dir-1::queued-${index}.png`,
        lastModified: index + 1,
      })
    );
    const targetImage = queuedImages[queuedImages.length - 1];

    useImageStore.getState().addImages(queuedImages);
    useImageStore.getState().mergeImages([
      {
        ...targetImage,
        rating: 4,
      },
    ]);

    const storedTarget = useImageStore.getState().images.find((image) => image.id === targetImage.id);
    expect(useImageStore.getState().images).toHaveLength(queuedImages.length);
    expect(storedTarget?.rating).toBe(4);
  });

  it('flushes queued catalog metadata when a short refresh finishes', () => {
    const catalogImage = createImage({
      id: 'dir-1::refreshing.png',
      name: 'refreshing.png',
      prompt: 'catalog metadata',
    });

    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [],
      filteredImages: [],
      sortOrder: 'asc',
    });

    useImageStore.getState().setDirectoryRefreshing(directory.id, true);
    useImageStore.getState().addImages([catalogImage]);
    useImageStore.getState().mergeImages([{ ...catalogImage, prompt: 'enriched metadata' }]);

    expect(useImageStore.getState().images).toEqual([]);

    useImageStore.getState().setDirectoryRefreshing(directory.id, false);

    expect(useImageStore.getState().images).toHaveLength(1);
    expect(useImageStore.getState().images[0].prompt).toBe('enriched metadata');
  });

  it('publishes a batch of metadata while its directory is still refreshing', () => {
    vi.useFakeTimers();
    const catalogImage = createImage({ enrichmentState: 'catalog', prompt: '' });
    useImageStore.getState().resetState();
    useImageStore.setState({ directories: [directory] });

    useImageStore.getState().setDirectoryRefreshing(directory.id, true);
    useImageStore.getState().addImages([catalogImage]);
    useImageStore.getState().mergeImages([
      { ...catalogImage, enrichmentState: 'enriched', prompt: 'recovered prompt' },
    ]);

    vi.advanceTimersByTime(3000);

    const state = useImageStore.getState();
    expect(state.refreshingDirectories.has(directory.id)).toBe(true);
    expect(state.images).toEqual([
      expect.objectContaining({ id: catalogImage.id, enrichmentState: 'enriched', prompt: 'recovered prompt' }),
    ]);
  });

  it('only defers merge updates that belong to the refreshing directory', () => {
    const refreshingImage = createImage({
      id: 'dir-1::refreshing.png',
      name: 'refreshing.png',
      prompt: 'old refreshing metadata',
    });
    const editedImage = createImage({
      id: 'dir-2::edited.png',
      name: 'edited.png',
      directoryId: 'dir-2',
      prompt: 'old edited metadata',
    });

    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory, secondDirectory],
      images: [refreshingImage, editedImage],
      filteredImages: [refreshingImage, editedImage],
      sortOrder: 'asc',
    });

    useImageStore.getState().setDirectoryRefreshing(directory.id, true);
    useImageStore.getState().mergeImages([
      { ...refreshingImage, prompt: 'new refreshing metadata' },
      { ...editedImage, prompt: 'new edited metadata' },
    ]);

    expect(useImageStore.getState().images.find((image) => image.id === refreshingImage.id)?.prompt)
      .toBe('old refreshing metadata');
    expect(useImageStore.getState().images.find((image) => image.id === editedImage.id)?.prompt)
      .toBe('new edited metadata');

    useImageStore.getState().setDirectoryRefreshing(directory.id, false);

    expect(useImageStore.getState().images.find((image) => image.id === refreshingImage.id)?.prompt)
      .toBe('new refreshing metadata');
  });

  it('ignores queued images and merges from removed directories', () => {
    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory, secondDirectory],
      images: [
        imageA,
        {
          ...createImage({
            id: 'dir-2::existing.png',
            name: 'existing.png',
            directoryId: 'dir-2',
            models: ['modelZ'],
            loras: ['loraZ'],
          }),
        },
      ],
      filteredImages: [],
      sortOrder: 'asc',
    });
    useImageStore.getState().filterAndSortImages();

    const queuedRemovedDirectoryImage = createImage({
      id: 'dir-2::queued.png',
      name: 'queued.png',
      directoryId: 'dir-2',
      models: ['modelQueued'],
      loras: ['loraQueued'],
    });

    useImageStore.getState().setIndexingState('indexing');
    useImageStore.getState().addImages([queuedRemovedDirectoryImage]);
    useImageStore.getState().mergeImages([
      {
        ...queuedRemovedDirectoryImage,
        rating: 4,
      },
    ]);

    useImageStore.getState().removeDirectory('dir-2');
    useImageStore.getState().flushPendingImages();
    useImageStore.getState().setIndexingState('idle');

    expect(useImageStore.getState().images.map((image) => image.id)).toEqual([imageA.id]);
    expect(useImageStore.getState().availableModels).toEqual(['modelA']);
    expect(useImageStore.getState().availableLoras).toEqual(['loraA']);
  });

  it('supports open-ended advanced ranges for steps and cfg', () => {
    useImageStore.getState().setAdvancedFilters({
      steps: { min: 30, max: null },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['b.png', 'c.png']);

    useImageStore.getState().setAdvancedFilters({
      steps: { min: null, max: 35 },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'b.png']);

    useImageStore.getState().setAdvancedFilters({
      cfg: { min: 6, max: null },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'c.png']);

    useImageStore.getState().setAdvancedFilters({
      cfg: { min: null, max: 7 },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'b.png']);
  });

  it('treats missing generation type as txt2img for images only', () => {
    const txt2imgImage = createImage({
      name: 'txt2img.png',
      id: 'dir-1::txt2img.png',
      metadata: {
        normalizedMetadata: {},
      } as any,
    });
    const img2imgImage = createImage({
      name: 'img2img.png',
      id: 'dir-1::img2img.png',
      metadata: {
        normalizedMetadata: {
          generationType: 'img2img',
        },
      } as any,
    });
    const videoImage = createImage({
      name: 'clip.mp4',
      id: 'dir-1::clip.mp4',
      fileType: 'video/mp4',
      metadata: {
        normalizedMetadata: {
          media_type: 'video',
        },
      } as any,
    });
    const audioImage = createImage({
      name: 'song.mp3',
      id: 'dir-1::song.mp3',
      fileType: 'audio/mpeg',
      metadata: {
        normalizedMetadata: {
          media_type: 'audio',
        },
      } as any,
    });

    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [txt2imgImage, img2imgImage, videoImage, audioImage],
      filteredImages: [txt2imgImage, img2imgImage, videoImage, audioImage],
      sortOrder: 'asc',
    });

    useImageStore.getState().setAdvancedFilters({
      generationModes: ['txt2img'],
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['txt2img.png']);

    useImageStore.getState().setAdvancedFilters({
      generationModes: ['img2img'],
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['img2img.png']);

    useImageStore.getState().setAdvancedFilters({
      generationModes: [],
      mediaTypes: ['audio'],
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['song.mp3']);
  });

  it('filters by multiple selected ratings with OR logic', () => {
    useImageStore.getState().setSelectedRatings([1, 3]);
    expect(useImageStore.getState().selectedRatings).toEqual([1, 3]);
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['b.png', 'c.png']);

    useImageStore.getState().setSelectedRatings([3, 3, 1]);
    expect(useImageStore.getState().selectedRatings).toEqual([1, 3]);
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['b.png', 'c.png']);

    useImageStore.getState().setSelectedRatings([]);
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'b.png', 'c.png', 'd.png', 'e.png', 'f.png', 'g.png', 'h.png', 'i.png']);
  });

  it('sets and bulk updates ratings without affecting favorites or tags', async () => {
    await useImageStore.getState().setImageRating(imageD.id, 4);

    const updatedD = useImageStore.getState().images.find((image) => image.id === imageD.id);
    expect(updatedD?.rating).toBe(4);
    expect(useImageStore.getState().annotations.get(imageD.id)?.rating).toBe(4);
    expect(updatedD?.isFavorite).toBeFalsy();

    await useImageStore.getState().bulkSetImageRating([imageB.id, imageD.id], 2);

    const updatedImages = useImageStore.getState().images.filter((image) => [imageB.id, imageD.id].includes(image.id));
    expect(updatedImages.map((image) => image.rating)).toEqual([2, 2]);
    expect(useImageStore.getState().images.find((image) => image.id === imageB.id)?.tags).toEqual(['portrait']);
  });

  it('filters by generator, gpu, and analytics numeric ranges', () => {
    useImageStore.getState().setSelectedFilters({
      generators: ['ComfyUI'],
      gpuDevices: ['RTX 4090'],
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['e.png']);

    useImageStore.getState().setSelectedFilters({
      generators: [],
      gpuDevices: [],
    });
    useImageStore.getState().setAdvancedFilters({
      generationTimeMs: { min: 1000, max: null },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['e.png', 'h.png']);

    useImageStore.getState().setAdvancedFilters({
      stepsPerSecond: { min: 3, max: 4 },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['f.png']);

    useImageStore.getState().setAdvancedFilters({
      vramPeakMb: { min: 5000, max: null },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['e.png']);
  });

  it('filters by telemetry presence and absence consistently', () => {
    useImageStore.getState().setAdvancedFilters({
      telemetryState: 'present',
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['e.png', 'f.png', 'g.png', 'h.png']);

    useImageStore.getState().setAdvancedFilters({
      telemetryState: 'missing',
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['a.png', 'b.png', 'c.png', 'd.png', 'i.png']);
  });

  it('honors exclusive upper bounds for analytics bucket filters', () => {
    useImageStore.getState().setAdvancedFilters({
      generationTimeMs: { min: 1000, max: 5000, maxExclusive: true },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['e.png']);

    useImageStore.getState().setAdvancedFilters({
      stepsPerSecond: { min: 10, max: 20, maxExclusive: true },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual([]);

    useImageStore.getState().setAdvancedFilters({
      vramPeakMb: { min: 3072, max: 4096, maxExclusive: true },
    });
    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toEqual(['f.png']);
  });

  it('treats plain date filters as local calendar days', () => {
    useImageStore.getState().setAdvancedFilters({
      date: { from: '2026-04-03', to: '2026-04-03' },
    });

    expect(useImageStore.getState().filteredImages.map((image) => image.name)).toContain('i.png');
  });

  it('applies automation rules to annotations and collection membership', async () => {
    const catImage = createImage({
      id: 'dir-1::cat.png',
      name: 'cat.png',
      prompt: 'cat portrait',
      tags: [],
    });

    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [catImage],
      filteredImages: [catImage],
      annotations: new Map(),
      isAnnotationsLoaded: true,
      automationRules: [
        {
          id: 'rule-1',
          name: 'Cats',
          enabled: true,
          criteria: {
            matchMode: 'all',
            textConditions: [{ id: 'c1', field: 'prompt', operator: 'contains', value: 'cat' }],
            filters: {},
          },
          actions: { addTags: ['animal'], addToCollectionIds: ['collection-1'] },
          runOnNewImages: true,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      collections: [
        {
          id: 'collection-1',
          kind: 'manual',
          name: 'Animals',
          sortIndex: 0,
          imageIds: [],
          snapshotImageIds: [],
          excludedImageIds: [],
          imageCount: 0,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    });

    const result = await useImageStore.getState().applyAutomationRuleNow('rule-1');

    expect(result).toMatchObject({ matchCount: 1, changeCount: 2 });
    expect(useImageStore.getState().images[0]?.tags).toEqual(['animal']);
    expect(useImageStore.getState().annotations.get(catImage.id)?.tags).toEqual(['animal']);
    expect(useImageStore.getState().collections[0]?.imageIds).toEqual([catImage.id]);
    expect(useImageStore.getState().collections[0]?.imageCount).toBe(1);
  });

  it('loads automation rules before auto-applying them to new images', async () => {
    const catImage = createImage({
      id: 'dir-1::startup-cat.png',
      name: 'startup-cat.png',
      prompt: 'cat portrait',
      tags: [],
    });

    useImageStore.getState().resetState();
    useImageStore.setState({
      directories: [directory],
      images: [catImage],
      filteredImages: [catImage],
      annotations: new Map(),
      isAnnotationsLoaded: true,
      isAutomationRulesLoaded: true,
    });

    await useImageStore.getState().createAutomationRule({
      id: 'startup-rule',
      name: 'Startup Cats',
      enabled: true,
      criteria: {
        matchMode: 'all',
        textConditions: [{ id: 'c1', field: 'prompt', operator: 'contains', value: 'cat' }],
        filters: {},
      },
      actions: { addTags: ['startup-animal'], addToCollectionIds: [] },
      runOnNewImages: true,
      createdAt: 1,
      updatedAt: 1,
    });

    useImageStore.setState({
      automationRules: [],
      isAutomationRulesLoaded: false,
    });

    const result = await useImageStore.getState().applyEnabledAutomationRulesToImages([catImage]);

    expect(result.some((preview) => preview.matchCount === 1 && preview.changeCount === 1)).toBe(true);
    expect(useImageStore.getState().images[0]?.tags).toContain('startup-animal');
    expect(useImageStore.getState().isAutomationRulesLoaded).toBe(true);
  });
});
