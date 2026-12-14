import { useTranslation, type MessageKey } from '../i18n/useTranslation';
import React, { useState, useEffect, FC, useCallback, useMemo, useRef } from 'react';
import { X, Repeat, ArrowLeft, Play, Pause, Link2, CircleDashed } from 'lucide-react';
import { useImageStore } from '../store/useImageStore';
import { BaseMetadata, ComparisonAdvancedSettings, ComparisonLayoutMode, ComparisonModalProps, IndexedImage, ZoomState, ComparisonViewMode } from '../types';
import { useComparisonField, useComparisonUIStore } from '../store/useComparisonUIStore';
import ComparisonPane from './ComparisonPane';
import ComparisonMetadataPanel from './ComparisonMetadataPanel';
import ComparisonOverlayView from './ComparisonOverlayView';
import { getFieldLabel, getMetadataDifferences } from '../utils/metadataComparison';
import { isAudioFileName, isModel3DFileName, isVideoFileName } from '../utils/mediaTypes.js';
import { sameModel3DCamera, relativeModel3DCamera, type Model3DCameraState } from '../services/model3DCamera';
import { getComparisonDirectories } from '../services/comparisonDirectories';
import { VisualComparisonMetrics } from '../utils/visualComparison';
import { useComparisonVideoPlayback } from '../hooks/useComparisonVideoPlayback';
import { stepVideoFrameFromKey } from '../hooks/useVideoScrub';
import { isTypingElement } from '../utils/hotkeyUtils';
import { VideoScrubWheel } from './VideoScrubWheel';

export const getComparisonMetadataReference = (
  comparisonImages: IndexedImage[],
  index: number,
  metadataReference: BaseMetadata | null,
): BaseMetadata | null => {
  if (comparisonImages.length === 2) {
    const counterpartIndex = index === 0 ? 1 : 0;
    return comparisonImages[counterpartIndex]?.metadata?.normalizedMetadata ?? null;
  }

  return index === 0 ? null : metadataReference;
};

const metadataLabels: Readonly<Record<string, MessageKey>> = {
  prompt: 'libraryGallery.prompt',
  negativePrompt: 'libraryGallery.negativePrompt',
  model: 'libraryGallery.model',
  models: 'libraryGallery.models',
  loras: 'comparison.loras',
  cfg_scale: 'comparison.cfgScale',
  clip_skip: 'comparison.clipSkip',
  seed: 'libraryGallery.seed',
  steps: 'libraryGallery.steps',
  sampler: 'librarySearch.sampler',
  scheduler: 'librarySearch.scheduler',
  width: 'comparison.width',
  height: 'comparison.height',
  generator: 'comparison.generator',
  version: 'comparison.version',
  module: 'comparison.module',
  notes: 'comparison.notes',
  tags: 'comparison.tags',
};

