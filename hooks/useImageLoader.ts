import { useLibraryActivityStore } from '../store/useLibraryActivityStore';
import { formatMessage } from '../i18n/messages.mjs';
import type { Translate } from '../i18n/useTranslation';
import { useCallback, useEffect, useRef } from 'react';
import { useImageStore } from '../store/useImageStore';
import { processFiles } from '../services/fileIndexer';
import { resumeRecoveredEnrichment } from '../services/resumeRecoveredEnrichment';
import { cacheManager, IncrementalCacheWriter } from '../services/cacheManager';
import { thumbnailManager } from '../services/thumbnailManager';
import { IndexedImage, Directory, type WatchedFile } from '../types';
import { useSettingsStore } from '../store/useSettingsStore';
import { createCacheDebugSnapshot, isCacheDebugEnabled, traceCacheDebug } from '../utils/cacheDebugTrace';
import { areFilesystemPathsEqual } from '../utils/filesystemPath';
import { waitForDirectoryActivityToSettle } from '../utils/directoryActivity';
import { enqueueWatchedFileJob, shouldIndexWatchedFile } from '../utils/watchedFileIndexing';
import { inferMimeTypeFromName, isImageFileName } from '../utils/mediaTypes.js';
import { normalizeBirthtimeMs } from '../utils/fileTimestamps.js';
import { buildProvenanceIdentityLookupKey } from '../utils/provenancePath.mjs';

// Configure logging level
const DEBUG = false;
const log = (...args: any[]) => DEBUG && console.log(...args);
const warn = (...args: any[]) => DEBUG && console.warn(...args);
const error = (...args: any[]) => console.error(...args); // Keep error logging for critical issues

const logIndexingPerf = (
    event: string,
    details: Record<string, unknown> = {}
) => {
    console.log('[indexing:perf]', { event, ...details });
};

const toFixedMs = (durationMs: number) => Number(durationMs.toFixed(2));
const isSlowRendererOp = (durationMs: number, thresholdMs = 100) => durationMs >= thresholdMs;

// Throttle function for progress updates to avoid excessive re-renders
function throttle<T extends (...args: any[]) => any>(func: T, delay: number): T {
  let timeoutId: NodeJS.Timeout | null = null;
  let lastExecTime = 0;

  return ((...args: any[]) => {
    const currentTime = Date.now();

    if (currentTime - lastExecTime > delay) {
      func(...args);
      lastExecTime = currentTime;
    } else {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        func(...args);
        lastExecTime = Date.now();
      }, delay - (currentTime - lastExecTime));
    }
  }) as T;
}

// Dynamic Electron detection - check at runtime, not module load time
const getIsElectron = () => {
  const isElectron = typeof window !== 'undefined' && (window as any).electronAPI;
  return isElectron;
};

// Global cache for file data to avoid Zustand serialization issues
const fileDataCache = new Map<string, Uint8Array>();

type DirectoryFileRecord = {
    name: string;
    lastModified: number;
    size: number;
    type: string;
    birthtimeMs?: number;
    contentModifiedMs?: number;
};

type ProvenanceIdentity = Pick<IndexedImage, 'assetId' | 'revisionId' | 'provenanceLocationId' | 'provenanceRootId'>;

const electronHandleGetFile = async function (this: { name: string; _filePath?: string }) {
    const electronAPI = window.electronAPI;
    if (!getIsElectron() || !electronAPI || !this._filePath) {
        throw new Error(`Failed to read file: ${this.name}`);
    }

    const fileResult = await electronAPI.readFile(this._filePath);
    if (fileResult.success && fileResult.data) {
        const freshData = new Uint8Array(fileResult.data);
        const type = inferMimeTypeFromName(this.name, 'application/octet-stream');
        return new File([freshData as any], this.name, { type });
    }

    if (fileResult.errorType && fileResult.errorType !== 'FILE_NOT_FOUND') {
        console.error(`Failed to read file: ${this.name}`, {
            error: fileResult.error,
            errorType: fileResult.errorType,
            errorCode: fileResult.errorCode,
            path: this._filePath,
        });
    }
    throw new Error(`Failed to read file: ${this.name}`);
};

const createElectronFileHandle = (name: string, filePath: string) => ({
    name,
    kind: 'file' as const,
    _filePath: filePath,
    getFile: electronHandleGetFile,
});

// Function to clear file data cache
function clearFileDataCache() {
  fileDataCache.clear();
}

// Helper for getting files recursively in the browser
async function getFilesRecursivelyWeb(directoryHandle: FileSystemDirectoryHandle, path: string = ''): Promise<DirectoryFileRecord[]> {
    const files = [];
    for await (const entry of (directoryHandle as any).values()) {
        const entryPath = path ? `${path}/${entry.name}` : entry.name;
        if (entry.kind === 'file') {
            if (isImageFileName(entry.name)) {
                const file = await entry.getFile();
                files.push({ name: entryPath, lastModified: file.lastModified, size: file.size, type: file.type || inferMimeTypeFromName(entry.name), birthtimeMs: file.lastModified, contentModifiedMs: file.lastModified });
            }
        } else if (entry.kind === 'directory') {
            try {
                const subFiles = await getFilesRecursivelyWeb(entry, entryPath);
                files.push(...subFiles);
            } catch (e) {
                warn(`Could not read directory: ${entryPath}`);
            }
        }
    }
    return files;
}

async function getDirectoryFiles(
    directoryHandle: FileSystemDirectoryHandle,
    directoryPath: string,
    recursive: boolean,
    provenanceRootPath: string = directoryPath,
): Promise<DirectoryFileRecord[]> {
    if (getIsElectron()) {
        const result = await window.electronAPI.listDirectoryFiles({ dirPath: directoryPath, recursive, provenanceRootPath });
        if (result.success && result.files && result.scanComplete !== false) {
            return result.files;
        }
        throw new Error(result.error || "Couldn't list the directory.");
    } else {
        if (recursive) {
            return await getFilesRecursivelyWeb(directoryHandle);
        } else {
            const files = [];
            for await (const entry of (directoryHandle as any).values()) {
                if (entry.kind === 'file' && isImageFileName(entry.name)) {
                    const file = await entry.getFile();
                    files.push({ name: file.name, lastModified: file.lastModified, size: file.size, type: file.type || inferMimeTypeFromName(file.name), birthtimeMs: file.lastModified, contentModifiedMs: file.lastModified });
                }
            }
            return files;
        }
    }
}

// Helper to get a file handle from a relative path in the browser
async function getHandleFromPath(rootHandle: FileSystemDirectoryHandle, path: string): Promise<FileSystemFileHandle | null> {
    const parts = path.split('/');
    let currentHandle: FileSystemDirectoryHandle | FileSystemFileHandle = rootHandle;

    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (!part) continue;

        if (currentHandle.kind !== 'directory') {
            console.error('Path traversal failed: expected a directory, but got a file.');
            return null;
        }

        try {
            if (i === parts.length - 1) { // Last part is the file
                currentHandle = await (currentHandle as FileSystemDirectoryHandle).getFileHandle(part);
            } else { // Intermediate part is a directory
                currentHandle = await (currentHandle as FileSystemDirectoryHandle).getDirectoryHandle(part);
            }
        } catch (e) {
            console.error(`Could not get handle for part "${part}" in path "${path}"`, e);
            return null;
        }
    }

    return currentHandle.kind === 'file' ? currentHandle as FileSystemFileHandle : null;
}

async function getFileHandles(
    directoryHandle: FileSystemDirectoryHandle,
    directoryPath: string,
    files: { name: string; lastModified: number; size?: number; type?: string; birthtimeMs?: number; contentModifiedMs?: number }[]
): Promise<{handle: FileSystemFileHandle, path: string, lastModified: number, size?: number, type?: string, birthtimeMs?: number, contentModifiedMs?: number}[]> {
    const handles: {handle: FileSystemFileHandle, path: string, lastModified: number, size?: number, type?: string, birthtimeMs?: number, contentModifiedMs?: number}[] = [];

    if (getIsElectron()) {
        const electronAPI = window.electronAPI;
        if (!electronAPI) {
            return handles;
        }

        // Use batch path joining for optimal performance - single IPC call instead of multiple
        const fileNames = files.map(f => f.name);
        const batchResult = await electronAPI.joinPathsBatch({ basePath: directoryPath, fileNames });
        const filePaths = batchResult.success && batchResult.paths
            ? batchResult.paths
            : fileNames.map(name => `${directoryPath}/${name}`);

        if (!batchResult.success) {
            console.error("Failed to join paths in batch:", batchResult.error);
        }

        // Process all files with the returned paths
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const filePath = filePaths[i];

            const mockHandle = createElectronFileHandle(file.name, filePath);
            handles.push({ handle: mockHandle as any, path: file.name, lastModified: file.lastModified, size: file.size, type: file.type, birthtimeMs: file.birthtimeMs, contentModifiedMs: file.contentModifiedMs });
        }
    } else {
        // Browser implementation needs to handle sub-paths
        for (const file of files) {
            const handle = await getHandleFromPath(directoryHandle, file.name);
            if (handle) {
                handles.push({ handle, path: file.name, lastModified: file.lastModified, size: file.size, type: file.type, birthtimeMs: file.birthtimeMs, contentModifiedMs: file.contentModifiedMs });
            }
        }
    }
    return handles;
}

const normalizeWatchPath = (path: string) => {
    if (!path) return '';
    return path.replace(/\\/g, '/').replace(/\/+$/, '');
};

const toRelativeWatchPath = (filePath: string, rootPath: string) => {
    const normalizedFilePath = normalizeWatchPath(filePath);
    const normalizedRootPath = normalizeWatchPath(rootPath);
    if (!normalizedFilePath) return '';
    if (!normalizedRootPath) return normalizedFilePath;
    if (normalizedFilePath === normalizedRootPath) return '';
    const prefix = `${normalizedRootPath}/`;
    if (normalizedFilePath.startsWith(prefix)) {
        return normalizedFilePath.slice(prefix.length);
    }
    return normalizedFilePath;
    return normalizedFilePath;
};

const getRelativePath = (rootPath: string, targetPath: string) => {
  const normalizePath = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '');
  const toForwardSlashes = (path: string) => normalizePath(path);
  
  const normalizedRoot = toForwardSlashes(rootPath);
  const normalizedTarget = toForwardSlashes(targetPath);
  if (!normalizedRoot) {
    return normalizedTarget;
  }
  if (normalizedRoot === normalizedTarget) {
    return '';
  }
  if (normalizedTarget.startsWith(`${normalizedRoot}/`)) {
    return normalizedTarget.slice(normalizedRoot.length + 1);
  }
  return normalizedTarget;
};

