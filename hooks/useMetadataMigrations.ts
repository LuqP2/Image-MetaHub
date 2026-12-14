import { useCallback, useEffect, useRef, useState } from 'react';
import cacheManager from '../services/cacheManager';
import { reparseIndexedImage } from '../services/fileIndexer';
import { getMetadataMigrationTarget, isForegroundMetadataReparseActive, metadataMigrations } from '../services/metadataMigrations';
import { useImageStore } from '../store/useImageStore';
import type { Directory, IndexedImage } from '../types';
import { PARSER_VERSION } from '../utils/parserVersion.js';

const storageKey = 'image-metahub-metadata-migrations-v1';
const retryDelays = [60_000, 15 * 60_000];
const maxAttempts = retryDelays.length + 1;
const latestRule = Math.max(0, ...metadataMigrations.filter(rule => rule.revision <= PARSER_VERSION).map(rule => rule.revision));

type Attempt = { count: number; nextAt: number; fingerprint: string };
type DirectoryCheckpoint = { through: number; attempts: Record<string, Attempt> };
type Checkpoint = { cancelled: boolean; directories: Record<string, DirectoryCheckpoint> };
type Progress = { total: number; processed: number; failed: number; cancelled: boolean };
type Candidate = { image: IndexedImage; directory: Directory; checkpoint: DirectoryCheckpoint; fingerprint: string };

function loadCheckpoint(): Checkpoint {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Checkpoint | null;
    if (data?.directories && typeof data.cancelled === 'boolean') return data;
  } catch { /* An invalid checkpoint is equivalent to a new queue. */ }
  return { cancelled: false, directories: {} };
}

function storeCheckpoint(data: Checkpoint) {
  localStorage.setItem(storageKey, JSON.stringify(data));
}

const modified = (entry: { contentModifiedMs?: number; lastModified: number }) => entry.contentModifiedMs ?? entry.lastModified;

type Completed = { source: IndexedImage; update: IndexedImage };

function isSameMetadata(current: IndexedImage | undefined, source: IndexedImage): current is IndexedImage {
  return Boolean(current && modified(current) === modified(source) && current.metadata === source.metadata
    && current.metadataParserRevision === source.metadataParserRevision);
}

async function migrate(candidate: Candidate, recursive: boolean, stopped: () => boolean): Promise<Completed | null> {
  const { image, directory } = candidate;
  const api = window.electronAPI;
  if (!api) return null;
  const stillCurrent = () => {
    const state = useImageStore.getState();
    if (state.scanSubfolders !== recursive || !state.directories.some(value => value.id === directory.id && value.path === directory.path)) return undefined;
    const current = state.images.find(value => value.id === image.id && value.directoryId === directory.id);
    return isSameMetadata(current, image) ? current : undefined;
  };
  if (!stillCurrent() || stopped()) return null;
  const relativePath = image.id.startsWith(`${directory.id}::`) ? image.id.slice(directory.id.length + 2) : image.name;
  const joined = await api.joinPaths(directory.path, relativePath);
  if (!joined.success || !joined.path) throw new Error('Migration could not resolve the file path');
  const path = joined.path;
  const before = await api.getFileStats(path);
  if (!before.success || !before.stats || typeof before.stats.mtimeMs !== 'number') throw new Error('Migration could not read file stats');
  if (image.contentModifiedMs !== undefined && before.stats.mtimeMs !== image.contentModifiedMs) return null;
  if (stopped() || !stillCurrent()) return null;

  const parsed = await reparseIndexedImage(image, directory.path, { compactRawMetadata: true });
  if (stopped() || !stillCurrent()) return null;
  if (!parsed?.metadata?.normalizedMetadata) throw new Error('Migration returned no normalized metadata');
  const update: IndexedImage = {
    ...image,
    metadata: parsed.metadata,
    metadataString: parsed.metadataString,
    metadataParserRevision: parsed.metadataParserRevision,
    models: parsed.models,
    loras: parsed.loras,
    sampler: parsed.sampler,
    scheduler: parsed.scheduler,
    board: parsed.board,
    prompt: parsed.prompt,
    negativePrompt: parsed.negativePrompt,
    cfgScale: parsed.cfgScale,
    steps: parsed.steps,
    seed: parsed.seed,
    dimensions: parsed.dimensions,
    workflowNodes: parsed.workflowNodes,
    enrichmentState: 'enriched',
    _metadataTruncated: parsed._metadataTruncated,
  };
  const committed = await cacheManager.patchMigratedMetadata(directory.path, directory.name, recursive, update, async (entry, legacyRevision) => {
    if (stopped() || !stillCurrent() || modified(entry) !== modified(image)
      || (entry.metadataParserRevision ?? legacyRevision) !== (image.metadataParserRevision ?? 0)) return false;
    const now = await api.getFileStats(path);
    if (!now.success || !now.stats) throw new Error('Migration could not verify file stats');
    return !stopped() && Boolean(stillCurrent()) && now.stats.mtimeMs === before.stats.mtimeMs && now.stats.size === before.stats.size;
  });
  return committed ? { source: image, update } : null;
}