export const ComparisonSurface: FC<ComparisonModalProps & { onGenerate?: (request: import('../services/comparisonContracts').ComparisonGenerateRequest) => Promise<void>; onDetach?: () => void; onReturn?: () => void; onSwap?: () => void; onRemove?: (index: number) => void }> = ({ isOpen, onClose, onDetach, onReturn, onSwap, onRemove, onGenerate }) => {
  const { t } = useTranslation();
  const comparisonImages = useImageStore((state) => state.comparisonImages);
  const directories = useImageStore((state) => state.directories);
  const swapComparisonImages = useImageStore((state) => state.swapComparisonImages);
  const removeImageFromComparison = useImageStore((state) => state.removeImageFromComparison);

  const [syncEnabled, setSyncEnabled] = useComparisonField('syncEnabled');
  const [sharedZoom, setSharedZoom] = useComparisonField('sharedZoom');
  const [isMetadataExpanded, setIsMetadataExpanded] = useComparisonField('isMetadataExpanded');
  const [viewMode, setViewMode] = useComparisonField('viewMode');
  const [layoutMode, setLayoutMode] = useComparisonField('layoutMode');
  const [metadataViewMode, setMetadataViewMode] = useComparisonField('metadataViewMode');
  const [activeMetadataIndex, setActiveMetadataIndex] = useComparisonField('activeMetadataIndex');
  const [visualMetrics, setVisualMetrics] = useState<VisualComparisonMetrics | null>(null);
  const [highlightDeltaRegion, setHighlightDeltaRegion] = useState(false);
  const [advancedSettings, setAdvancedSettings] = useComparisonField('advancedSettings');

  const metadataScrollRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const isSyncingMetadataScroll = useRef(false);
  const [syncVideoEnabled, setSyncVideoEnabled] = useComparisonField('syncVideoEnabled');
  const [showVideoScrubWheel, setShowVideoScrubWheel] = useComparisonField('showVideoScrubWheel');
  const videoIds = useMemo(() => comparisonImages.filter(image => isVideoFileName(image.name, image.fileType)).map(image => image.id), [comparisonImages]);
  const unlockVideo = useCallback(() => setSyncVideoEnabled(false), [setSyncVideoEnabled]);
  const videoPlayback = useComparisonVideoPlayback(videoIds, isOpen, syncVideoEnabled, unlockVideo);
  const videoTransport = syncVideoEnabled ? videoPlayback.lock?.transport : undefined;
  const selectedVideo = videoPlayback.selected ? videoPlayback.elements.get(videoPlayback.selected) : undefined;
  const wheelVideo = (videoTransport && videoPlayback.lock?.clockVideo) || selectedVideo;
  const wheelVisible = Boolean(showVideoScrubWheel && wheelVideo);
  const wheelTargetLabel = videoTransport
    ? t('comparison.scrubSyncedVideos')
    : comparisonImages.find(image => image.id === videoPlayback.selected)?.name ?? '';

  const [sync3DEnabled, setSync3DEnabled] = useComparisonField('sync3DEnabled');
  const [cameras3D] = useComparisonField('cameras3D');
  const models = comparisonImages.filter(image => isModel3DFileName(image.name));
  const activeSync = models.length >= 2 ? sync3DEnabled : syncEnabled;
  const update3DCamera = (id: string, camera: Model3DCameraState, interacted: boolean) => {
    const activeModels = useImageStore.getState().comparisonImages.filter(image => isModel3DFileName(image.name));
    if (!activeModels.some(image => image.id === id)) return;
    useComparisonUIStore.setState(state => {
      const ui = state.ui;
      const previous = ui.cameras3D[id];
      if (!interacted && previous) return state;
      const cameras = { ...ui.cameras3D, [id]: camera };
      if (ui.sync3DEnabled) for (const image of activeModels) {
        if (image.id === id) continue;
        const follower = ui.cameras3D[image.id];
        cameras[image.id] = interacted && previous && follower ? relativeModel3DCamera(previous, camera, follower) : follower ?? camera;
      }
      const lastId = interacted ? id : ui.last3DImageId;
      if (activeModels.every(image => sameModel3DCamera(ui.cameras3D[image.id], cameras[image.id])) && lastId === ui.last3DImageId) return state;
      return { ui: { ...ui, cameras3D: cameras, last3DImageId: lastId } };
    });
  };
  const imageCount = comparisonImages.length;
  const timedMedia = comparisonImages.filter(image => isVideoFileName(image.name, image.fileType) || isAudioFileName(image.name, image.fileType));
  const timedMediaCount = timedMedia.length;
  const videoCount = videoIds.length;
  const supportsOverlayModes = imageCount === 2 && models.length === 0 && timedMediaCount === 0;
  const supportsSync = timedMediaCount === 0 || models.length >= 2 || imageCount - timedMediaCount - models.length >= 2;
  const advancedModes = useMemo(
    () => new Set<ComparisonViewMode>(['difference-map', 'flicker', 'loupe', 'edge-difference']),
    []
  );
  const isAdvancedMode = advancedModes.has(viewMode);
  const directoryPathById = useMemo(() => {
    // Optimization: Eliminate Array.map() O(N) allocation overhead for Map initialization.
    // Impact: Avoids GC pauses by preventing temporary array of tuples during re-renders.
    const map = new Map<string, string>();
    for (const directory of getComparisonDirectories(comparisonImages, directories)) {
      map.set(directory.id, directory.path);
    }
    return map;
  }, [directories, comparisonImages]);

  const updateSharedZoom = (zoom: number, x: number, y: number) => {
    setSharedZoom((current) => {
      const unchanged =
        Math.abs(current.zoom - zoom) < 0.001 &&
        Math.abs(current.x - x) < 0.5 &&
        Math.abs(current.y - y) < 0.5;
      return unchanged ? current : { zoom, x, y };
    });
  };

  const handlePaneZoomChange = (imageId: string, zoom: number, x: number, y: number, isExternal = false) => {
    useComparisonUIStore.setState((state) => {
      const old = state.ui.paneZooms[imageId];
      if (old && Math.abs(old.zoom - zoom) < .001 && Math.abs(old.x - x) < .1 && Math.abs(old.y - y) < .1) {
        return state;
      }
      return { ui: { ...state.ui, paneZooms: { ...state.ui.paneZooms, [imageId]: { zoom, x, y } } } };
    });
    if (syncEnabled && !isExternal) {
      updateSharedZoom(zoom, x, y);
    }
  };

  const handleSwap = () => {
    if (imageCount === 2) {
      if (onSwap) onSwap(); else swapComparisonImages();
    }
  };

  const handleClose = () => {
    onClose();
  };

  const handleRemoveImage = (index: number) => {
    if (onRemove) onRemove(index); else removeImageFromComparison(index);
    if (imageCount <= 2) {
      onClose();
    }
  };

  const toggleMetadataPanel = () => {
    setIsMetadataExpanded((current) => !current);
  };

  const registerMetadataScrollRef = (index: number) => (element: HTMLDivElement | null) => {
    if (element) {
      metadataScrollRefs.current.set(index, element);
    } else {
      metadataScrollRefs.current.delete(index);
    }
  };

  const handleMetadataScroll = (index: number, scrollTop: number) => {
    if (isSyncingMetadataScroll.current) return;
    isSyncingMetadataScroll.current = true;
    metadataScrollRefs.current.forEach((element, refIndex) => {
      if (refIndex !== index && element.scrollTop !== scrollTop) {
        element.scrollTop = scrollTop;
      }
    });
    // Release the lock after the synced scrolls have dispatched their events.
    window.requestAnimationFrame(() => {
      isSyncingMetadataScroll.current = false;
    });
  };

  useEffect(() => {
    setActiveMetadataIndex(null);
    setVisualMetrics(null);
    setHighlightDeltaRegion(false);
  }, [comparisonImages.map(image => image.id).join('|')]);

  useEffect(() => {
    if (!supportsOverlayModes && viewMode !== 'side-by-side') {
      setViewMode('side-by-side');
    }
  }, [supportsOverlayModes, viewMode]);

  useEffect(() => {
    if (isAdvancedMode) return;
    setVisualMetrics(null);
    setHighlightDeltaRegion(false);
  }, [isAdvancedMode]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '<' || e.key === '>') {
        const video = (videoTransport && videoPlayback.lock?.clockVideo) || selectedVideo;
        const image = video ? comparisonImages.find(item => videoPlayback.elements.get(item.id) === video) : undefined;
        stepVideoFrameFromKey(e, video, image?.metadata?.normalizedMetadata?.video, videoTransport);
        return;
      }
      if (isTypingElement(e.target)) {
        return;
      }

      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          handleClose();
          break;
        case 's':
        case 'S':
          if (viewMode !== 'side-by-side' || !supportsSync) return;
          e.preventDefault();
          setSyncEnabled((prev) => !prev);
          break;
        case ' ':
          if (imageCount !== 2 || (e.target instanceof Element && e.target.closest('button, [role=slider], video'))) return;
          e.preventDefault();
          handleSwap();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [comparisonImages, imageCount, isOpen, selectedVideo, supportsSync, videoPlayback.elements, videoPlayback.lock, videoTransport, viewMode]);

  const isSideBySide = viewMode === 'side-by-side';
  const metadataReference = comparisonImages[0]?.metadata?.normalizedMetadata ?? null;
  const leftMetadata = comparisonImages[0]?.metadata?.normalizedMetadata ?? null;
  const rightMetadata = comparisonImages[1]?.metadata?.normalizedMetadata ?? null;
  const metadataDifferences = useMemo(() => {
    if (!leftMetadata || !rightMetadata) return [];
    const priority = ['prompt', 'negativePrompt', 'seed', 'model', 'models', 'loras', 'cfg_scale', 'steps', 'sampler', 'scheduler', 'width', 'height'];
    const differences = Array.from(getMetadataDifferences(leftMetadata, rightMetadata));
    return differences.sort((left, right) => {
      const leftIndex = priority.indexOf(left);
      const rightIndex = priority.indexOf(right);
      const normalizedLeft = leftIndex === -1 ? Number.MAX_SAFE_INTEGER : leftIndex;
      const normalizedRight = rightIndex === -1 ? Number.MAX_SAFE_INTEGER : rightIndex;
      return normalizedLeft - normalizedRight || left.localeCompare(right);
    });
  }, [leftMetadata, rightMetadata]);
  const updateAdvancedSettings = (patch: Partial<ComparisonAdvancedSettings>) => {
    setAdvancedSettings((current) => ({ ...current, ...patch }));
  };

  if (!isOpen || imageCount < 2) return null;

  const viewModes: { id: ComparisonViewMode; label: string; hint: string; disabled?: boolean }[] = [
    { id: 'side-by-side', label: imageCount > 2 ? t('comparison.compare') : t('comparison.sideBySide'), hint: imageCount > 2 ? t('comparison.compareAll') : t('comparison.twoPanes') },
    { id: 'slider', label: t('comparison.slider'), hint: t('comparison.sliderHint'), disabled: !supportsOverlayModes },
    { id: 'hover', label: t('comparison.hover'), hint: t('comparison.hoverHint'), disabled: !supportsOverlayModes },
    { id: 'difference-map', label: t('comparison.differenceMap'), hint: t('comparison.differenceHint'), disabled: !supportsOverlayModes },
    { id: 'flicker', label: t('comparison.flicker'), hint: t('comparison.flickerHint'), disabled: !supportsOverlayModes },
    { id: 'loupe', label: t('comparison.loupe'), hint: t('comparison.loupeHint'), disabled: !supportsOverlayModes },
    { id: 'edge-difference', label: t('comparison.edges'), hint: t('comparison.edgesHint'), disabled: !supportsOverlayModes },
  ];

  return (
    <div className="fixed inset-0 z-[140] bg-black/85 backdrop-blur-sm flex flex-col">
      <div className="sticky top-0 z-10 bg-gray-800/90 backdrop-blur-sm border-b border-gray-700 px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onDetach && <button className="rounded border border-gray-600 px-3 py-1 text-sm text-gray-200" onClick={onDetach}>{t('comparison.detach')}</button>}
            {onReturn && <button className="rounded border border-gray-600 px-3 py-1 text-sm text-gray-200" onClick={onReturn}>{t('comparison.returnToApp')}</button>}
            {models.length >= 2 && <label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" aria-label={t('comparison.syncCameras')} checked={sync3DEnabled} onChange={event => setSync3DEnabled(event.target.checked)} />{t('comparison.syncCameras')}</label>}
            <h2 className="text-lg font-semibold text-gray-200">{t('comparison.title')}</h2>
            <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-xs font-medium text-purple-200">
              {t('comparison.imageCount', { count: imageCount })}
            </span>
            <button
              onClick={handleSwap}
              disabled={imageCount !== 2}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-700/50 hover:bg-gray-700 text-gray-300 hover:text-white border border-gray-600/50 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title={imageCount === 2 ? t('comparison.swapHint') : t('comparison.swapDisabled')}
            >
              <Repeat className="w-4 h-4" />
              <span className="hidden sm:inline">{t('comparison.swap')}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {videoCount >= 2 && (
              <>
                <button type="button"
                  className="flex items-center gap-1.5 rounded-lg border border-gray-600/50 bg-gray-700/50 px-3 py-1.5 text-sm font-medium text-gray-300 transition-colors hover:bg-gray-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={videoPlayback.elements.size !== videoCount || (syncVideoEnabled && (!videoTransport || videoPlayback.state.canContinue))}
                  onClick={() => {
                    if (videoTransport) {
                      if (videoPlayback.state.playing) videoTransport.pause();
                      else videoTransport.play();
                    } else {
                      void Promise.allSettled(Array.from(videoPlayback.elements.values(), video => video.play()));
                    }
                  }}>
                  {videoPlayback.state.playing && videoTransport ? <Pause aria-hidden="true" size={16} /> : <Play aria-hidden="true" size={16} />}
                  {t(videoPlayback.state.playing && videoTransport ? 'comparison.pauseAll' : 'comparison.playAll')}
                </button>
                <button type="button" aria-pressed={Boolean(syncVideoEnabled)} disabled={!videoPlayback.ready && !syncVideoEnabled}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${syncVideoEnabled ? 'border-blue-500 bg-blue-600 text-white' : 'border-gray-600 bg-gray-700/50 text-gray-300 hover:bg-gray-700'}`}
                  onClick={() => setSyncVideoEnabled(enabled => !enabled)}>
                  <Link2 aria-hidden="true" size={16} />
                  {t('comparison.lockVideoSync')}
                </button>
                {videoTransport && videoPlayback.state.canContinue && <button type="button"
                  className="rounded-lg border border-blue-500 bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500"
                  onClick={() => videoPlayback.lock?.continueLonger()}>
                  {t('comparison.continueLongerVideos')}
                </button>}
              </>
            )}
            {videoCount > 0 && <button type="button" aria-expanded={wheelVisible}
              aria-controls={wheelVisible ? 'comparison-scrub-controls' : undefined} disabled={!wheelVideo}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium disabled:opacity-50 ${wheelVisible ? 'border-blue-500 bg-blue-600 text-white' : 'border-gray-600 bg-gray-700/50 text-gray-300 hover:bg-gray-700'}`}
              onClick={() => setShowVideoScrubWheel(show => !show)}>
              <CircleDashed aria-hidden="true" size={16} />
              {t('comparison.scrubWheel')}
            </button>}
            {supportsSync && <button
              onClick={() => { const enabled = !activeSync; setSyncEnabled(enabled); if (models.length >= 2) setSync3DEnabled(enabled); }}
              disabled={!isSideBySide}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border ${
                activeSync
                  ? 'bg-blue-600 hover:bg-accent-strong text-white border-blue-500'
                  : 'bg-gray-700/50 hover:bg-gray-700 text-gray-300 border-gray-600/50'
              } ${!isSideBySide ? 'opacity-60 cursor-not-allowed' : ''}`}
              title={isSideBySide ? t('comparison.syncHint') : t('comparison.syncDisabled')}
            >
              {t('comparison.syncState', { state: activeSync ? 'on' : 'off' })}
            </button>}

            <button
              onClick={handleClose}
              className="p-1.5 hover:bg-gray-700/50 text-gray-400 hover:text-white rounded-lg transition-colors"
              title={t('comparison.closeHint')}
              aria-label={t('comparison.closeComparison')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {comparisonImages.map((image, index) => (
            <div key={image.id} className="inline-flex max-w-full items-center gap-2 rounded-full border border-gray-700 bg-gray-900/70 px-3 py-1 text-xs text-gray-200">
              <span className="text-gray-500">#{index + 1}</span>
              <span className="truncate max-w-[220px]" title={image.name}>{image.name}</span>
              <button
                onClick={() => handleRemoveImage(index)}
                className="rounded-full p-0.5 text-gray-400 hover:bg-gray-700 hover:text-white transition-colors"
                title={t('comparisonPane.removeFromComparison', { name: image.name })}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-[0.12em] text-gray-400">{t('comparison.mode')}</span>
              <div className="inline-flex bg-gray-900/60 border border-gray-700/70 rounded-lg overflow-hidden">
                {viewModes.map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => !mode.disabled && setViewMode(mode.id)}
                    disabled={mode.disabled}
                    className={`px-3 py-1.5 text-sm font-medium transition-colors border-r border-gray-700/40 last:border-r-0 ${
                      viewMode === mode.id
                        ? 'bg-blue-600 text-white border-blue-500/60'
                        : 'text-gray-300 hover:text-white hover:bg-gray-700/60'
                    } ${mode.disabled ? 'opacity-40 cursor-not-allowed hover:bg-transparent hover:text-gray-300' : ''}`}
                    title={mode.hint}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {imageCount > 2 && isSideBySide && (
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-[0.12em] text-gray-400">{t('comparison.layout')}</span>
                <div className="inline-flex bg-gray-900/60 border border-gray-700/70 rounded-lg overflow-hidden">
                  {(['strip', 'grid'] as ComparisonLayoutMode[]).map((mode) => (
                    <button
                      key={mode}
                      onClick={() => setLayoutMode(mode)}
                      className={`px-3 py-1.5 text-sm font-medium transition-colors border-r border-gray-700/40 last:border-r-0 ${
                        layoutMode === mode
                          ? 'bg-blue-600 text-white border-blue-500/60'
                          : 'text-gray-300 hover:text-white hover:bg-gray-700/60'
                      }`}
                    >
                      {mode === 'strip' ? t('comparison.strip') : t('comparison.grid')}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={handleClose}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-700/50 hover:bg-gray-700 text-gray-300 hover:text-white border border-gray-600/50 text-sm font-medium transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('comparison.backToGrid')}</span>
          </button>
        </div>

        {models.length > 0 && <p className="text-xs text-gray-400">{t('comparison.modelNotice')}</p>}
        {isAdvancedMode && supportsOverlayModes && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-700/60 bg-gray-950/45 px-3 py-2">
            {(viewMode === 'difference-map' || viewMode === 'edge-difference' || viewMode === 'loupe') && (
              <>
                <label className="flex items-center gap-2 text-xs text-gray-300">
                  {t('comparison.sensitivity')}
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={advancedSettings.threshold}
                    onChange={(event) => updateAdvancedSettings({ threshold: Number(event.target.value) })}
                    className="w-28 accent-blue-500"
                  />
                  <span className="w-6 text-right text-gray-500">{advancedSettings.threshold}</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-gray-300">
                  {t('comparison.opacity')}
                  <input
                    type="range"
                    min={20}
                    max={100}
                    value={advancedSettings.opacity}
                    onChange={(event) => updateAdvancedSettings({ opacity: Number(event.target.value) })}
                    className="w-24 accent-blue-500"
                  />
                  <span className="w-8 text-right text-gray-500">{advancedSettings.opacity}%</span>
                </label>
                {viewMode !== 'loupe' && (
                  <select
                    value={advancedSettings.baseMode}
                    onChange={(event) => updateAdvancedSettings({ baseMode: event.target.value as ComparisonAdvancedSettings['baseMode'] })}
                    className="rounded-lg border border-gray-700 bg-gray-900 px-2 py-1 text-xs text-gray-200"
                    title={t('comparison.baseHint')}
                  >
                    <option value="left">{t('comparison.baseA')}</option>
                    <option value="right">{t('comparison.baseB')}</option>
                    <option value="diff">{t('comparison.diffOnly')}</option>
                  </select>
                )}
              </>
            )}

            {viewMode === 'flicker' && (
              <>
                <label className="flex items-center gap-2 text-xs text-gray-300">
                  {t('comparison.speed')}
                  <input
                    type="range"
                    min={150}
                    max={1500}
                    step={50}
                    value={advancedSettings.flickerSpeedMs}
                    onChange={(event) => updateAdvancedSettings({ flickerSpeedMs: Number(event.target.value) })}
                    className="w-32 accent-blue-500"
                  />
                  <span className="w-12 text-right text-gray-500">{advancedSettings.flickerSpeedMs}ms</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-gray-300">
                  <input
                    type="checkbox"
                    checked={advancedSettings.showLabels}
                    onChange={(event) => updateAdvancedSettings({ showLabels: event.target.checked })}
                    className="accent-blue-500"
                  />
                  {t('comparison.labels')}
                </label>
              </>
            )}

            {viewMode === 'loupe' && (
              <>
                <label className="flex items-center gap-2 text-xs text-gray-300">
                  {t('comparison.size')}
                  <input
                    type="range"
                    min={160}
                    max={340}
                    step={10}
                    value={advancedSettings.loupeSize}
                    onChange={(event) => updateAdvancedSettings({ loupeSize: Number(event.target.value) })}
                    className="w-24 accent-blue-500"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-gray-300">
                  {t('comparison.zoom')}
                  <input
                    type="range"
                    min={1.4}
                    max={3.5}
                    step={0.1}
                    value={advancedSettings.loupeZoom}
                    onChange={(event) => updateAdvancedSettings({ loupeZoom: Number(event.target.value) })}
                    className="w-24 accent-blue-500"
                  />
                  <span className="w-8 text-right text-gray-500">{advancedSettings.loupeZoom.toFixed(1)}x</span>
                </label>
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {supportsOverlayModes && !isSideBySide ? (
          <ComparisonOverlayView
            leftImage={comparisonImages[0]}
            rightImage={comparisonImages[1]}
            leftDirectory={directoryPathById.get(comparisonImages[0].directoryId) || ''}
            rightDirectory={directoryPathById.get(comparisonImages[1].directoryId) || ''}
            mode={viewMode as Exclude<ComparisonViewMode, 'side-by-side'>}
            sharedZoom={sharedZoom}
            onZoomChange={updateSharedZoom}
            onActiveImageChange={setActiveMetadataIndex}
            advancedSettings={advancedSettings}
            onVisualAnalysisChange={setVisualMetrics}
            highlightedRegion={highlightDeltaRegion ? visualMetrics?.strongestRegion : null}
          />
        ) : (
          <div className="h-full overflow-auto bg-gray-950 p-2">
            <div
              className={`grid h-full ${wheelVisible ? 'min-h-0' : 'min-h-[60vh]'} gap-2 ${layoutMode === 'grid' ? 'grid-cols-1 md:grid-cols-2 auto-rows-fr' : ''}`}
              style={
                layoutMode === 'strip'
                  ? {
                      gridTemplateColumns: `repeat(${imageCount}, minmax(320px, 1fr))`,
                      gridAutoRows: 'minmax(0, 1fr)',
                    }
                  : undefined
              }
            >
              {comparisonImages.map((image, index) => {
                const isOddLastGridItem = layoutMode === 'grid' && imageCount % 2 === 1 && index === imageCount - 1;

                return (
                  <ComparisonPane
                    key={image.id}
                    image={image}
                    onGenerate={onGenerate}
                    onVideoElementChange={videoPlayback.register}
                    onVideoSelect={videoPlayback.select}
                    onVideoUnavailable={unlockVideo}
                    videoTransport={videoTransport}
                    videoPlaying={videoTransport ? videoPlayback.state.playing : undefined}
                    videoSelected={wheelVisible && !videoTransport && videoPlayback.selected === image.id}
                    externalCamera={cameras3D[image.id]}
                    onCameraChange={(camera, interacted) => update3DCamera(image.id, camera, interacted)}
                    directoryPath={directoryPathById.get(image.directoryId) || ''}
                  syncEnabled={syncEnabled}
                  externalZoom={syncEnabled ? sharedZoom : useComparisonUIStore.getState().ui.paneZooms[image.id]}
                  onZoomChange={(zoom, x, y, isExternal) => handlePaneZoomChange(image.id, zoom, x, y, isExternal)}
                  onHoverChange={(isHovered) =>
                    setActiveMetadataIndex((current) => (isHovered ? index : current === index ? null : current))
                  }
                  onRemove={imageCount > 2 ? () => handleRemoveImage(index) : undefined}
                  className={`h-full rounded-xl border border-gray-800 overflow-hidden ${isOddLastGridItem ? 'md:col-span-2' : ''}`}
                  imageLabel={t('comparison.imageNumber', { number: index + 1 })}
                />
                );
              })}
            </div>
          </div>
        )}
      </div>

      {wheelVisible && wheelVideo && <VideoScrubWheel
        key={videoTransport ? 'locked-videos' : videoPlayback.selected}
        video={wheelVideo}
        transport={videoTransport}
        targetLabel={wheelTargetLabel}
        playDisabled={Boolean(videoTransport && videoPlayback.state.canContinue)}
      />}

      <div className="bg-gray-900/50 border-t border-gray-700 p-4 overflow-y-auto max-h-[40vh]">
        {supportsOverlayModes && visualMetrics && (
          <div className="mx-auto mb-4 grid max-w-7xl grid-cols-1 gap-3 md:grid-cols-[1.1fr_1fr]">
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-amber-100">{t('comparison.visualDelta')}</h3>
                <button
                  type="button"
                  onMouseEnter={() => setHighlightDeltaRegion(true)}
                  onMouseLeave={() => setHighlightDeltaRegion(false)}
                  onFocus={() => setHighlightDeltaRegion(true)}
                  onBlur={() => setHighlightDeltaRegion(false)}
                  className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-xs text-amber-100 hover:bg-amber-400/20"
                  disabled={!visualMetrics.strongestRegion}
                  title={t('comparison.strongestHint')}
                >
                  {t('comparison.strongest')}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div className="rounded border border-gray-700 bg-gray-950/50 p-2">
                  <div className="text-xs uppercase tracking-wide text-gray-500">{t('comparison.changed')}</div>
                  <div className="mt-1 font-semibold text-gray-100">{visualMetrics.changedPercent.toFixed(1)}%</div>
                </div>
                <div className="rounded border border-gray-700 bg-gray-950/50 p-2">
                  <div className="text-xs uppercase tracking-wide text-gray-500">{t('comparison.averageDelta')}</div>
                  <div className="mt-1 font-semibold text-gray-100">{visualMetrics.averageDelta.toFixed(1)}</div>
                </div>
                <div className="rounded border border-gray-700 bg-gray-950/50 p-2">
                  <div className="text-xs uppercase tracking-wide text-gray-500">{t('comparison.canvas')}</div>
                  <div className="mt-1 font-semibold text-gray-100">{visualMetrics.width}x{visualMetrics.height}</div>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-accent/60 bg-cyan-500/5 p-3">
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-cyan-100">{t('comparison.metadataDelta')}</h3>
              {metadataDifferences.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {metadataDifferences.slice(0, 12).map((field) => (
                    <span key={field} className="rounded-full border border-accent/60 bg-cyan-400/10 px-2 py-1 text-xs text-cyan-100">
                      {Object.hasOwn(metadataLabels, field) ? t(metadataLabels[field]) : getFieldLabel(field)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-gray-400">{t('comparison.noMetadataDelta')}</p>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-between items-center gap-3 mb-4 max-w-7xl mx-auto">
          <div>
            <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">{t('comparison.metadata')}</h3>
            {metadataViewMode === 'diff' && imageCount > 2 && (
              <p className="mt-1 text-xs text-gray-500">{t('comparison.diffReference')}</p>
            )}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={metadataViewMode === 'diff'}
            onClick={() => setMetadataViewMode((current) => (current === 'diff' ? 'standard' : 'diff'))}
            className="group inline-flex items-center gap-2 text-xs font-medium text-gray-400 hover:text-gray-200 transition-colors"
            title={metadataViewMode === 'diff' ? t('comparison.diffOnHint') : t('comparison.diffOffHint')}
          >
            <span className={metadataViewMode === 'diff' ? 'text-gray-200' : ''}>{t('comparison.diff')}</span>
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                metadataViewMode === 'diff' ? 'bg-blue-600' : 'bg-gray-600/70'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                  metadataViewMode === 'diff' ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>

        <div className={`grid gap-4 max-w-7xl mx-auto ${imageCount > 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-2'}`}>
          {comparisonImages.map((image, index) => {
            const isOddLastGridItem = imageCount > 2 && imageCount % 2 === 1 && index === imageCount - 1;
            const otherImageMetadata = getComparisonMetadataReference(comparisonImages, index, metadataReference);

            return (
              <ComparisonMetadataPanel
                key={image.id}
                image={image}
                isExpanded={isMetadataExpanded}
                onToggleExpanded={toggleMetadataPanel}
                viewMode={metadataViewMode}
                otherImageMetadata={otherImageMetadata}
                className={isOddLastGridItem ? 'md:col-span-2' : ''}
                compareLabel={index === 0 ? t('comparison.reference') : metadataViewMode === 'diff' ? t('comparison.vsFirst') : undefined}
                isHighlighted={activeMetadataIndex === index}
                registerScrollRef={registerMetadataScrollRef(index)}
                onContentScroll={(scrollTop) => handleMetadataScroll(index, scrollTop)}
              />
            );
          })}
        </div>
      </div>

      <div className="absolute bottom-4 left-4 text-xs text-gray-500 hidden md:block">
        <p>
          <kbd className="px-1.5 py-0.5 bg-gray-800 border border-gray-700 rounded">Esc</kbd>{' '}{t('comparison.close')}
          {supportsSync && <>{' '}•{' '}
            <kbd className="px-1.5 py-0.5 bg-gray-800 border border-gray-700 rounded">S</kbd>{' '}{t('comparison.toggleSync')}
          </>}
          {imageCount === 2 ? (
            <>
              {' '}•{' '}
              <kbd className="px-1.5 py-0.5 bg-gray-800 border border-gray-700 rounded">Space</kbd>{' '}{t('comparison.swap')}
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
};

export default ComparisonSurface;