const folderText: Translate = (key, values) => formatMessage(useSettingsStore.getState().language, key, values);

export function useImageLoader() {
    const {
        addDirectory, setLoading, setProgress, setError, setSuccess,
        removeImages, addImages, appendImagesRaw, mergeImages, clearImages, replaceDirectoryImagesRaw, setIndexingState, setEnrichmentProgress, setDirectoryRefreshing, setDirectoryProgress,
        recomputeDerivedState, hydrateAnnotationsForImages,
        setLineageDirectorySignature, setLineageRebuildSuspended, hydratePersistedLineageSnapshot, scheduleLineageRebuild
    } = useImageStore();

    // AbortController for cancelling ongoing operations
    const abortControllerRef = useRef<AbortController | null>(null);
    
    // Timeout for clearing completed state
    const completedTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    
    // Timer for indexing performance tracking
    const indexingStartTimeRef = useRef<number | null>(null);
    const idleReconcileTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const idleReconcileRunningRef = useRef(false);
    const watchedFileJobsRef = useRef(new Map<string, Promise<void>>());
    const provenanceIdentityByLookupKeyRef = useRef(new Map<string, ProvenanceIdentity>());
    const provenanceIdentityVersionByLookupKeyRef = useRef(new Map<string, number>());

    const provenanceIdentityForPath = useCallback((directoryId: string, relativePath: string) =>
        provenanceIdentityByLookupKeyRef.current.get(buildProvenanceIdentityLookupKey(directoryId, relativePath)), []);

    useEffect(() => {
        if (!window.electronAPI?.onProvenanceIdentitiesAssigned) return;
        return window.electronAPI.onProvenanceIdentitiesAssigned((payload) => {
            const directory = useImageStore.getState().directories.find((candidate) =>
                areFilesystemPathsEqual(candidate.path, payload.rootPath)
            );
            if (!directory) return;

            const updatedByPathKey = new Map<string, ProvenanceIdentity>();
            for (const mapping of payload.mappings) {
                const lookupKey = buildProvenanceIdentityLookupKey(directory.id, mapping.relativePath);
                const observationVersion = Number(mapping.observationVersion ?? 0);
                const currentVersion = provenanceIdentityVersionByLookupKeyRef.current.get(lookupKey) ?? -1;
                if (observationVersion < currentVersion) continue;
                const identity = {
                    assetId: mapping.assetId,
                    revisionId: mapping.revisionId,
                    provenanceLocationId: mapping.locationId,
                    provenanceRootId: payload.rootId,
                };
                provenanceIdentityByLookupKeyRef.current.set(lookupKey, identity);
                provenanceIdentityVersionByLookupKeyRef.current.set(lookupKey, observationVersion);
                updatedByPathKey.set(lookupKey, identity);
            }

            const updates = useImageStore.getState().images.flatMap((image) => {
                if (image.directoryId !== directory.id) return [];
                const idPrefix = `${directory.id}::`;
                const originalRelativePath = image.id.startsWith(idPrefix)
                    ? image.id.slice(idPrefix.length)
                    : image.name;
                const identity = updatedByPathKey.get(
                    buildProvenanceIdentityLookupKey(directory.id, originalRelativePath)
                );
                return identity ? [{ ...image, ...identity }] : [];
            });
            if (updates.length > 0) {
                mergeImages(updates);
                void hydrateAnnotationsForImages(updates);
            }
        });
    }, [hydrateAnnotationsForImages, mergeImages]);

    // Helper function to check if indexing should be cancelled
    const shouldCancelIndexing = useCallback((allowIdle = false) => {
        // Always get the latest state from the store to avoid stale closures
        const currentState = useImageStore.getState().indexingState;
        if (abortControllerRef.current?.signal.aborted) {
            return true;
        }
        if (!allowIdle && currentState === 'idle') {
            return true;
        }
        return false;
    }, []); // No dependencies - always reads latest state

    // Function to wait while paused - monitors state changes in real-time
    const waitWhilePaused = useCallback(async () => {
        return new Promise<void>((resolve) => {
            const checkState = () => {
                const currentState = useImageStore.getState().indexingState;
                const isCancelled = abortControllerRef.current?.signal.aborted || currentState === 'idle';

                if (isCancelled) {
                    resolve();
                    return;
                }

                if (currentState !== 'paused') {
                    resolve();
                    return;
                }

                // Continue checking every 100ms
                setTimeout(checkState, 100);
            };

            checkState();
        });
    }, []);

    useEffect(() => {
        if (!getIsElectron()) return;

        const removeProgressListener = (window as any).electronAPI.onIndexingProgress((progress: { current: number, total: number }) => {
            setProgress(progress);
            
            // If progress reaches 100%, manually trigger finalization after a short delay
            // This is a workaround for when onIndexingComplete doesn't fire
            if (progress.current === progress.total && progress.total > 0) {
                console.log(`[onIndexingProgress] Progress complete, will finalize in 500ms`);
                setTimeout(() => {
                    const currentState = useImageStore.getState().indexingState;
                    if (currentState === 'indexing') {
                        console.log(`[onIndexingProgress timeout] State still 'indexing', manually finalizing`);
                        const dirs = useImageStore.getState().directories;
                        // Finalize all directories (in case multiple were being indexed)
                        dirs.forEach(dir => {
                            if (dir.id) {
                                finalizeDirectoryLoad(dir);
                            }
                        });
                    }
                }, 500);
            }
        });

        let isFirstBatch = true;
        const removeBatchListener = (window as any).electronAPI.onIndexingBatchResult(({ batch }: { batch: IndexedImage[] }) => {
            addImages(batch);
            // Remove loading overlay after first batch
            if (isFirstBatch) {
                setLoading(false);
                isFirstBatch = false;
            }
        });

        const removeErrorListener = (window as any).electronAPI.onIndexingError(({ error, directoryId }: { error: string, directoryId: string }) => {
            setError(folderText('libraryFolders.indexingError', { directoryId, error }));
            setLoading(false); // Stop loading on error
            setProgress(null);
        });

        const removeCompleteListener = (window as any).electronAPI.onIndexingComplete(({ directoryId }: { directoryId: string }) => {
            const currentState = useImageStore.getState().indexingState;
            console.log(`[onIndexingComplete] Received for ${directoryId}, current state: ${currentState}`);
            // Only finalize if not paused or cancelled
            if (currentState === 'indexing') {
                const directory = useImageStore.getState().directories.find(d => d.id === directoryId);
                if (directory) {
                    console.log(`[onIndexingComplete] Calling finalizeDirectoryLoad for ${directory.name}`);
                    finalizeDirectoryLoad(directory);
                } else {
                    console.warn(`[onIndexingComplete] Directory not found!`);
                }
            } else {
                console.log(`[onIndexingComplete] Skipping - state is ${currentState}, not 'indexing'`);
            }
        });

        return () => {
            removeProgressListener();
            removeBatchListener();
            removeErrorListener();
            removeCompleteListener();
        };
    }, [addImages, setProgress, setError, setLoading]);

    useEffect(() => {
        return () => {
            if (idleReconcileTimerRef.current) {
                clearTimeout(idleReconcileTimerRef.current);
                idleReconcileTimerRef.current = null;
            }
        };
    }, []);

    const finalizeDirectoryLoad = useCallback(async (
        directory: Directory,
        options: {
            suppressIndexingState?: boolean;
            suppressSuccessMessage?: boolean;
        } = {}
    ) => {
        const finalizeStart = performance.now();
        const suppressIndexingState = options.suppressIndexingState ?? false;
        const suppressSuccessMessage = options.suppressSuccessMessage ?? false;

        // Prevent multiple finalizations for the same directory
        const finalizationKey = `finalized_${directory.id}`;
        if ((window as any)[finalizationKey]) {
            return;
        }
        (window as any)[finalizationKey] = true;

        // Flush any pending batched image inserts before final counts
        const flushPending = useImageStore.getState().flushPendingImages;
        if (flushPending) {
            const flushPendingStart = performance.now();
            flushPending();
            logIndexingPerf('finalize:flush-pending-images', {
                directoryId: directory.id,
                durationMs: toFixedMs(performance.now() - flushPendingStart),
            });
        }
        
        // Wait a bit to ensure all images are added to the store
        await new Promise(resolve => setTimeout(resolve, 100));
        
        const finalDirectoryImages = useImageStore.getState().images.filter(img => img.directoryId === directory.id);
        logIndexingPerf('finalize:count-images', {
            directoryId: directory.id,
            finalDirectoryImages: finalDirectoryImages.length,
            durationMs: toFixedMs(performance.now() - finalizeStart),
        });

        traceCacheDebug('loader:finalizeDirectoryLoad:beforeRefresh', () => ({
            directoryId: directory.id,
            details: {
                finalDirectoryImages: finalDirectoryImages.length,
                suppressIndexingState,
            },
            snapshot: createCacheDebugSnapshot(useImageStore.getState()),
        }));
        
        if (finalDirectoryImages.length === 0) {
            console.warn(`⚠️ No images found for directory ${directory.name}, skipping cache save`);
            if (!suppressSuccessMessage) {
                setSuccess(folderText('libraryFolders.loadedImages', { count: 0, name: directory.name }));
            }
            setDirectoryProgress(directory.id, null);
            if (!suppressIndexingState) {
                setLoading(false);
            } else {
                setDirectoryRefreshing(directory.id, false);
                setProgress(null);
                delete (window as any)[finalizationKey];
            }
            return;
        }

        // Calculate and log indexing time
        if (indexingStartTimeRef.current !== null) {
            const elapsedSeconds = ((performance.now() - indexingStartTimeRef.current) / 1000).toFixed(2);
            console.log(`⏱️ Indexed in ${elapsedSeconds} seconds`);
            indexingStartTimeRef.current = null;
        }

        await refreshLineageDirectorySignature(directory);
        if (!suppressSuccessMessage) {
            setSuccess(folderText('libraryFolders.loadedImages', { count: finalDirectoryImages.length, name: directory.name }));
        }
        setDirectoryProgress(directory.id, null);
        if (!suppressIndexingState) {
            setLoading(false);
            setIndexingState('completed');
        } else {
            setDirectoryRefreshing(directory.id, false);
            setProgress(null);
            delete (window as any)[finalizationKey];
            return;
        }
        
        // Clear any existing timeout
        if (completedTimeoutRef.current) {
            clearTimeout(completedTimeoutRef.current);
        }
        
        // Clear the completed state after 3 seconds
        completedTimeoutRef.current = setTimeout(() => {
            setIndexingState('idle');
            setProgress(null);
            // Clear finalization key to allow re-indexing
            delete (window as any)[finalizationKey];
            completedTimeoutRef.current = null;
        }, 3000);
        logIndexingPerf('finalize:complete', {
            directoryId: directory.id,
            finalDirectoryImages: finalDirectoryImages.length,
            suppressIndexingState,
            durationMs: toFixedMs(performance.now() - finalizeStart),
        });
    }, [refreshLineageDirectorySignature, setSuccess, setLoading, setIndexingState, setProgress, setDirectoryRefreshing]);

    const CACHE_HYDRATE_FLUSH_SIZE = 2048;
    const DIRECTORY_THUMBNAIL_WARMUP_LIMIT = 384;

    const scheduleDirectoryThumbnailWarmup = useCallback((scopeKey: string, images: IndexedImage[]) => {
        if (!images || images.length === 0) {
            return;
        }

        const warmupCandidates = images.slice(0, DIRECTORY_THUMBNAIL_WARMUP_LIMIT);
        if (warmupCandidates.length === 0) {
            return;
        }

        thumbnailManager.scheduleWarmup(scopeKey, warmupCandidates, {
            batchSize: 96,
            delayMs: 16,
        });
    }, []);

    async function refreshLineageDirectorySignature(directory: Directory) {
        if (!getIsElectron()) {
            return;
        }

        const shouldScanSubfolders = useImageStore.getState().scanSubfolders;
        const start = performance.now();
        const summary = await cacheManager.getCacheSummary(directory.path, shouldScanSubfolders);
        logIndexingPerf('lineage-signature-refresh', {
            directoryId: directory.id,
            directoryName: directory.name,
            durationMs: toFixedMs(performance.now() - start),
            hasSummary: Boolean(summary),
            imageCount: summary?.imageCount ?? 0,
            chunkCount: summary?.chunkCount ?? 0,
        });
        if (!summary) {
            setLineageDirectorySignature(directory.id, null);
            return;
        }

        setLineageDirectorySignature(directory.id, {
            directoryId: directory.id,
            path: directory.path,
            lastScan: summary.lastScan,
            imageCount: summary.imageCount,
        });
    }

    const clearIdleReconcileTimer = useCallback(() => {
        if (idleReconcileTimerRef.current) {
            clearTimeout(idleReconcileTimerRef.current);
            idleReconcileTimerRef.current = null;
        }
    }, []);

    const hydratedCacheVersions = useRef(new Map<string, string>());

    const waitForBackgroundIndexing = useCallback(async () => {
        if (!useImageStore.getState().backgroundIndexingPaused) return;
        await new Promise<void>(resolve => {
            const unsubscribe = useImageStore.subscribe(state => {
                if (!state.backgroundIndexingPaused) {
                    unsubscribe();
                    resolve();
                }
            });
        });
    }, []);

    const reconcileCachedDirectory = useCallback(async (directory: Directory) => {
        if (!getIsElectron()) {
            return false;
        }

        const activeDirectory = useImageStore.getState().directories.find(entry => entry.id === directory.id);
        if (!activeDirectory) {
            return false;
        }

        const shouldScanSubfolders = useImageStore.getState().scanSubfolders;

        setDirectoryProgress(activeDirectory.id, { current: 0, total: 0, phase: 'checking' });
        const activity = useLibraryActivityStore.getState();
        const reportFailure = (error: unknown) => {
            if (useImageStore.getState().directories.some(entry => entry.id === activeDirectory.id)) {
                activity.recordFailure(activeDirectory.id, error);
            }
        };
        activity.clearFailure(activeDirectory.id);
        try {
            await waitForBackgroundIndexing();
            if (!useImageStore.getState().directories.some(entry => entry.id === activeDirectory.id)) return false;
            await cacheManager.init();
            const listStart = performance.now();
            const allCurrentFiles = await getDirectoryFiles(activeDirectory.handle, activeDirectory.path, shouldScanSubfolders, activeDirectory.path);
            logIndexingPerf('startup-reconcile:list-files', {
                directoryId: activeDirectory.id,
                directoryName: activeDirectory.name,
                scanSubfolders: shouldScanSubfolders,
                files: allCurrentFiles.length,
                durationMs: toFixedMs(performance.now() - listStart),
            });

            const preferLightweightReconcile = allCurrentFiles.length >= 10000;
            const diffStart = performance.now();
            const version = hydratedCacheVersions.current.get(activeDirectory.id);
            hydratedCacheVersions.current.delete(activeDirectory.id);
            const diff = await cacheManager.validateCacheAndGetDiff(
                activeDirectory.path,
                activeDirectory.name,
                allCurrentFiles,
                shouldScanSubfolders,
                undefined,
                {
                    includeCachedImages: true,
                    hydrated: version ? {
                        version,
                        images: useImageStore.getState().images.filter(image => image.directoryId === activeDirectory.id),
                    } : undefined,
                },
            );
            logIndexingPerf('startup-reconcile:cache-diff', {
                directoryId: activeDirectory.id,
                currentFiles: allCurrentFiles.length,
                cachedImages: diff.cachedImages.length,
                newAndModifiedFiles: diff.newAndModifiedFiles.length,
                deletedFileIds: diff.deletedFileIds.length,
                needsFullRefresh: diff.needsFullRefresh,
                lightweightCandidate: preferLightweightReconcile,
                durationMs: toFixedMs(performance.now() - diffStart),
            });
            const useLightweightReconcile = preferLightweightReconcile && !diff.needsFullRefresh &&
                !diff.needsCacheRepair && diff.newAndModifiedFiles.length < 1024;

            traceCacheDebug('loader:reconcileCachedDirectory:diff', () => ({
                directoryId: activeDirectory.id,
                details: {
                    newAndModifiedFiles: diff.newAndModifiedFiles.length,
                    deletedFileIds: diff.deletedFileIds.length,
                    currentFiles: allCurrentFiles.length,
                    needsFullRefresh: diff.needsFullRefresh,
                },
                snapshot: createCacheDebugSnapshot(useImageStore.getState()),
            }));

            if (!diff.needsCacheRepair && diff.newAndModifiedFiles.length === 0 && diff.deletedFileIds.length === 0) {
                return false;
            }

            const statsMapStart = performance.now();
            const fileStatsMap = new Map(
                allCurrentFiles.map(file => [file.name, {
                    size: file.size,
                    type: file.type,
                    birthtimeMs: normalizeBirthtimeMs(file.birthtimeMs ?? file.lastModified),
                    contentModifiedMs: file.contentModifiedMs ?? file.lastModified,
                }])
            );
            logIndexingPerf('startup-reconcile:build-stats-map', {
                directoryId: activeDirectory.id,
                files: allCurrentFiles.length,
                durationMs: toFixedMs(performance.now() - statsMapStart),
            });

            const phase = diff.needsCacheRepair ? 'repairing' : 'updating';
            setDirectoryProgress(activeDirectory.id, { current: 0, total: diff.newAndModifiedFiles.length, phase });
            const reportEnrichmentProgress = (progress: { processed: number; total: number } | null) => {
                setEnrichmentProgress(progress);
                if (progress) {
                    setDirectoryProgress(activeDirectory.id, {
                        current: progress.processed,
                        total: progress.total,
                        phase: progress.processed >= progress.total ? 'saving' : phase,
                    });
                }
            };

            if (useLightweightReconcile) {
                console.warn(
                    `[startup-reconcile] Applying lightweight UI reconcile for ${activeDirectory.path}: ` +
                    `${diff.newAndModifiedFiles.length} changed/new, ${diff.deletedFileIds.length} deleted.`
                );
                setDirectoryRefreshing(activeDirectory.id, true);

                try {
                    if (diff.deletedFileIds.length > 0) {
                        removeImages(diff.deletedFileIds);
                    }

                    const changedIds = Array.from(new Set(
                        diff.newAndModifiedFiles.map(file => `${activeDirectory.id}::${file.name}`)
                    ));
                    if (changedIds.length > 0) {
                        removeImages(changedIds);
                    }

                    const sortedFilesWithStats = diff.newAndModifiedFiles.length > 0
                        ? [...diff.newAndModifiedFiles]
                            .sort((a, b) => b.lastModified - a.lastModified)
                            .map(file => ({
                                ...file,
                                size: fileStatsMap.get(file.name)?.size ?? file.size,
                                type: fileStatsMap.get(file.name)?.type ?? file.type,
                                birthtimeMs: normalizeBirthtimeMs(fileStatsMap.get(file.name)?.birthtimeMs ?? file.birthtimeMs ?? file.lastModified),
                                contentModifiedMs: fileStatsMap.get(file.name)?.contentModifiedMs ?? file.contentModifiedMs ?? file.lastModified,
                            }))
                        : [];

                    const fileHandles = sortedFilesWithStats.length > 0
                        ? await (() => {
                            const handlesStart = performance.now();
                            return getFileHandles(activeDirectory.handle, activeDirectory.path, sortedFilesWithStats)
                                .then((handles) => {
                                    logIndexingPerf('startup-reconcile:create-handles', {
                                        directoryId: activeDirectory.id,
                                        files: sortedFilesWithStats.length,
                                        handles: handles.length,
                                        mode: 'lightweight',
                                        durationMs: toFixedMs(performance.now() - handlesStart),
                                    });
                                    return handles;
                                });
                        })()
                        : [];
                    const cacheUpserts: IndexedImage[] = [];

                    const { phaseB } = await processFiles(
                        fileHandles,
                        () => {},
                        (batch) => {
                            addImages(batch);
                        },
                        activeDirectory.id,
                        activeDirectory.name,
                        shouldScanSubfolders,
                        (deletedFileIds) => {
                            if (deletedFileIds.length > 0) {
                                removeImages(deletedFileIds);
                            }
                        },
                        undefined,
                        waitForBackgroundIndexing,
                        {
                            cacheWriter: null,
                            concurrency: useSettingsStore.getState().indexingConcurrency ?? 4,
                            fileStats: fileStatsMap,
                            onEnrichmentProgress: reportEnrichmentProgress,
                            onEnrichmentBatch: (batch) => {
                                cacheUpserts.push(...batch);
                                mergeImages(batch);
                            },
                            hydratePreloadedImages: false,
                            provenanceIdentityForPath: (relativePath) => provenanceIdentityForPath(activeDirectory.id, relativePath),
                        }
                    );

                    const phaseBStart = performance.now();
                    await phaseB;
                    logIndexingPerf('startup-reconcile:phase-b-complete', {
                        directoryId: activeDirectory.id,
                        mode: 'lightweight',
                        cacheUpserts: cacheUpserts.length,
                        durationMs: toFixedMs(performance.now() - phaseBStart),
                    });
                    setDirectoryProgress(activeDirectory.id, { current: 0, total: 0, phase: 'saving' });
                    const deltaStart = performance.now();
                    await cacheManager.applyChunkedCacheDelta(
                        activeDirectory.path,
                        activeDirectory.name,
                        cacheUpserts,
                        [...diff.deletedFileIds, ...changedIds],
                        [],
                        shouldScanSubfolders
                    );
                    logIndexingPerf('startup-reconcile:cache-delta', {
                        directoryId: activeDirectory.id,
                        mode: 'lightweight',
                        upserts: cacheUpserts.length,
                        removed: diff.deletedFileIds.length + changedIds.length,
                        durationMs: toFixedMs(performance.now() - deltaStart),
                    });
                    await refreshLineageDirectorySignature(activeDirectory);
                    scheduleLineageRebuild(800);
                    traceCacheDebug('loader:reconcileCachedDirectory:lightweightComplete', () => ({
                        directoryId: activeDirectory.id,
                        snapshot: createCacheDebugSnapshot(useImageStore.getState()),
                    }));
                    return true;
                } catch (reconcileError) {
                    console.error(`[startup-reconcile] Lightweight reconcile failed for ${activeDirectory.path}:`, reconcileError);
                    reportFailure(reconcileError);
                    return false;
                } finally {
                    setDirectoryRefreshing(activeDirectory.id, false);
                    reportEnrichmentProgress(null);
                    setProgress(null);
                }
            }

            setDirectoryRefreshing(activeDirectory.id, true);

            try {
                if (diff.deletedFileIds.length > 0) {
                    removeImages(diff.deletedFileIds);
                }

                const changedIds = Array.from(new Set(
                    diff.newAndModifiedFiles.map(file => `${activeDirectory.id}::${file.name}`)
                ));
                if (changedIds.length > 0) {
                    removeImages(changedIds);
                }

                const cacheWriter = await cacheManager.createIncrementalWriter(activeDirectory.path, activeDirectory.name, shouldScanSubfolders);
                const sortedFilesWithStats = diff.newAndModifiedFiles.length > 0
                    ? [...diff.newAndModifiedFiles]
                        .sort((a, b) => b.lastModified - a.lastModified)
                        .map(file => ({
                            ...file,
                            size: fileStatsMap.get(file.name)?.size ?? file.size,
                            type: fileStatsMap.get(file.name)?.type ?? file.type,
                            birthtimeMs: normalizeBirthtimeMs(fileStatsMap.get(file.name)?.birthtimeMs ?? file.birthtimeMs ?? file.lastModified),
                            contentModifiedMs: fileStatsMap.get(file.name)?.contentModifiedMs ?? file.contentModifiedMs ?? file.lastModified,
                        }))
                    : [];

                const fileHandles = sortedFilesWithStats.length > 0
                    ? await (() => {
                        const handlesStart = performance.now();
                        return getFileHandles(activeDirectory.handle, activeDirectory.path, sortedFilesWithStats)
                            .then((handles) => {
                                logIndexingPerf('startup-reconcile:create-handles', {
                                    directoryId: activeDirectory.id,
                                    files: sortedFilesWithStats.length,
                                    handles: handles.length,
                                    mode: 'full',
                                    durationMs: toFixedMs(performance.now() - handlesStart),
                                });
                                return handles;
                            });
                    })()
                    : [];

                const { phaseB } = await processFiles(
                    fileHandles,
                    () => {},
                    (batch) => {
                        addImages(batch);
                    },
                    activeDirectory.id,
                    activeDirectory.name,
                    shouldScanSubfolders,
                    (deletedFileIds) => {
                        if (deletedFileIds.length > 0) {
                            removeImages(deletedFileIds);
                        }
                    },
                    undefined,
                    waitForBackgroundIndexing,
                    {
                        cacheWriter,
                        concurrency: useSettingsStore.getState().indexingConcurrency ?? 4,
                        preloadedImages: diff.cachedImages.map(img => ({
                            ...img,
                            directoryId: activeDirectory.id,
                            directoryName: activeDirectory.name,
                            enrichmentState: img.enrichmentState ?? 'enriched',
                            fileSize: img.fileSize ?? fileStatsMap.get(img.name)?.size,
                            fileType: img.fileType ?? fileStatsMap.get(img.name)?.type,
                            contentModifiedMs: img.contentModifiedMs ?? fileStatsMap.get(img.name)?.contentModifiedMs,
                        })),
                        fileStats: fileStatsMap,
                        onEnrichmentProgress: reportEnrichmentProgress,
                        onEnrichmentBatch: (batch) => {
                            mergeImages(batch);
                        },
                        hydratePreloadedImages: false,
                        provenanceIdentityForPath: (relativePath) => provenanceIdentityForPath(activeDirectory.id, relativePath),
                    }
                );

                const phaseBStart = performance.now();
                await phaseB;
                logIndexingPerf('startup-reconcile:phase-b-complete', {
                    directoryId: activeDirectory.id,
                    mode: 'full',
                    durationMs: toFixedMs(performance.now() - phaseBStart),
                });
                await refreshLineageDirectorySignature(activeDirectory);
                scheduleLineageRebuild(800);
                traceCacheDebug('loader:reconcileCachedDirectory:complete', () => ({
                    directoryId: activeDirectory.id,
                    snapshot: createCacheDebugSnapshot(useImageStore.getState()),
                }));
                return true;
            } catch (reconcileError) {
                console.error(`[startup-reconcile] Failed for ${activeDirectory.path}:`, reconcileError);
                reportFailure(reconcileError);
                return false;
            } finally {
                setDirectoryRefreshing(activeDirectory.id, false);
                reportEnrichmentProgress(null);
                setProgress(null);
            }
        } catch (error) {
            console.error('Could not verify directory:', error);
            reportFailure(error);
            return false;
        } finally {
            setDirectoryProgress(activeDirectory.id, null);
        }
    }, [addImages, mergeImages, provenanceIdentityForPath, refreshLineageDirectorySignature, removeImages, scheduleLineageRebuild, setDirectoryProgress, setDirectoryRefreshing, setEnrichmentProgress, setProgress, waitForBackgroundIndexing]);

    const runIdleReconcileQueue = useCallback(async () => {
        if (idleReconcileRunningRef.current) return;
        idleReconcileRunningRef.current = true;

        const activity = useLibraryActivityStore.getState();
        try {
            while (useLibraryActivityStore.getState().queuedDirectories.length > 0) {
                const indexingState = useImageStore.getState().indexingState;
                if (indexingState === 'indexing' || indexingState === 'paused') {
                    idleReconcileTimerRef.current = setTimeout(() => {
                        idleReconcileTimerRef.current = null;
                        void runIdleReconcileQueue();
                    }, 3000);
                    return;
                }

                const id = activity.takeNext();
                const directory = useImageStore.getState().directories.find(entry => entry.id === id);
                try {
                    if (directory) {
                        await waitForDirectoryActivityToSettle(directory.id);
                        await reconcileCachedDirectory(directory);
                    }
                } finally {
                    activity.finish();
                }
            }
        } finally {
            idleReconcileRunningRef.current = false;
        }
    }, [reconcileCachedDirectory]);

    const scheduleIdleReconcile = useCallback((directories: Directory[], delay = 4000) => {
        if (directories.length === 0) return;
        useLibraryActivityStore.getState().enqueue(directories.map(directory => directory.id));
        if (idleReconcileRunningRef.current) return;
        clearIdleReconcileTimer();
        if (delay === 0) {
            void runIdleReconcileQueue();
        } else {
            idleReconcileTimerRef.current = setTimeout(() => {
                idleReconcileTimerRef.current = null;
                void runIdleReconcileQueue();
            }, delay);
        }
    }, [clearIdleReconcileTimer, runIdleReconcileQueue]);

    const retryDirectoryActivity = useCallback((id: string) => {
        const directory = useImageStore.getState().directories.find(entry => entry.id === id);
        if (directory) scheduleIdleReconcile([directory], 0);
    }, [scheduleIdleReconcile]);

    const loadDirectoryFromCache = useCallback(async (directory: Directory) => {
        const loadStart = performance.now();
        try {
            await cacheManager.init();
            const shouldScanSubfolders = useImageStore.getState().scanSubfolders;
            const summaryStart = performance.now();
            const cachedData = await cacheManager.getCacheSummary(directory.path, shouldScanSubfolders);
            logIndexingPerf('cache-hydrate:summary', {
                directoryId: directory.id,
                directoryName: directory.name,
                scanSubfolders: shouldScanSubfolders,
                hasCache: Boolean(cachedData),
                imageCount: cachedData?.imageCount ?? 0,
                chunkCount: cachedData?.chunkCount ?? 0,
                durationMs: toFixedMs(performance.now() - summaryStart),
            });

            if (cachedData && cachedData.imageCount > 0) {
                setLineageDirectorySignature(directory.id, {
                    directoryId: directory.id,
                    path: directory.path,
                    lastScan: cachedData.lastScan,
                    imageCount: cachedData.imageCount,
                });
                const isElectron = getIsElectron();
                let totalLoaded = 0;
                let totalFilteredOut = 0;
                const hydratedImagesBuffer: IndexedImage[] = [];
                let hasHydratedDirectory = false;
                let cacheWarmupScheduled = false;
                let chunksLoaded = 0;
                let flushCount = 0;
                let totalJoinPathsMs = 0;
                let totalMapImagesMs = 0;
                let totalFlushMs = 0;
                setProgress({ current: 0, total: cachedData.imageCount });
                setDirectoryProgress(directory.id, { current: 0, total: cachedData.imageCount, phase: 'loading-cache' });

                const flushHydratedImages = async () => {
                    if (hydratedImagesBuffer.length === 0) {
                        return;
                    }

                    const batch = hydratedImagesBuffer.splice(0, hydratedImagesBuffer.length);
                    const flushStart = performance.now();

                    if (!hasHydratedDirectory) {
                        replaceDirectoryImagesRaw(directory.id, batch);
                        hasHydratedDirectory = true;
                    } else {
                        appendImagesRaw(batch);
                    }

                    if (!cacheWarmupScheduled) {
                        cacheWarmupScheduled = true;
                        scheduleDirectoryThumbnailWarmup(`directory:${directory.id}:cache`, batch);
                    }

                    // Yield between large cache batches to keep the renderer responsive.
                    await new Promise(resolve => setTimeout(resolve, 0));
                    flushCount += 1;
                    totalFlushMs += performance.now() - flushStart;
                };

                const cacheReadComplete = await cacheManager.iterateCachedMetadata(directory.path, shouldScanSubfolders, async (metadataChunk) => {
                    if (!metadataChunk || metadataChunk.length === 0) {
                        return;
                    }
                    const electronAPI = window.electronAPI;
                    if (!electronAPI) {
                        return;
                    }

                    // Use batch path joining for optimal performance
                    const fileNames = metadataChunk.map(meta => meta.name);
                    const joinStart = performance.now();
                    const batchResult = await electronAPI.joinPathsBatch({ basePath: directory.path, fileNames });
                    totalJoinPathsMs += performance.now() - joinStart;

                    let filePaths: string[];
                    if (batchResult.success && batchResult.paths) {
                        filePaths = batchResult.paths;
                    } else {
                        console.error("Failed to join paths in batch:", batchResult.error);
                        // Fallback to manual path construction
                        filePaths = fileNames.map(name => `${directory.path}/${name}`);
                    }

                    const mapStart = performance.now();
                    const chunkImages: IndexedImage[] = metadataChunk.map((meta, i) => {
                        const filePath = filePaths[i];

                        const mockHandle = createElectronFileHandle(meta.name, filePath);

                        return {
                            ...meta,
                            handle: mockHandle as any,
                            directoryId: directory.id,
                            directoryName: directory.name,
                            thumbnailStatus: 'pending',
                            thumbnailError: null,
                        };
                    });
                    totalMapImagesMs += performance.now() - mapStart;
                    chunksLoaded += 1;

                    const validImages = chunkImages.filter(image => {
                        const fileHandle = image.thumbnailHandle || image.handle;
                        return isElectron || (fileHandle && typeof fileHandle.getFile === 'function');
                    });

                    totalLoaded += validImages.length;
                    totalFilteredOut += chunkImages.length - validImages.length;
                    setProgress({ current: Math.min(totalLoaded, cachedData.imageCount), total: cachedData.imageCount });
                    setDirectoryProgress(directory.id, { current: Math.min(totalLoaded, cachedData.imageCount), total: cachedData.imageCount, phase: 'loading-cache' });

                    if (validImages.length > 0) {
                        hydratedImagesBuffer.push(...validImages);
                        if (hydratedImagesBuffer.length >= CACHE_HYDRATE_FLUSH_SIZE) {
                            await flushHydratedImages();
                        }
                    }
                }, cachedData);

                await flushHydratedImages();

                const state = useImageStore.getState();
                void state.hydrateSearchNotesForImages(state.images.filter(image => image.directoryId === directory.id));

                if (totalFilteredOut > 0) {
                    console.warn(`Filtered out ${totalFilteredOut} cached images that can't be loaded in current environment`);
                }

                if (totalLoaded > 0) {
                    log(`Loaded ${totalLoaded} images from cache for ${directory.name}`);
                }
                setDirectoryProgress(directory.id, null);
                logIndexingPerf('cache-hydrate:complete', {
                    directoryId: directory.id,
                    directoryName: directory.name,
                    totalLoaded,
                    totalFilteredOut,
                    chunksLoaded,
                    flushCount,
                    joinPathsMs: toFixedMs(totalJoinPathsMs),
                    mapImagesMs: toFixedMs(totalMapImagesMs),
                    storeFlushMs: toFixedMs(totalFlushMs),
                    durationMs: toFixedMs(performance.now() - loadStart),
                });
                if (cacheReadComplete && cachedData.manifestVersion && totalLoaded === cachedData.imageCount && !cachedData.missingChunks?.length) {
                    hydratedCacheVersions.current.set(directory.id, cachedData.manifestVersion);
                }
                return Boolean(!cacheReadComplete || cachedData.missingChunks?.length || totalLoaded < cachedData.imageCount);
            } else {
                setLineageDirectorySignature(directory.id, null);
                setDirectoryProgress(directory.id, null);
                logIndexingPerf('cache-hydrate:miss', {
                    directoryId: directory.id,
                    directoryName: directory.name,
                    durationMs: toFixedMs(performance.now() - loadStart),
                });
            }
        } catch (err) {
            error(`Failed to load directory from cache ${directory.name}:`, err);
            setLineageDirectorySignature(directory.id, null);
            setDirectoryProgress(directory.id, null);
            return false;
        }
    }, [appendImagesRaw, replaceDirectoryImagesRaw, scheduleDirectoryThumbnailWarmup, setDirectoryProgress, setLineageDirectorySignature, setProgress]);

    const loadDirectory = useCallback(async (
        directory: Directory,
        isUpdate: boolean,
        refreshPath?: string,
        options: {
            suppressSuccessMessage?: boolean;
            suppressErrorMessage?: boolean;
            awaitEnrichment?: boolean;
            hydrateCachedImages?: boolean;
        } = {}
    ) => {
        if (useImageStore.getState().directoryProgress[directory.id]?.source === 'watcher') {
            await waitForDirectoryActivityToSettle(directory.id);
        }
        const loadStart = performance.now();
        const suppressIndexingState = isUpdate;
        const suppressSuccessMessage = options.suppressSuccessMessage ?? false;
        const suppressErrorMessage = options.suppressErrorMessage ?? false;
        setDirectoryProgress(directory.id, { current: 0, total: 0 });
        if (suppressIndexingState) {
            setDirectoryRefreshing(directory.id, true);
            if (!suppressErrorMessage) {
                setError(null);
            }
            if (!suppressSuccessMessage) {
                setSuccess(null);
            }
        } else {
            setLoading(true);
            setError(null);
            setSuccess(null);
            setIndexingState('indexing');
        }

        // Start performance timer
        indexingStartTimeRef.current = performance.now();

        // Initialize AbortController for this indexing operation
        abortControllerRef.current = new AbortController();
        let releaseBackgroundThumbnailPause: (() => void) | null = null;
        const releaseThumbnailPause = () => {
            if (releaseBackgroundThumbnailPause) {
                releaseBackgroundThumbnailPause();
                releaseBackgroundThumbnailPause = null;
            }
        };

        try {
            // Always update the allowed paths in the main process
            if (getIsElectron()) {
                const electronAPI = window.electronAPI;
                const allPaths = useImageStore.getState().directories.map(d => d.path);
                const allowedPathsStart = performance.now();
                await electronAPI?.updateAllowedPaths(allPaths);
                logIndexingPerf('load-directory:update-allowed-paths', {
                    directoryId: directory.id,
                    pathCount: allPaths.length,
                    durationMs: toFixedMs(performance.now() - allowedPathsStart),
                });
            }

            await cacheManager.init();
            const shouldScanSubfolders = useImageStore.getState().scanSubfolders;

            // Determine what to scan
            const scanPath = refreshPath || directory.path;
            
            // Get files from disk (either full directory or specific subfolder)
            const listStart = performance.now();
            let allCurrentFiles = await getDirectoryFiles(directory.handle, scanPath, shouldScanSubfolders, directory.path);
            logIndexingPerf('load-directory:list-files', {
                directoryId: directory.id,
                directoryName: directory.name,
                scanPath,
                scanSubfolders: shouldScanSubfolders,
                files: allCurrentFiles.length,
                durationMs: toFixedMs(performance.now() - listStart),
            });

            // If we scanned a subfolder, we need to adjust the file paths to be relative to the ROOT directory
            // because the cache expects paths relative to directory.path, not scanPath
            let relativePrefix = '';
            if (refreshPath) {
                relativePrefix = getRelativePath(directory.path, refreshPath);
                if (relativePrefix) {
                    allCurrentFiles = allCurrentFiles.map(f => ({
                        ...f,
                        name: `${relativePrefix}/${f.name}`
                    }));
                }
            }

            const fileStatsMap = new Map(
                allCurrentFiles.map(file => [file.name, {
                    size: file.size,
                    type: file.type,
                    birthtimeMs: normalizeBirthtimeMs(file.birthtimeMs ?? file.lastModified),
                    contentModifiedMs: file.contentModifiedMs ?? file.lastModified,
                }])
            );

            // Pass the relative prefix as the scopePath to validateCacheAndGetDiff
            // This ensures we only delete files within that scope
            const diffStart = performance.now();
            const diff = await cacheManager.validateCacheAndGetDiff(
                directory.path, 
                directory.name, 
                allCurrentFiles, 
                shouldScanSubfolders,
                refreshPath ? relativePrefix : undefined
            );
            logIndexingPerf('load-directory:cache-diff', {
                directoryId: directory.id,
                currentFiles: allCurrentFiles.length,
                cachedImages: diff.cachedImages.length,
                newAndModifiedFiles: diff.newAndModifiedFiles.length,
                deletedFileIds: diff.deletedFileIds.length,
                needsFullRefresh: diff.needsFullRefresh,
                durationMs: toFixedMs(performance.now() - diffStart),
            });

            const isScopedRefresh = Boolean(refreshPath);
            const changedIds = Array.from(new Set(
                diff.newAndModifiedFiles.map(file => `${directory.id}::${file.name}`)
            ));
            const scopedCacheUpsertsById = new Map<string, IndexedImage>();
            let cacheWriter: IncrementalCacheWriter | null = null;
            const shouldUseWriter = getIsElectron() && !isScopedRefresh && (diff.needsFullRefresh || diff.newAndModifiedFiles.length > 0 || diff.deletedFileIds.length > 0);

            if (shouldUseWriter) {
                try {
                    const writerStart = performance.now();
                    cacheWriter = await cacheManager.createIncrementalWriter(directory.path, directory.name, shouldScanSubfolders);
                    logIndexingPerf('load-directory:init-cache-writer', {
                        directoryId: directory.id,
                        durationMs: toFixedMs(performance.now() - writerStart),
                    });
                } catch (err) {
                    console.error('Failed to initialize incremental cache writer:', err);
                }
            }

            let preloadedImages: IndexedImage[] = [];
            const shouldHydratePreloadedImages = !isUpdate || diff.needsFullRefresh || options.hydrateCachedImages === true;
            const regeneratedCachedImages =
                shouldHydratePreloadedImages && diff.cachedImages.length > 0
                    ? await (() => {
                        const handlesStart = performance.now();
                        return getFileHandles(
                            directory.handle,
                            directory.path,
                            diff.cachedImages.map(img => ({
                                name: img.name,
                                lastModified: img.lastModified,
                                size: fileStatsMap.get(img.name)?.size,
                                type: fileStatsMap.get(img.name)?.type,
                                contentModifiedMs: fileStatsMap.get(img.name)?.contentModifiedMs,
                            }))
                        ).then((handles) => {
                            logIndexingPerf('load-directory:create-preloaded-handles', {
                                directoryId: directory.id,
                                cachedImages: diff.cachedImages.length,
                                handles: handles.length,
                                durationMs: toFixedMs(performance.now() - handlesStart),
                            });
                            return handles;
                        });
                    })()
                    : [];

            // Optimization: Replaced new Map(arr.map()) with a for loop to avoid O(N) allocation overhead
            const handleMap = new Map();
            for (const h of regeneratedCachedImages) {
                handleMap.set(h.path, h.handle);
            }

            if (shouldHydratePreloadedImages) {
                clearImages(directory.id);
            } else if (changedIds.length > 0) {
                removeImages(changedIds);
            }

            // Add cached images (both first load and refresh)
            if (diff.cachedImages.length > 0) {
                preloadedImages = diff.cachedImages.map(img => {
                    const stats = fileStatsMap.get(img.name);
                    const handle = handleMap.get(img.name);
                    return {
                        ...img,
                        handle: handle ?? img.handle,
                        directoryId: directory.id,
                        directoryName: directory.name,
                        thumbnailStatus: 'pending',
                        thumbnailError: null,
                        enrichmentState: img.enrichmentState ?? 'enriched',
                        fileSize: stats?.size,
                        fileType: stats?.type,
                        contentModifiedMs: img.contentModifiedMs ?? stats?.contentModifiedMs,
                    } as IndexedImage;
                });
            }

            // Remove deleted files from the UI (if any were detected)
            if (diff.deletedFileIds.length > 0) {
                removeImages(diff.deletedFileIds);
            }

            const totalNewFiles = diff.newAndModifiedFiles.length;
            setProgress({ current: 0, total: totalNewFiles });
            const sortedFiles = totalNewFiles > 0
                ? [...diff.newAndModifiedFiles].sort((a, b) => b.lastModified - a.lastModified)
                : [];

            const sortedFilesWithStats = sortedFiles.map(file => ({
                ...file,
                size: fileStatsMap.get(file.name)?.size ?? file.size,
                type: fileStatsMap.get(file.name)?.type ?? file.type,
                birthtimeMs: normalizeBirthtimeMs(fileStatsMap.get(file.name)?.birthtimeMs ?? file.birthtimeMs ?? file.lastModified),
                contentModifiedMs: fileStatsMap.get(file.name)?.contentModifiedMs ?? file.contentModifiedMs ?? file.lastModified,
            }));

            const fileHandles = sortedFilesWithStats.length > 0
                ? await (() => {
                    const handlesStart = performance.now();
                    return getFileHandles(directory.handle, directory.path, sortedFilesWithStats)
                        .then((handles) => {
                            logIndexingPerf('load-directory:create-new-handles', {
                                directoryId: directory.id,
                                files: sortedFilesWithStats.length,
                                handles: handles.length,
                                durationMs: toFixedMs(performance.now() - handlesStart),
                            });
                            return handles;
                        });
                })()
                : [];

            const totalCatalogItems = preloadedImages.length + totalNewFiles;
            let loadedCatalogItems = 0;
            if (totalCatalogItems > 0) {
                setDirectoryProgress(directory.id, { current: 0, total: totalCatalogItems });
            }

            const handleBatchProcessed = (batch: IndexedImage[]) => {
                const batchStart = performance.now();
                if (isScopedRefresh) {
                    for (const image of batch) {
                        scopedCacheUpsertsById.set(image.id, image);
                    }
                }
                addImages(batch);
                if (totalCatalogItems > 0) {
                    loadedCatalogItems += batch.length;
                    setDirectoryProgress(directory.id, {
                        current: Math.min(loadedCatalogItems, totalCatalogItems),
                        total: totalCatalogItems,
                    });
                }
                const durationMs = performance.now() - batchStart;
                if (isSlowRendererOp(durationMs)) {
                    logIndexingPerf('load-directory:store-catalog-batch:slow', {
                        directoryId: directory.id,
                        batchCount: batch.length,
                        loadedCatalogItems,
                        totalCatalogItems,
                        durationMs: toFixedMs(durationMs),
                    });
                }
            };

            const handleEnrichmentBatch = (batch: IndexedImage[]) => {
                const start = performance.now();
                if (isScopedRefresh) {
                    for (const image of batch) {
                        scopedCacheUpsertsById.set(image.id, image);
                    }
                }
                mergeImages(batch);
                const durationMs = performance.now() - start;
                traceCacheDebug('loader:handleEnrichmentBatch', () => ({
                    directoryId: directory.id,
                    batchCount: batch.length,
                    details: {
                        durationMs: Number(durationMs.toFixed(2)),
                    },
                    snapshot: createCacheDebugSnapshot(useImageStore.getState()),
                }));
            };

            const handleEnrichmentProgress = (progress: { processed: number; total: number } | null) => {
                setEnrichmentProgress(progress);
            };

            const throttledSetProgress = throttle(setProgress, 200);

            const handleDeletion = (deletedFileIds: string[]) => {
                removeImages(deletedFileIds);
            };

            const shouldApplyScopedCacheDelta = isScopedRefresh && (diff.newAndModifiedFiles.length > 0 || diff.deletedFileIds.length > 0);
            const shouldProcessPipeline = (fileHandles.length > 0) || !!cacheWriter || shouldApplyScopedCacheDelta || (shouldHydratePreloadedImages && preloadedImages.length > 0);

            if (shouldProcessPipeline) {
                if (shouldCancelIndexing(suppressIndexingState)) {
                    releaseThumbnailPause();
                    setDirectoryProgress(directory.id, null);
                    if (suppressIndexingState) {
                        setDirectoryRefreshing(directory.id, false);
                        setProgress(null);
                    } else {
                        setIndexingState('idle');
                        setLoading(false);
                        setProgress(null);
                    }
                    return;
                }

                const indexingConcurrency = useSettingsStore.getState().indexingConcurrency ?? 4;
                logIndexingPerf('load-directory:pipeline-start', {
                    directoryId: directory.id,
                    totalCatalogItems,
                    totalNewFiles,
                    preloadedImages: preloadedImages.length,
                    deletedFileIds: diff.deletedFileIds.length,
                    cacheWriter: Boolean(cacheWriter),
                    scopedRefresh: isScopedRefresh,
                    concurrency: indexingConcurrency,
                });

                setEnrichmentProgress(null);
                thumbnailManager.cancelQueuedJobs({ queue: 'low' });
                releaseBackgroundThumbnailPause = thumbnailManager.pauseBackgroundWork();

                const phaseAStart = performance.now();
                const { phaseB } = await processFiles(
                    fileHandles,
                    throttledSetProgress,
                    handleBatchProcessed,
                    directory.id,
                    directory.name,
                    shouldScanSubfolders,
                    handleDeletion,
                    abortControllerRef.current?.signal,
                    waitWhilePaused,
                    {
                        cacheWriter,
                        concurrency: indexingConcurrency,
                        preloadedImages,
                        fileStats: fileStatsMap,
                        onEnrichmentBatch: handleEnrichmentBatch,
                        onEnrichmentProgress: handleEnrichmentProgress,
                        hydratePreloadedImages: shouldHydratePreloadedImages,
                        provenanceIdentityForPath: (relativePath) => provenanceIdentityForPath(directory.id, relativePath),
                    }
                );
                logIndexingPerf('load-directory:phase-a-returned', {
                    directoryId: directory.id,
                    totalCatalogItems,
                    totalNewFiles,
                    durationMs: toFixedMs(performance.now() - phaseAStart),
                });

                const handlePhaseBComplete = () => {
                    releaseThumbnailPause();
                    const indexedImages = useImageStore.getState().images.filter(img => img.directoryId === directory.id);
                    scheduleDirectoryThumbnailWarmup(`directory:${directory.id}:indexed`, indexedImages);
                    // Keep the progress bar visible for 2 seconds after completion
                    const completedProgress = useImageStore.getState().enrichmentProgress;
                    setTimeout(() => {
                        if (useImageStore.getState().enrichmentProgress === completedProgress) {
                            setEnrichmentProgress(null);
                        }
                    }, 2000);
                    logIndexingPerf('load-directory:phase-b-followup', {
                        directoryId: directory.id,
                        indexedImages: indexedImages.length,
                        totalElapsedMs: toFixedMs(performance.now() - loadStart),
                    });
                };

                if (isScopedRefresh || options.awaitEnrichment) {
                    try {
                        const phaseBStart = performance.now();
                        await phaseB;
                        logIndexingPerf('load-directory:phase-b-complete', {
                            directoryId: directory.id,
                            scopedRefresh: isScopedRefresh,
                            durationMs: toFixedMs(performance.now() - phaseBStart),
                        });
                        if (shouldApplyScopedCacheDelta && getIsElectron()) {
                            const deltaStart = performance.now();
                            await cacheManager.applyChunkedCacheDelta(
                                directory.path,
                                directory.name,
                                Array.from(scopedCacheUpsertsById.values()),
                                [...diff.deletedFileIds, ...changedIds],
                                [],
                                shouldScanSubfolders
                            );
                            logIndexingPerf('load-directory:scoped-cache-delta', {
                                directoryId: directory.id,
                                upserts: scopedCacheUpsertsById.size,
                                removed: diff.deletedFileIds.length + changedIds.length,
                                durationMs: toFixedMs(performance.now() - deltaStart),
                            });
                        }
                        handlePhaseBComplete();
                    } catch (err) {
                        releaseThumbnailPause();
                        console.error('Directory enrichment failed', err);
                        setEnrichmentProgress(null);
                        throw err;
                    }

                    if (!shouldCancelIndexing(suppressIndexingState)) {
                        await finalizeDirectoryLoad(directory, { suppressIndexingState, suppressSuccessMessage });
                    }
                } else {
                    const phaseBStart = performance.now();
                    phaseB
                        .then(() => {
                            logIndexingPerf('load-directory:phase-b-complete', {
                                directoryId: directory.id,
                                scopedRefresh: false,
                                durationMs: toFixedMs(performance.now() - phaseBStart),
                            });
                            handlePhaseBComplete();
                        })
                        .catch(err => {
                            releaseThumbnailPause();
                            console.error('Phase B enrichment failed', err);
                            // Keep error visible for 2 seconds
                            setTimeout(() => setEnrichmentProgress(null), 2000);
                        });

                    if (!shouldCancelIndexing(suppressIndexingState)) {
                        finalizeDirectoryLoad(directory, { suppressIndexingState, suppressSuccessMessage });
                    }
                }
            } else {
                releaseThumbnailPause();
                if (shouldHydratePreloadedImages && preloadedImages.length > 0) {
                    const preloadStart = performance.now();
                    addImages(preloadedImages);
                    scheduleDirectoryThumbnailWarmup(`directory:${directory.id}:preloaded`, preloadedImages);
                    setDirectoryProgress(directory.id, {
                        current: preloadedImages.length,
                        total: preloadedImages.length,
                    });
                    logIndexingPerf('load-directory:add-preloaded-only', {
                        directoryId: directory.id,
                        images: preloadedImages.length,
                        durationMs: toFixedMs(performance.now() - preloadStart),
                    });
                }
                finalizeDirectoryLoad(directory, { suppressIndexingState, suppressSuccessMessage });
            }

        } catch (err) {
            releaseThumbnailPause();
            if (!(err instanceof DOMException && err.name === 'AbortError')) {
                console.error(err);
                if (!suppressErrorMessage) {
                    setError(folderText('libraryFolders.loadFailed', { name: directory.name }));
                }
            }
            setDirectoryProgress(directory.id, null);
            if (suppressIndexingState) {
                setDirectoryRefreshing(directory.id, false);
                setProgress(null);
            } else {
                setLoading(false);
                setIndexingState('idle');
                setProgress(null);
            }
        }
    }, [addImages, mergeImages, provenanceIdentityForPath, removeImages, clearImages, setLoading, setProgress, setError, setSuccess, setDirectoryRefreshing, finalizeDirectoryLoad, scheduleDirectoryThumbnailWarmup, setDirectoryProgress]);


    // Helper function to detect if a path is a root disk
    const isRootDisk = (path: string): boolean => {
        // Windows root: C:\, D:\, E:\, etc.
        if (/^[A-Z]:\\?$/i.test(path)) return true;
        
        // Unix/Linux root: /
        if (path === '/' || path === '') return true;
        
        // macOS volumes: /Volumes, /System, /Library, /Users at root level
        if (/^\/(Volumes|System|Library|Users|Applications)$/i.test(path)) return true;
        
        return false;
    };

    // Show confirmation dialog for root disk scanning
    const confirmRootDiskScan = async (path: string): Promise<boolean> => {
        return window.confirm(folderText('libraryFolders.rootDiskWarning', { path }));
    };

    const handleSelectFolder = useCallback(async () => {
        try {
            let handle: FileSystemDirectoryHandle;
            let path: string;
            let name: string;

            if (getIsElectron()) {
                const electronAPI = window.electronAPI;
                if (!electronAPI) {
                    throw new Error('Electron API is unavailable.');
                }
                const result = await electronAPI.showDirectoryDialog();
                if (result.canceled || !result.path) return;
                path = result.path;
                name = result.name || 'Selected Folder';
                handle = { name, kind: 'directory' } as any;
            } else {
                handle = await window.showDirectoryPicker();
                path = handle.name; // Path is just the name in the browser version for simplicity
                name = handle.name;
            }

            // Check if user is trying to scan a root disk
            if (isRootDisk(path)) {
                const confirmed = await confirmRootDiskScan(path);
                if (!confirmed) {
                    return; // User cancelled the dangerous operation
                }
            }

            const directoryId = path; // Use path as a unique ID
            const { directories } = useImageStore.getState();
            const existingDirectory = directories.find(directory =>
                areFilesystemPathsEqual(directory.path, path)
            );

            if (existingDirectory && !existingDirectory.transient) {
                setError(folderText('libraryFolders.alreadyLoaded', { name }));
                return;
            }

            const globalAutoWatch = useSettingsStore.getState().globalAutoWatch;
            const newDirectory: Directory = existingDirectory
                ? {
                    ...existingDirectory,
                    name,
                    handle,
                    autoWatch: globalAutoWatch,
                    transient: false,
                }
                : { id: directoryId, path, name, handle, autoWatch: globalAutoWatch };

            // Add to store first
            if (existingDirectory) {
                useImageStore.setState(state => ({
                    directories: state.directories.map(directory =>
                        directory.id === existingDirectory.id ? newDirectory : directory
                    ),
                }));
            } else {
                addDirectory(newDirectory);
            }

            // Persist the *new* state after adding
            const updatedDirectories = useImageStore.getState().directories;
            if (getIsElectron()) {
                localStorage.setItem(
                    'image-metahub-directories',
                    JSON.stringify(updatedDirectories.filter(d => !d.transient).map(d => d.path))
                );
            }

            // Now load the content of the new directory
            await loadDirectory(newDirectory, false);

            // Start watcher if autoWatch is enabled
            if (getIsElectron() && newDirectory.autoWatch) {
                try {
                    const result = await window.electronAPI?.startWatchingDirectory({
                        directoryId: newDirectory.id,
                        dirPath: newDirectory.path
                    });
                    if (result && !result.success) {
                        console.error(`Failed to start auto-watch: ${result.error}`);
                    }
                } catch (err) {
                    console.error('Error starting auto-watch:', err);
                }
            }

        } catch (err) {
            if (!(err instanceof DOMException && err.name === 'AbortError')) {
                console.error(err);
                setError(folderText('libraryFolders.selectFailed'));
            }
        }
    }, [loadDirectory, addDirectory, setError]);

    const handleUpdateFolder = useCallback(async (directoryId: string, subPath?: string) => {
        const directory = useImageStore.getState().directories.find(d => d.id === directoryId);
        if (!directory) {
            setError(folderText('libraryFolders.updateMissing'));
            return;
        }
        await loadDirectory(directory, true, subPath);
    }, [loadDirectory, setError]);
    
    const handleLoadFromStorage = useCallback(async (rebuildLibraryCache = false) => {
        setLoading(true);
        if (getIsElectron()) {
            const storedPaths = localStorage.getItem('image-metahub-directories');
            if (storedPaths) {
                try {
                    setLineageRebuildSuspended(true);
                    const paths = JSON.parse(storedPaths);
                    if (paths.length === 0) {
                        setLineageRebuildSuspended(false);
                        setLoading(false);
                        return;
                    }

                    const currentState = useImageStore.getState();
                    const storedPathsAlreadyLoaded = paths.every((path: string) =>
                        currentState.directories.some(directory => directory.path === path)
                    );
                    const hasHydratedStoredImages = currentState.images.some(image =>
                        currentState.directories.some(directory =>
                            paths.includes(directory.path) && directory.id === image.directoryId
                        )
                    );

                    if (storedPathsAlreadyLoaded && hasHydratedStoredImages) {
                        const allPaths = currentState.directories.map(directory => directory.path);
                        await window.electronAPI?.updateAllowedPaths(allPaths);
                        return;
                    }

                    // Use global auto-watch setting for all directories
                    const globalAutoWatch = useSettingsStore.getState().globalAutoWatch;

                    // First, add all directories to the store without loading.
                    for (const path of paths) {
                        const name = path.split(/\/|\\/).pop() || 'Loaded Folder';
                        const handle = { name, kind: 'directory' } as any;
                        const directoryId = path;

                        // All directories use the global auto-watch setting
                        const newDirectory: Directory = { id: directoryId, path, name, handle, autoWatch: globalAutoWatch };
                        addDirectory(newDirectory);
                    }
                    
                    // Then, load them all sequentially to avoid overwhelming the system.
                    const directoriesToLoad = useImageStore.getState().directories;
                    const startupVerificationMode = useSettingsStore.getState().startupVerificationMode;

                    if (rebuildLibraryCache) {
                        await window.electronAPI?.updateAllowedPaths(directoriesToLoad.map(dir => dir.path));
                        for (const dir of directoriesToLoad) {
                            await loadDirectory(dir, true, undefined, {
                                awaitEnrichment: true,
                                hydrateCachedImages: true,
                                suppressSuccessMessage: true,
                            });
                            setEnrichmentProgress(null);
                        }
                        setLineageRebuildSuspended(false);
                        scheduleLineageRebuild(1200);
                        return;
                    }

                    const repairDirectories: Directory[] = [];
                    const hydrateInBackground = async () => {
                        // Update allowed paths BEFORE loading from cache to avoid security violations
                        const allPaths = useImageStore.getState().directories.map(d => d.path);
                        await window.electronAPI?.updateAllowedPaths(allPaths);

                        for (const dir of directoriesToLoad) {
                            if (await loadDirectoryFromCache(dir)) repairDirectories.push(dir);
                            recomputeDerivedState();
                        }

                    };

                    await hydrateInBackground();

                    setLineageRebuildSuspended(false);
                    const hydratedLineageSnapshot = await hydratePersistedLineageSnapshot();
                    if (!hydratedLineageSnapshot) {
                        scheduleLineageRebuild(1200);
                    }

                    // Recovery resumes unfinished explicit indexing even when normal
                    // startup verification is off. Use the checkpointed writer path.
                    const recovery = await resumeRecoveredEnrichment({
                        consumeRecovery: window.electronAPI?.consumeRendererRecovery,
                        directories: directoriesToLoad,
                        getImages: () => useImageStore.getState().images,
                        resume: (dir) => loadDirectory(dir, true, undefined, {
                            suppressSuccessMessage: true,
                            awaitEnrichment: true,
                        }),
                    });
                    const verificationDirectories = directoriesToLoad.filter(dir => !recovery.resumed.has(dir.id));
                    if (recovery.resumed.size > 0) {
                        // Do not keep the startup hydration screen open during Phase B.
                        // Other verification waits so directory jobs remain serial.
                        void recovery.completion.then(() => {
                            if (startupVerificationMode === 'strict') {
                                scheduleIdleReconcile(verificationDirectories, 0);
                            } else if (startupVerificationMode === 'idle') {
                                scheduleIdleReconcile(verificationDirectories);
                            }
                        }).catch(recoveryError => {
                            console.error('Recovery enrichment failed', recoveryError);
                            setError(folderText('libraryFolders.resumeFailed'));
                        });
                        return;
                    }
                    if (startupVerificationMode === 'strict') {
                        scheduleIdleReconcile(verificationDirectories, 0);
                    } else if (startupVerificationMode === 'idle') {
                        scheduleIdleReconcile(verificationDirectories);
                    } else if (repairDirectories.length) {
                        scheduleIdleReconcile(repairDirectories);
                    }

                    return;
                } catch (e) {
                    error("Error loading from storage", e);
                    setError(folderText('libraryFolders.restoreFailed'));
                } finally {
                    setLineageRebuildSuspended(false);
                    setProgress(null);
                    setLoading(false);
                }
            } else {
                 setLineageRebuildSuspended(false);
                 setLoading(false);
            }
        } else {
            console.warn('Loading from storage is only supported in Electron.');
            setLineageRebuildSuspended(false);
            setLoading(false);
        }
    }, [addDirectory, hydratePersistedLineageSnapshot, loadDirectoryFromCache, loadDirectory, recomputeDerivedState, scheduleIdleReconcile, scheduleLineageRebuild, setEnrichmentProgress, setLineageRebuildSuspended, setLoading, setError]);

    const handleRemoveDirectory = useCallback(async (directoryId: string) => {
        const { removeDirectory: removeDirectoryFromStore } = useImageStore.getState();
        useLibraryActivityStore.getState().removeDirectory(directoryId);
        
        // Remove from store (this removes images from view and updates localStorage)
        // NOTE: We intentionally DO NOT clear the cache here!
        // This allows users to temporarily hide folders without losing the expensive indexing work
        // The cache will be reused when the folder is added back
        removeDirectoryFromStore(directoryId);

        // Update allowed paths
        if (getIsElectron()) {
            const updatedDirectories = useImageStore.getState().directories;
            const allPaths = updatedDirectories.map(d => d.path);
            await window.electronAPI?.updateAllowedPaths(allPaths);
        }
    }, []);

    const indexWatchedFiles = useCallback(async (
        directory: Directory,
        files: WatchedFile[]
    ) => {
        let showProgress = false;
        try {
            await waitForDirectoryActivityToSettle(directory.id);
            if (!useImageStore.getState().directories.some(entry => entry.id === directory.id && entry.autoWatch)) return;
            const shouldScanSubfolders = useImageStore.getState().scanSubfolders;
            const normalizedFiles = files.map(file => {
                const relativePath = toRelativeWatchPath(file.path, directory.path);
                const normalizedName = relativePath || file.name;
                const normalizedType = file.type && file.type.includes('/') ? file.type : undefined;
                return { ...file, relativePath, normalizedName, normalizedType };
            });
            // Filtrar arquivos que j├í existem
            const images = useImageStore.getState().images;
            // Performance optimization: Avoid intermediate array allocation
            const existingImages = new Map<string, IndexedImage>();
            for (let i = 0; i < images.length; i++) {
                existingImages.set(images[i].id, images[i]);
            }
            const getWatchedImageId = (file: { relativePath?: string; normalizedName: string }) =>
                `${directory.id}::${file.relativePath || file.normalizedName}`;
            const newFiles = normalizedFiles.filter(file => {
                const imageId = getWatchedImageId(file);
                return shouldIndexWatchedFile(existingImages.get(imageId), file);
            });
            const forceReindexExistingIds = new Set(
                newFiles
                    .filter(file => file.forceReindex === true && existingImages.has(getWatchedImageId(file)))
                    .map(getWatchedImageId)
            );

            if (newFiles.length === 0) {
                return; // Todos os arquivos j├í foram indexados
            }

            // Obter configura├º├úo de concorr├¬ncia
            const indexingConcurrency = useSettingsStore.getState().indexingConcurrency ?? 4;

            // Criar mock handles para os arquivos (necess├írio para processFiles)
            // Inclu├¡mos _filePath para que o Electron possa ler os arquivos via IPC batch
            showProgress = true;
            setDirectoryProgress(directory.id, { current: 0, total: newFiles.length, source: 'watcher' });
            const fileEntries = newFiles.map(file => ({
                handle: createElectronFileHandle(file.normalizedName, file.path) as any,
                path: file.relativePath || file.normalizedName,
                lastModified: file.lastModified,
                contentModifiedMs: file.contentModifiedMs ?? file.lastModified,
                size: file.size,
                type: file.normalizedType,
                birthtimeMs: normalizeBirthtimeMs(file.lastModified)
            }));

            // Criar file stats map
            const fileStatsMap = new Map(
                newFiles.map(f => [f.relativePath || f.normalizedName, {
                    size: f.size,
                    type: f.normalizedType,
                    birthtimeMs: normalizeBirthtimeMs(f.lastModified),
                    contentModifiedMs: f.contentModifiedMs ?? f.lastModified,
                }])
            );

            const enrichedForCache: IndexedImage[] = [];
            const refreshedForCache: IndexedImage[] = [];

            // Callback para processar batches de imagens
            const handleBatchProcessed = (batch: IndexedImage[]) => {
                if (isCacheDebugEnabled()) {
                    console.log('[auto-watch] Phase A processed', batch.length, 'images (not adding yet, waiting for Phase B)');
                }
            };

            // Processar novos arquivos usando o pipeline existente
            const { phaseB } = await processFiles(
                fileEntries,
                () => {}, // setProgress - silent
                handleBatchProcessed,
                directory.id,
                directory.name,
                false, // scanSubfolders
                () => {}, // onDeletion
                undefined, // abortSignal
                undefined, // waitWhilePaused
                {
                    concurrency: indexingConcurrency,
                    fileStats: fileStatsMap,
                    asyncHeadReads: true,
                    onEnrichmentProgress: (progress) => {
                        if (progress) setDirectoryProgress(directory.id, {
                            current: progress.processed,
                            total: progress.total,
                            source: 'watcher',
                        });
                    },
                    onEnrichmentBatch: (enrichedBatch) => {
                        // Phase B: Enriquecimento completo - adicionar as imagens agora
                        if (isCacheDebugEnabled()) {
                            console.log('[auto-watch] Phase B enriched', enrichedBatch.length, 'images - adding to store');
                        }
                        const refreshedBatch = enrichedBatch.filter(image => forceReindexExistingIds.has(image.id));
                        const newBatch = enrichedBatch.filter(image => !forceReindexExistingIds.has(image.id));
                        const addStart = performance.now();
                        if (newBatch.length > 0) {
                            // addImages coalesces into a single _updateState via its own
                            // ~100ms flush timer — no need to force an immediate flush here,
                            // which used to pay a full _updateState per enrichment batch.
                            addImages(newBatch);
                            enrichedForCache.push(...newBatch);
                        }
                        if (refreshedBatch.length > 0) {
                            mergeImages(refreshedBatch);
                            refreshedForCache.push(...refreshedBatch);
                        }
                        const addDurationMs = performance.now() - addStart;
                        traceCacheDebug('loader:autoWatch:enrichmentBatchQueued', () => ({
                            directoryId: directory.id,
                            batchCount: enrichedBatch.length,
                            details: {
                                addDurationMs: Number(addDurationMs.toFixed(2)),
                            },
                            snapshot: createCacheDebugSnapshot(useImageStore.getState()),
                        }));
                    },
                }
            );

            // Aguardar Phase B completar
            await phaseB;

            useImageStore.getState().flushPendingImages();
            if (getIsElectron() && (enrichedForCache.length > 0 || refreshedForCache.length > 0)) {
                try {
                    const fallbackToFullDelta = async (imagesToUpsert: IndexedImage[]) => {
                        const directoryImages = useImageStore.getState().images.filter(
                            image => image.directoryId === directory.id
                        );
                        await cacheManager.applyChunkedCacheDelta(
                            directory.path,
                            directory.name,
                            imagesToUpsert,
                            [],
                            [],
                            shouldScanSubfolders,
                            { fallbackImages: directoryImages }
                        );
                    };

                    // Existing entries: patch only the chunk(s) that hold them.
                    if (refreshedForCache.length > 0) {
                        const patched = await cacheManager.patchCachedImages(
                            directory.path,
                            directory.name,
                            refreshedForCache,
                            shouldScanSubfolders
                        );
                        if (!patched) {
                            await fallbackToFullDelta(refreshedForCache);
                        }
                    }

                    // New entries: append to the last chunk / new chunks instead of
                    // rewriting the whole directory cache. If there's no cache yet,
                    // appendToCache falls back to a full cacheData write — pass the
                    // full in-memory directory image list so that fallback doesn't
                    // regress to a cache containing only this batch's new files.
                    // Computed lazily: appendToCache only needs this when it hits the
                    // no-cache-yet branch, which isn't the common case once a
                    // directory's cache already exists.
                    if (enrichedForCache.length > 0) {
                        await cacheManager.appendToCache(
                            directory.path,
                            directory.name,
                            enrichedForCache,
                            shouldScanSubfolders,
                            {
                                getFallbackImages: () => useImageStore.getState().images.filter(
                                    image => image.directoryId === directory.id
                                ),
                            }
                        );
                    }
                } catch (err) {
                    console.error('Failed to upsert auto-watch cache entries:', err);
                    if (useImageStore.getState().directories.some(entry => entry.id === directory.id)) {
                        useLibraryActivityStore.getState().recordFailure(directory.id, err);
                    }
                }
            }

        } catch (error) {
            console.error('Error processing watched files:', error);
            if (useImageStore.getState().directories.some(entry => entry.id === directory.id)) {
                useLibraryActivityStore.getState().recordFailure(directory.id, error);
            }
        } finally {
            if (showProgress) setDirectoryProgress(directory.id, null);
        }
    }, [addImages, mergeImages, setDirectoryProgress]);

    const processNewWatchedFiles = useCallback((directory: Directory, files: WatchedFile[]) => {
        return enqueueWatchedFileJob(watchedFileJobsRef.current, directory.id, () => indexWatchedFiles(directory, files));
    }, [indexWatchedFiles]);

    return {
        handleSelectFolder,
        handleUpdateFolder,
        handleLoadFromStorage,
        handleRemoveDirectory,
        loadDirectory,
        loadDirectoryFromCache,
        processNewWatchedFiles,
        retryDirectoryActivity,
        cancelIndexing: () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        }
    };
}

export { getFileHandles };