export function useMetadataMigrations(enabled: boolean) {
  const directories = useImageStore(state => state.directories);
  const recursive = useImageStore(state => state.scanSubfolders);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [cancelled, setCancelled] = useState(() => enabled && loadCheckpoint().cancelled);
  const cancellation = useRef(false);
  const previousRun = useRef(Promise.resolve());

  const changeCancellation = useCallback((value: boolean) => {
    cancellation.current = value;
    try {
      const data = loadCheckpoint();
      data.cancelled = value;
      storeCheckpoint(data);
    } catch (error) { console.error('Could not save metadata migration controls', error); }
    setCancelled(value);
    setProgress(current => current && { ...current, cancelled: value });
  }, []);

  useEffect(() => {
    if (!enabled || !window.electronAPI || latestRule === 0 || directories.length === 0) {
      setProgress(null);
      return;
    }
    let disposed = false;
    let inputAt = performance.now();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let wake: (() => void) | undefined;
    const stopped = () => disposed || cancellation.current;
    const markActivity = () => { inputAt = performance.now(); };
    const events = ['pointerdown', 'wheel', 'keydown', 'touchstart'];
    for (const event of events) window.addEventListener(event, markActivity, { passive: true, capture: true });
    const wait = (ms: number) => new Promise<void>(resolve => {
      wake = resolve;
      timeout = setTimeout(resolve, ms);
    });
    const waitForAvailability = async () => {
      while (!stopped()) {
        const state = useImageStore.getState();
        if (performance.now() - inputAt >= 1_000 && !state.isLoading && !state.isLibraryQueryPending
          && state.indexingState !== 'indexing' && state.indexingState !== 'paused'
          && state.refreshingDirectories.size === 0 && !state.enrichmentProgress && !isForegroundMetadataReparseActive()
          && !Object.values(state.directoryProgress).some(value => value.source === 'watcher')) return true;
        await wait(250);
      }
      return false;
    };

    const run = async () => {
      const data = loadCheckpoint();
      cancellation.current = data.cancelled;
      if (!disposed && cancelled !== data.cancelled) {
        setCancelled(data.cancelled);
        if (data.cancelled) return;
      }
      const save = () => {
        data.cancelled = cancellation.current;
        storeCheckpoint(data);
      };
      if (stopped()) {
        if (!disposed) setProgress(current => current ? { ...current, cancelled: true } : { total: 0, processed: 0, failed: 0, cancelled: true });
        return;
      }

      const byId = new Map(directories.flatMap(directory => {
        const key = JSON.stringify([directory.path, recursive]);
        const checkpoint = data.directories[key] ??= { through: 0, attempts: {} };
        return checkpoint.through >= latestRule ? [] : [[directory.id, { directory, checkpoint }] as const];
      }));
      if (byId.size === 0 || !await waitForAvailability()) return;
      const images = useImageStore.getState().images;
      const pending: Candidate[] = [];
      const evaluatedScopes = new Set<DirectoryCheckpoint>();
      for (let i = 0; i < images.length; i++) {
        if (i % 128 === 0) {
          await wait(0);
          if (!await waitForAvailability()) return;
        }
        const image = images[i];
        const scope = byId.get(image.directoryId ?? '');
        if (!scope) continue;
        if ((image.metadataParserRevision ?? 0) >= latestRule || image.enrichmentState === 'catalog') continue;
        evaluatedScopes.add(scope.checkpoint);
        const target = getMetadataMigrationTarget(image);
        if (target <= scope.checkpoint.through) continue;
        const fingerprint = JSON.stringify([target, modified(image), image.fileSize, image.revisionId]);
        pending.push({ ...scope, image, fingerprint });
      }

      let processed = 0;
      let failed = 0;
      const total = pending.length;
      let queuedUpdates: Completed[] = [];
      let lastPublish = performance.now();
      const publish = () => {
        if (queuedUpdates.length > 0) {
          const state = useImageStore.getState();
          const currentById = new Map(state.images.map(image => [image.id, image]));
          const updates = queuedUpdates.flatMap(({ source, update }) => {
            const current = currentById.get(source.id);
            if (!isSameMetadata(current, source)) return [];
            const { handle, thumbnailStatus, thumbnailHandle, thumbnailUrl, thumbnailError, tags, rating, isFavorite } = current;
            return [{ ...current, ...update, handle, thumbnailStatus, thumbnailHandle, thumbnailUrl, thumbnailError, tags, rating, isFavorite }];
          });
          if (state.scanSubfolders === recursive && updates.length > 0) {
            state.mergeImages(updates);
            const changedDirectories = new Set(updates.map(image => image.directoryId));
            for (const directory of directories) {
              if (!changedDirectories.has(directory.id)) continue;
              const cacheId = `${directory.path}-${recursive ? 'recursive' : 'flat'}`;
              void window.electronAPI?.getJsonCacheData?.(cacheId).then(result => {
                const state = useImageStore.getState();
                const saved = result.success && result.data;
                if (!saved || state.scanSubfolders !== recursive || !state.directories.some(value => value.id === directory.id)) return;
                state.setLineageDirectorySignature(directory.id, {
                  directoryId: directory.id, path: directory.path, imageCount: saved.imageCount, lastScan: saved.lastScan,
                });
              }).catch(error => console.warn('Could not refresh lineage after metadata migration', error));
            }
          }
          queuedUpdates = [];
          lastPublish = performance.now();
        }
      };
      try {
        while (pending.length > 0 && await waitForAvailability()) {
          setProgress({ processed, failed, total, cancelled: false });
          const now = Date.now();
          let nextAt = Infinity;
          const readyIndex = pending.findIndex(({ checkpoint, image, fingerprint }) => {
            const prior = checkpoint.attempts[image.id];
            if (!prior || prior.fingerprint !== fingerprint || prior.count >= maxAttempts || prior.nextAt <= now) return true;
            nextAt = Math.min(nextAt, prior.nextAt);
            return false;
          });
          if (readyIndex < 0) {
            publish();
            await wait(Math.max(1, nextAt - now));
            continue;
          }

          const [candidate] = pending.splice(readyIndex, 1);
          const { checkpoint, image, fingerprint } = candidate;
          const saved = checkpoint.attempts[image.id];
          const prior = saved?.fingerprint === fingerprint ? saved : undefined;
          if (prior && prior.count >= maxAttempts) {
            processed++;
            failed++;
            continue;
          }
          const count = (prior?.count ?? 0) + 1;
          checkpoint.attempts[image.id] = { count, fingerprint, nextAt: now + (retryDelays[count - 1] ?? 0) };
          save(); // Reserve before I/O so a repeatable crash also respects the limit.
          try {
            const result = await migrate(candidate, recursive, stopped);
            if (result) queuedUpdates.push(result);
            if (!result && stopped() && prior) checkpoint.attempts[image.id] = prior;
            else delete checkpoint.attempts[image.id];
            processed++;
          } catch (error) {
            console.warn('Selective metadata migration failed', error);
            if (stopped()) {
              if (prior) checkpoint.attempts[image.id] = prior;
              else delete checkpoint.attempts[image.id];
            } else if (count < maxAttempts) {
              checkpoint.attempts[image.id].nextAt = Date.now() + retryDelays[count - 1];
              pending.push(candidate);
            } else {
              processed++;
              failed++;
            }
          }
          save();
          if (queuedUpdates.length >= 32 || performance.now() - lastPublish >= 3_000) publish();
          await wait(75);
        }
        if (!stopped() && pending.length === 0) {
          for (const checkpoint of evaluatedScopes) checkpoint.through = latestRule;
          if (evaluatedScopes.size > 0) save();
          setProgress(failed ? { processed, failed, total, cancelled: false } : null);
        }
      } finally {
        publish();
      }
    };

    previousRun.current = previousRun.current.then(() => disposed ? undefined : run()).catch(error => {
      console.error('Could not run selective metadata migrations', error);
      if (!disposed) setProgress(null);
    });
    return () => {
      disposed = true;
      clearTimeout(timeout);
      wake?.();
      for (const event of events) window.removeEventListener(event, markActivity, true);
    };
  }, [enabled, directories, recursive, cancelled]);

  return { progress, cancel: () => changeCancellation(true), resume: () => changeCancellation(false) };
}
