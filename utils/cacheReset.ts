export const LIBRARY_CACHE_REBUILD_KEY = 'image-metahub-rebuild-library-cache';

export async function clearLibraryCaches(): Promise<void> {
  console.log('🧹 Clearing library caches...');

  if (window.electronAPI?.clearLibraryCache) {
    const result = await window.electronAPI.clearLibraryCache();
    if (!result?.success) {
      throw new Error(result?.error || 'Failed to clear library cache.');
    }
  } else {
    const results = await Promise.all([
      window.electronAPI?.clearMetadataCache?.(),
      window.electronAPI?.clearThumbnailCache?.(),
    ]);
    const failure = results.find(result => result && !result.success);
    if (failure) throw new Error(failure.error || 'Failed to clear library cache.');
  }
}

// Legacy console entry points use the same cache-only operation.
export async function resetAllCaches(): Promise<void> {
  await clearLibraryCaches();
}

export const completeFreshStart = resetAllCaches;
