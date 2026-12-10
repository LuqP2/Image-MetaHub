import { formatMessage } from '../i18n/messages.mjs';
import { useTranslation, type MessageKey } from '../i18n/useTranslation';
import RelatedImagesMenu from './contextMenu/RelatedImagesMenu';
import type { RelatedImagesMode } from '../utils/relatedImages';
import React, { useEffect, useLayoutEffect, useState, FC, useCallback, useMemo, useRef } from 'react';
import { type IndexedImage, type BaseMetadata, type LoRAInfo, type SmartCollection, type ImageEditRecipe, type TagInfo } from '../types';
import { FileOperations } from '../services/fileOperations';
import { getRenameBasename, renameIndexedImage } from '../services/imageRenameService';
import { copyImageToClipboard, copyTextToClipboard, showInExplorer } from '../utils/imageUtils';
import { motion } from 'framer-motion';
import { ChevronLeft } from 'lucide-react';
import { AlertTriangle, ArrowLeft, Ban, Copy, Pencil, Pin, Trash2, ChevronDown, ChevronRight, Folder, Download, Clipboard, Sparkles, GitCompare, Heart, X, Zap, CheckCircle, ArrowUp, Play, Pause, Volume2, VolumeX, Repeat, Repeat1, Shuffle, Eye, EyeOff, Search, Minus, Maximize2, Minimize2, RefreshCw, SlidersHorizontal, Workflow, Image as ImageIcon, ExternalLink, Bookmark } from 'lucide-react';
import { useCopyToA1111 } from '../hooks/useCopyToA1111';
import { useGenerateWithA1111 } from '../hooks/useGenerateWithA1111';
import { useCopyToComfyUI } from '../hooks/useCopyToComfyUI';
import { useGenerateWithComfyUI } from '../hooks/useGenerateWithComfyUI';
import { comparisonWillAutoOpen, useImageComparison } from '../hooks/useImageComparison';
import { useReparseMetadata } from '../hooks/useReparseMetadata';
import { useFeatureAccess } from '../hooks/useFeatureAccess';
import { selectedPromptText, usePromptBlockExtraction } from '../hooks/usePromptBlockExtraction';
import { buildSavedPromptSource } from '../hooks/useSavePrompt';
import { useGenerationProviderAvailability } from '../hooks/useGenerationProviderAvailability';
import { A1111GenerateModal, type GenerationParams as A1111GenerationParams } from './A1111GenerateModal';
import { type GenerationParams as ComfyUIGenerationParams } from './ComfyUIGenerateModal';
import ComfyUIWorkflowWorkspace from './ComfyUIWorkflowWorkspace';
import ProBadge from './ProBadge';
import { CivitaiResourceLink } from './CivitaiResourceLink';
import { extractResourceRefs, normalizeResourceName, type ResourceRef } from '../services/civitai/resourceExtraction';
import hotkeyManager from '../services/hotkeyManager';
import { resolveAnnotationShortcut } from '../services/hotkeyBindings';
import { toggleRejectedCandidates, REJECTED_TAG } from '../services/candidateActions';
import { useImageStore } from '../store/useImageStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { getElectronAbsoluteMediaPath, mediaSourceCache } from '../services/mediaSourceCache';
import { mediaDecodeCache } from '../services/mediaDecodeCache';
import { useResolvedThumbnail } from '../hooks/useResolvedThumbnail';
import { hasCompactedRuntimeMetadata, hydrateImageRawMetadata, type RawMetadataHydrationOptions } from '../services/rawMetadataHydration';
import {
  toImageViewerMaskFileDTO,
  type ImageViewerGenerateRequest,
  type ImageViewerSaveRequest,
  type ImageViewerSaveResult,
} from '../services/imageViewerContracts';
import {
  indexSavedEditedImageCopy,
  reindexOverwrittenEditedImage,
} from '../services/editedImageIndexing';
import { TEMPORARY_STATUS_TIMEOUT_MS } from '../utils/imageMetadata';
import {
  DEFAULT_IMAGE_EDIT_RECIPE,
  clampImageEditCropRect,
  embedMetaHubMetadataInPngBytes,
  getImageEditOutputDimensions,
  hasImageEditRecipeChanges,
  normalizeImageEditRecipe,
  renderEditedImageToPngBlob,
  renderEditedImageToPngBytes,
} from '../services/imageEditingService';

import { prepareUserDataForImages, saveShadows } from '../services/userDataPersistenceAdapter';
import { copyEditableMetadata, readEditableMetadataClipboard } from '../services/metadataClipboard';
import { hasVerifiedTelemetry } from '../utils/telemetryDetection';
import { getAvifCarrierConflicts } from '../utils/imageMetaHubAvifExtension.mjs';
import { buildEffectiveMetadata, getEditableMetadataFields, getMetadataNotes } from '../utils/editableMetadata';
import { eventMatchesKeybinding, isTypingElement } from '../utils/hotkeyUtils';
import { useShadowMetadata } from '../hooks/useShadowMetadata';
import { usePromptBookmark } from '../hooks/useSavePrompt';
import { MetadataEditorModal, type MetadataEditorDraft } from './MetadataEditorModal';
import BatchExportModal from './BatchExportModal';
import ImageLineageSection from './ImageLineageSection';
import ImageNotes from './ImageNotes';
import ProvenanceSection from './ProvenanceSection';
import { getGenerationTypeLabel } from '../utils/imageLineage';
import RatingStars from './RatingStars';
import TagInputCombobox from './TagInputCombobox';
import { getRecentTagChips } from '../utils/tagSuggestions';
import CollectionFormModal, { CollectionFormValues } from './CollectionFormModal';
import AudioPlayer from './AudioPlayer';
import ImageAdjustmentPanel from './ImageAdjustmentPanel';
import Model3DViewer from './Model3DViewer';
import type { Model3DCameraState } from '../services/model3DCamera';
import { TextureMapsSection } from './TextureMapsSection';
import type { IndexedTextureMap } from '../utils/modelTextureMaps';
import ExrViewer from './ExrViewer';
import { isExrFileName, canEditRasterFile } from '../utils/mediaTypes.js';
import { getRelativeImagePath, splitRelativePath } from '../utils/imagePaths';
import { getFileExtension, isAudioFileName, isModel3DFileName, isVideoFileName, SUPPORTED_MEDIA_EXTENSIONS } from '../utils/mediaTypes.js';
import { type MediaDiagnosticsContext, useMediaDiagnostics } from '../hooks/useMediaDiagnostics';
import {
  createProfilerOnRender,
  finishPerformanceFlow,
  markPerformanceFlow,
  recordPerformanceDuration,
} from '../utils/performanceDiagnostics';


const TAG_SUGGESTION_LIMIT = 5;
type ViewerZoomMode = 'fit' | 'actual' | 'manual';

const buildTagSuggestions = (
  recentTags: string[],
  availableTags: { name: string }[],
  currentTags: string[],
): string[] => {
  const suggestions: string[] = [];

  for (const tag of recentTags) {
    if (!currentTags.includes(tag) && !suggestions.includes(tag)) {
      suggestions.push(tag);
      if (suggestions.length >= TAG_SUGGESTION_LIMIT) {
        return suggestions;
      }
    }
  }

  for (const tag of availableTags) {
    if (!currentTags.includes(tag.name) && !suggestions.includes(tag.name)) {
      suggestions.push(tag.name);
      if (suggestions.length >= TAG_SUGGESTION_LIMIT) {
        break;
      }
    }
  }

  return suggestions;
};

const parseDimensions = (value?: string): { width: number; height: number } => {
  const match = String(value || '').match(/(\d+)\s*x\s*(\d+)/i);
  return {
    width: match ? Number(match[1]) : 0,
    height: match ? Number(match[2]) : 0,
  };
};

const getUsableNormalizedMetadata = (image: IndexedImage): BaseMetadata | undefined => {
  const normalized = image.metadata?.normalizedMetadata as BaseMetadata | undefined;
  if (normalized) {
    return normalized;
  }

  const hasFlattenedMetadata = Boolean(
    image.prompt ||
    image.negativePrompt ||
    image.models?.length ||
    image.loras?.length ||
    image.sampler ||
    image.scheduler ||
    image.seed !== undefined ||
    image.steps !== undefined ||
    image.cfgScale !== undefined ||
    image.dimensions
  );

  if (!hasFlattenedMetadata) {
    return undefined;
  }

  const dimensions = parseDimensions(image.dimensions);
  const model = image.models?.[0] || '';
  return {
    prompt: image.prompt || '',
    negativePrompt: image.negativePrompt || '',
    model,
    models: image.models || [],
    loras: image.loras || [],
    sampler: image.sampler || '',
    scheduler: image.scheduler || '',
    seed: image.seed,
    steps: image.steps || 0,
    cfgScale: image.cfgScale,
    cfg_scale: image.cfgScale,
    width: dimensions.width,
    height: dimensions.height,
    dimensions: image.dimensions,
  };
};

interface ImageModalProps {
  modelCamera?: Model3DCameraState;
  onUseModelCamera?: (camera: Model3DCameraState) => void;
  textureMaps?: IndexedTextureMap[];
  onOpenTextureMap?: (image: IndexedImage) => void;
  onOpenLineageImage?: (image: IndexedImage) => void;
  hostMode?: 'inline' | 'native-window';
  modalId?: string;
  image: IndexedImage;
  prefetchPrevious?: { image: IndexedImage; directoryPath: string } | null;
  prefetchNext?: { image: IndexedImage; directoryPath: string } | null;
  onClose: () => void;
  onFindRelated?: (image: IndexedImage, mode: RelatedImagesMode) => void;
  onFindSimilar?: (image: IndexedImage) => void;
  onOpenComfyUIWorkflow?: (image: IndexedImage) => void;
  onOpenImageEditor?: (image: IndexedImage) => void;
  onImageDeleted?: (imageId: string) => void;
  onImageRenamed?: (oldImageId: string, newImageId: string, newRelativePath: string) => void;
  onRequestDelete?: (imageId: string) => Promise<{ success: boolean; error?: string; handledNavigation?: boolean }>;
  onRequestRename?: (imageId: string, newName: string) => Promise<{ success: boolean; error?: string; newImageId?: string; newRelativePath?: string }>;
  onRequestReparse?: (imageId: string) => Promise<{ success: boolean; error?: string }>;
  onRemoveAutoTags?: (imageId: string, tag?: string) => Promise<{ success: boolean; error?: string }>;
  onRequestAutoTag?: (imageId: string) => Promise<{ success: boolean; error?: string }>;
  onRequestTagSuggestions?: (query: string) => Promise<TagInfo[]>;
  onRequestGenerate?: (request: ImageViewerGenerateRequest) => Promise<{ success: boolean; error?: string }>;
  onImageSaved?: (request: ImageViewerSaveRequest) => Promise<ImageViewerSaveResult>;
  onRequestBatchExport?: (imageId: string) => Promise<{ success: boolean; error?: string }>;
  isAlwaysOnTop?: boolean;
  onToggleAlwaysOnTop?: () => void;
  currentIndex?: number;
  totalImages?: number;
  onNavigateNext?: () => void;
  onNavigatePrevious?: () => void;
  onNavigateToIndex?: (index: number) => void;
  /** Advance to the next item, wrapping back to the first one at the end of the list. */
  onNavigateNextWrapping?: () => void;
  /** Jump to a random item of the current navigation list. */
  onNavigateRandom?: () => void;
  directoryPath?: string;
  isIndexing?: boolean;
  zIndex?: number;
  isActive?: boolean;
  onActivate?: () => void;
  initialWindowOffset?: number;
  initialWindowState?: ModalWindowState;
  onWindowStateChange?: (windowState: ModalWindowState) => void;
  isMinimized?: boolean;
  onMinimize?: () => void;
  startSlideshow?: boolean;
  closeOnSlideshowExit?: boolean;
  diagnosticsFlowId?: string | null;
  onSlideshowStartAcknowledged?: () => void;
}

interface ModalWindowState {
  x: number;
  y: number;
  width: number;
  height: number;
}

type ModalInteractionState =
  | { mode: 'idle' }
  | {
      mode: 'drag';
      startX: number;
      startY: number;
      initialX: number;
      initialY: number;
    }
  | {
      mode: 'resize';
      startX: number;
      startY: number;
      initialWidth: number;
      initialHeight: number;
      initialX: number;
      initialY: number;
      direction:
        | 'top'
        | 'right'
        | 'bottom'
        | 'left'
        | 'top-left'
        | 'top-right'
        | 'bottom-left'
        | 'bottom-right';
    };

type DetailsSidebarResizeState = {
  axis: 'horizontal' | 'vertical';
  startX: number;
  startY: number;
  startSize: number;
} | null;

const MODAL_MARGIN = 20;
const MIN_MODAL_WIDTH = 760;
const MIN_MODAL_HEIGHT = 520;
const DEFAULT_MODAL_MAX_WIDTH = 1600;
const DEFAULT_MODAL_MAX_HEIGHT = 1080;
const MODAL_MIN_VISIBLE_WIDTH = 120;
const MODAL_RECOVERABLE_TOP_HEIGHT = 80;
const WINDOW_PROXY_ANIMATION_DURATION_MS = 140;
const DETAILS_SIDEBAR_DEFAULT_WIDTH = 340;
const DETAILS_SIDEBAR_DEFAULT_HEIGHT = 320;
const DETAILS_SIDEBAR_MIN_WIDTH = 300;
const DETAILS_SIDEBAR_MIN_HEIGHT = 240;
const DETAILS_SIDEBAR_MAX_RATIO = 0.7;
const RAPID_KEYBOARD_NAVIGATION_IDLE_MS = 140;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const getFooterWindowElement = (modalId?: string): HTMLElement | null => {
  if (!modalId || typeof document === 'undefined') {
    return null;
  }

  return Array.from(
    document.querySelectorAll<HTMLElement>('[data-image-modal-window-id]')
  ).find((element) => element.dataset.imageModalWindowId === modalId) ?? null;
};

const shouldSkipWindowAnimation = (animationsEnabled: boolean) =>
  !animationsEnabled ||
  typeof window === 'undefined' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const clampDetailsSidebarWidth = (width: number, modalWidth: number) => {
  const maxWidth = Math.max(
    DETAILS_SIDEBAR_MIN_WIDTH,
    Math.floor(modalWidth * DETAILS_SIDEBAR_MAX_RATIO)
  );

  return clamp(width, DETAILS_SIDEBAR_MIN_WIDTH, maxWidth);
};

const clampDetailsSidebarHeight = (height: number, modalHeight: number) => {
  const maxHeight = Math.max(
    DETAILS_SIDEBAR_MIN_HEIGHT,
    Math.floor(modalHeight * DETAILS_SIDEBAR_MAX_RATIO)
  );

  return clamp(height, DETAILS_SIDEBAR_MIN_HEIGHT, maxHeight);
};

const animateWindowProxy = async (fromRect: DOMRect, toRect: DOMRect, zIndex: number) => {
  if (typeof document === 'undefined') {
    return;
  }

  const proxy = document.createElement('div');
  const scaleX = Math.max(toRect.width / Math.max(fromRect.width, 1), 0.04);
  const scaleY = Math.max(toRect.height / Math.max(fromRect.height, 1), 0.04);

  proxy.style.position = 'fixed';
  proxy.style.left = `${fromRect.left}px`;
  proxy.style.top = `${fromRect.top}px`;
  proxy.style.width = `${fromRect.width}px`;
  proxy.style.height = `${fromRect.height}px`;
  proxy.style.border = '1px solid rgba(148, 163, 184, 0.45)';
  proxy.style.borderRadius = '12px';
  proxy.style.background = 'rgba(31, 41, 55, 0.72)';
  proxy.style.boxShadow = '0 18px 45px rgba(0, 0, 0, 0.35)';
  proxy.style.pointerEvents = 'none';
  proxy.style.transformOrigin = 'top left';
  proxy.style.willChange = 'transform, opacity';
  proxy.style.zIndex = `${Math.max(zIndex + 1, 100)}`;

  document.body.appendChild(proxy);

  try {
    if (typeof proxy.animate !== 'function') {
      return;
    }

    const animation = proxy.animate(
      [
        { opacity: 0.72, transform: 'translate3d(0, 0, 0) scale(1, 1)' },
        {
          opacity: 0.18,
          transform: `translate3d(${toRect.left - fromRect.left}px, ${toRect.top - fromRect.top}px, 0) scale(${scaleX}, ${scaleY})`,
        },
      ],
      {
        duration: WINDOW_PROXY_ANIMATION_DURATION_MS,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
      }
    );

    await animation.finished;
  } catch {
    // Animation cancellation should not block the window action.
  } finally {
    proxy.remove();
  }
};

const getModalViewportMetrics = () => {
  if (typeof window === 'undefined') {
    return {
      viewportWidth: DEFAULT_MODAL_MAX_WIDTH,
      viewportHeight: DEFAULT_MODAL_MAX_HEIGHT,
      margin: MODAL_MARGIN,
      minWidth: MIN_MODAL_WIDTH,
      minHeight: MIN_MODAL_HEIGHT,
    };
  }

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const margin = viewportWidth < 900 ? 12 : MODAL_MARGIN;

  return {
    viewportWidth,
    viewportHeight,
    margin,
    minWidth: Math.min(MIN_MODAL_WIDTH, Math.max(420, viewportWidth - margin * 2)),
    minHeight: Math.min(MIN_MODAL_HEIGHT, Math.max(360, viewportHeight - margin * 2)),
  };
};

const createDefaultModalWindow = (): ModalWindowState => {
  const metrics = getModalViewportMetrics();
  const width = clamp(
    Math.min(DEFAULT_MODAL_MAX_WIDTH, metrics.viewportWidth - metrics.margin * 2),
    metrics.minWidth,
    metrics.viewportWidth - metrics.margin * 2
  );
  const height = clamp(
    Math.min(Math.round(metrics.viewportHeight * 0.9), DEFAULT_MODAL_MAX_HEIGHT),
    metrics.minHeight,
    metrics.viewportHeight - metrics.margin * 2
  );

  return {
    width,
    height,
    x: Math.round((metrics.viewportWidth - width) / 2),
    y: Math.round((metrics.viewportHeight - height) / 2),
  };
};

const createMaximizedModalWindow = (): ModalWindowState => {
  const metrics = getModalViewportMetrics();
  const margin = Math.max(8, metrics.margin - 8);
  const width = Math.max(metrics.minWidth, metrics.viewportWidth - margin * 2);
  const height = Math.max(metrics.minHeight, metrics.viewportHeight - margin * 2);

  return {
    x: margin,
    y: margin,
    width,
    height,
  };
};

const getRecoverableModalPositionBounds = (width: number, height: number) => {
  const metrics = getModalViewportMetrics();
  const visibleWidth = Math.min(MODAL_MIN_VISIBLE_WIDTH, Math.max(1, width));
  const recoverableTopHeight = Math.min(MODAL_RECOVERABLE_TOP_HEIGHT, Math.max(1, height));
  const minX = -width + visibleWidth;
  const maxX = metrics.viewportWidth - visibleWidth;
  const minY = 0;
  const maxY = Math.max(0, metrics.viewportHeight - recoverableTopHeight);

  return {
    minX: Math.min(minX, maxX),
    maxX: Math.max(minX, maxX),
    minY: Math.min(minY, maxY),
    maxY: Math.max(minY, maxY),
  };
};

const clampModalWindowToViewport = (windowState: ModalWindowState): ModalWindowState => {
  const metrics = getModalViewportMetrics();
  const maxWidth = Math.max(metrics.minWidth, metrics.viewportWidth - metrics.margin * 2);
  const maxHeight = Math.max(metrics.minHeight, metrics.viewportHeight - metrics.margin * 2);
  const width = clamp(windowState.width, metrics.minWidth, maxWidth);
  const height = clamp(windowState.height, metrics.minHeight, maxHeight);
  const bounds = getRecoverableModalPositionBounds(width, height);

  return {
    width,
    height,
    x: clamp(windowState.x, bounds.minX, bounds.maxX),
    y: clamp(windowState.y, bounds.minY, bounds.maxY),
  };
};

type ContextMenuState =
  | {
      visible: false;
      x: number;
      y: number;
      kind: 'media' | 'selection';
      selectionText: string;
    }
  | {
      visible: true;
      x: number;
      y: number;
      kind: 'media' | 'selection';
      selectionText: string;
    };

const getLoRADisplay = (lora: string | LoRAInfo): { name: string; weight?: string } => {
  if (typeof lora === 'string') {
    // Some parsers include the weight in the label rather than a separate field.
    const match = lora.match(/^(.*?)\s*\(([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)\)?\s*$/i);
    if (match && match[1].trim() && Number.isFinite(Number(match[2]))) {
      return { name: match[1].trim(), weight: String(Number(Number(match[2]).toFixed(3))) };
    }
    return { name: lora };
  }

  const name = lora.name || lora.model_name || formatMessage(useSettingsStore.getState().language, 'imageViewer.preview.unknownLoRA');
  const weight = lora.weight ?? lora.model_weight;

  return {
    name,
    weight: weight != null && Number.isFinite(weight) ? String(Number(weight.toFixed(3))) : undefined,
  };
};

const formatGenerationTime = (ms: number): string => {
  if (ms < 1000) return `${ms.toFixed(0)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}m ${remainingSeconds}s`;
};

const formatDurationSeconds = (seconds: number): string => {
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return `${seconds.toFixed(2)}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  return `${minutes}m ${remainingSeconds}s`;
};

const formatVRAM = (vramMb: number, gpuDevice?: string | null): string => {
  const vramGb = vramMb / 1024;

  const gpuVramMap: Record<string, number> = {
    '4090': 24, '3090': 24, '3080': 10, '3070': 8, '3060': 12,
    'A100': 40, 'A6000': 48, 'V100': 16,
  };

  let totalVramGb: number | null = null;
  if (gpuDevice) {
    for (const [model, vram] of Object.entries(gpuVramMap)) {
      if (gpuDevice.includes(model)) {
        totalVramGb = vram;
        break;
      }
    }
  }

  if (totalVramGb !== null && vramGb <= totalVramGb) {
    const percentage = ((vramGb / totalVramGb) * 100).toFixed(0);
    return `${vramGb.toFixed(1)} GB / ${totalVramGb} GB (${percentage}%)`;
  }

  return `${vramGb.toFixed(1)} GB`;
};

const SUPPORTED_MEDIA_EXTENSION_REGEX = new RegExp(
  `(${SUPPORTED_MEDIA_EXTENSIONS.map((ext) => ext.replace('.', '\\.')).join('|')})$`,
  'i'
);

const MetadataItem: FC<{ label: string; value?: string | number | any[]; isPrompt?: boolean; labelAction?: React.ReactNode; onCopy?: (value: string) => void | Promise<void | boolean>; renderValue?: (displayValue: string) => React.ReactNode }> = ({ label, value, isPrompt = false, labelAction, onCopy, renderValue }) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
    return null;
  }

  const displayValue = Array.isArray(value) ? value.join(', ') : String(value);

  const handleCopy = async () => {
    if (onCopy) {
      const result = await onCopy(displayValue);
      if (result !== false) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    }
  };

  return (
    <div className="bg-gray-900/50 p-3 rounded-md border border-gray-700/50 relative group hover:bg-gray-800/80 transition-colors">
      <div className="flex justify-between items-start">
        <div className="flex items-center gap-1.5">
          <p className="font-semibold text-gray-400 text-xs uppercase tracking-wider">{label}</p>
          {labelAction}
        </div>
        {onCopy && (
            <motion.button
              onClick={handleCopy}
              whileTap={{ scale: 0.85 }}
              className={`transition-all duration-200 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none rounded-sm ${copied ? 'opacity-100 text-green-400' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 text-gray-400 hover:text-white'}`}
              title={copied ? t('comparison.copied') : t('comparison.copy', { label })}
              aria-label={copied ? t('comparison.copied') : t('comparison.copy', { label })}
            >
                {copied ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            </motion.button>
        )}
      </div>
      {isPrompt ? (
        <pre data-prompt-text className="text-gray-200 whitespace-pre-wrap break-words font-mono text-sm mt-1">{displayValue}</pre>
      ) : (
        <p className="text-gray-200 break-words font-mono text-sm mt-1">{renderValue ? renderValue(displayValue) : displayValue}</p>
      )}
    </div>
  );
};

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const VideoPlayer: React.FC<{
  src: string;
  poster?: string;
  autoPlay?: boolean;
  onContextMenu?: React.MouseEventHandler;
  onLoadedMetadata?: React.ReactEventHandler<HTMLVideoElement>;
  onCanPlay?: React.ReactEventHandler<HTMLVideoElement>;
  onPlaying?: React.ReactEventHandler<HTMLVideoElement>;
  onEnded?: React.ReactEventHandler<HTMLVideoElement>;
  externalPath?: string | null;
  diagnostics?: Omit<MediaDiagnosticsContext, 'mediaKind' | 'src'>;
  hasAudioTrack?: boolean;
}> = ({ src, poster, autoPlay = true, onContextMenu, onLoadedMetadata, onCanPlay, onPlaying, onEnded, externalPath, diagnostics, hasAudioTrack = false }) => {
  const { t } = useTranslation();
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [audioRendererFailed, setAudioRendererFailed] = useState(false);
  const [openError, setOpenError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isHovering, setIsHovering] = useState(false);
  const handleAudioRendererError = useCallback(() => {
    setAudioRendererFailed(true);
    setIsPlaying(false);
  }, []);
  const mediaDiagnostics = useMediaDiagnostics({
    mediaKind: 'video',
    fileName: diagnostics?.fileName ?? '',
    surface: diagnostics?.surface ?? 'image-modal',
    src,
    hasAudioTrack,
    onAudioRendererError: handleAudioRendererError,
  });
  
  const [volume, setVolume] = useState(() => {
    const saved = localStorage.getItem('video_player_volume');
    return saved ? parseFloat(saved) : 1;
  });
  const [isMuted, setIsMuted] = useState(() => {
    return localStorage.getItem('video_player_muted') === 'true';
  });

  const repeatMode = useSettingsStore((state) => state.videoRepeatMode);
  const setRepeatMode = useSettingsStore((state) => state.setVideoRepeatMode);
  const isShuffling = useSettingsStore((state) => state.videoShuffle);
  const setVideoShuffle = useSettingsStore((state) => state.setVideoShuffle);

  useEffect(() => {
    setAudioRendererFailed(false);
    setOpenError(null);
  }, [src]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = isMuted;
      // Native loop only covers "repeat one". It also suppresses the `ended` event, which is
      // what the parent relies on to advance for "repeat all" / shuffle.
      videoRef.current.loop = repeatMode === 'one';
    }
  }, [volume, isMuted, repeatMode]);

  useEffect(() => {
     localStorage.setItem('video_player_volume', volume.toString());
     localStorage.setItem('video_player_muted', isMuted.toString());
  }, [volume, isMuted]);

  const togglePlay = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().catch(console.error);
      } else {
        videoRef.current.pause();
      }
    }
  }, []);

  const toggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setIsMuted(prev => !prev);
  }, []);

  const cycleRepeatMode = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setRepeatMode(repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off');
  }, [repeatMode, setRepeatMode]);

  const toggleShuffle = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setVideoShuffle(!isShuffling);
  }, [isShuffling, setVideoShuffle]);

  const repeatModeLabel = repeatMode === 'one'
    ? t('imageViewer.media.repeatOne')
    : repeatMode === 'all'
      ? t('imageViewer.media.repeatAll')
      : t('imageViewer.media.repeatOff');
  const repeatModeShortLabel = repeatMode === 'one' ? '1' : repeatMode === 'all' ? t('imageViewer.media.all') : t('imageViewer.media.off');
  const repeatModeTitle = repeatMode === 'one'
    ? t('imageViewer.media.repeatOneHint')
    : repeatMode === 'all'
      ? t('imageViewer.media.repeatAllHint')
      : t('imageViewer.media.repeatOffHint');

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVol = parseFloat(e.target.value);
    setVolume(newVol);
    if (newVol > 0 && isMuted) {
      setIsMuted(false);
    }
  };

  const openExternally = useCallback(async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!externalPath) return;
    const result = await window.electronAPI?.openPath?.(externalPath);
    if (!result?.success) {
      setOpenError(result?.error || t('imageViewer.preview.externalFailed'));
    }
  }, [externalPath, t]);

  if (audioRendererFailed) {
    return (
      <div
        ref={containerRef}
        className="relative flex h-full w-full flex-col items-center justify-center gap-5 bg-black p-8 text-center text-gray-100"
        onContextMenu={onContextMenu}
      >
        <div className="rounded-full border border-amber-400/30 bg-amber-400/10 p-6 text-amber-200">
          <AlertTriangle className="h-16 w-16" />
        </div>
        <div>
          <p className="text-lg font-medium text-gray-100">{t('imageViewer.preview.audioFailed')}</p>
          <p className="mt-1 max-w-md text-sm text-gray-400">
            {t('imageViewer.preview.audioServiceFailed')}
          </p>
        </div>
        <button
          type="button"
          onClick={openExternally}
          disabled={!externalPath}
          className="inline-flex items-center gap-2 rounded-md border border-gray-600 bg-gray-800 px-3 py-2 text-sm font-medium text-gray-100 transition-colors hover:border-gray-500 hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ExternalLink className="h-4 w-4" />
          {t('imageViewer.preview.openExternal')}
        </button>
        {openError && <p className="max-w-md text-xs text-red-300">{openError}</p>}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full flex items-center justify-center bg-black group/video"
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      onClick={togglePlay}
      onContextMenu={onContextMenu}
    >
      <video
        ref={videoRef}
        src={src}
        className="max-w-full max-h-full object-contain"
        poster={poster}
        autoPlay={autoPlay}
        preload="metadata"
        playsInline
        onLoadStart={mediaDiagnostics.onLoadStart}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={(event) => {
          mediaDiagnostics.onLoadedMetadata(event);
          handleLoadedMetadata();
          onLoadedMetadata?.(event);
        }}
        onCanPlay={(event) => {
          mediaDiagnostics.onCanPlay(event);
          onCanPlay?.(event);
        }}
        onPlaying={(event) => {
          mediaDiagnostics.onPlaying(event);
          onPlaying?.(event);
        }}
        onPlay={(event) => {
          mediaDiagnostics.onPlay(event);
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onError={mediaDiagnostics.onError}
        onStalled={mediaDiagnostics.onStalled}
        onSuspend={mediaDiagnostics.onSuspend}
        onAbort={mediaDiagnostics.onAbort}
        onEmptied={mediaDiagnostics.onEmptied}
        onEnded={(event) => {
          setIsPlaying(false);
          onEnded?.(event);
        }}
      />

      {/* Center Play Button Overlay (only when paused and not hovering controls) */}
      {!isPlaying && (
        <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
          <button
            type="button"
            aria-label={t('imageViewer.media.playVideo')}
            title={t('imageViewer.media.playVideo')}
            className="bg-black/50 backdrop-blur-sm rounded-full p-4 text-white hover:bg-black/70 transition-all pointer-events-auto cursor-pointer transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            onClick={togglePlay}
          >
            <Play size={48} fill="currentColor" />
          </button>
        </div>
      )}

      {/* Controls Overlay */}
      <div
        className={`absolute bottom-0 left-0 right-0 z-30 p-4 bg-gradient-to-t from-black/90 via-black/60 to-transparent transition-opacity duration-300 ${isHovering || !isPlaying ? 'opacity-100' : 'opacity-0'}`}
        onClick={(e) => e.stopPropagation()} // Prevent clicking controls from toggling play
      >
        {/* Progress Bar */}
        <div className="w-full mb-2 flex items-center gap-2 group/progress">
            <span className="text-xs font-mono text-gray-300">{formatTime(currentTime)}</span>
            <input
                type="range"
                min={0}
                max={duration || 100}
                value={currentTime}
                onChange={handleSeek}
                aria-label={t('imageViewer.media.seekVideo')}
                className="flex-1 h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer hover:h-2 transition-all accent-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            />
            <span className="text-xs font-mono text-gray-300">{formatTime(duration)}</span>
        </div>

        {/* Buttons Row */}
        <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
                <button
                  onClick={togglePlay}
                  className="text-white hover:text-blue-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                  aria-label={isPlaying ? t('imageViewer.media.pauseVideo') : t('imageViewer.media.playVideo')}
                  title={isPlaying ? t('imageViewer.media.pauseVideo') : t('imageViewer.media.playVideo')}
                >
                    {isPlaying ? <Pause size={20} fill="currentColor"/> : <Play size={20} fill="currentColor"/>}
                </button>
                
                <div className="flex items-center gap-2 group/volume">
                    <button
                      onClick={toggleMute}
                      className="text-white hover:text-blue-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
                      aria-label={isMuted || volume === 0 ? t('imageViewer.media.unmute') : t('imageViewer.media.mute')}
                      title={isMuted || volume === 0 ? t('imageViewer.media.unmute') : t('imageViewer.media.mute')}
                    >
                        {isMuted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
                    </button>
                    <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={isMuted ? 0 : volume}
                        onChange={handleVolumeChange}
                        aria-label={t('imageViewer.media.volume')}
                        className="w-0 overflow-hidden group-hover/volume:w-20 transition-all duration-300 h-1 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    />
                </div>
            </div>

            <div className="flex items-center gap-4">
                <button
                  onClick={toggleShuffle}
                  className={`transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded ${isShuffling ? 'text-blue-400' : 'text-gray-400 hover:text-white'}`}
                  title={isShuffling ? t('imageViewer.media.shuffleOn') : t('imageViewer.media.shuffleOff')}
                  aria-label={isShuffling ? t('imageViewer.media.shuffleOn') : t('imageViewer.media.shuffleOff')}
                  aria-pressed={isShuffling}
                >
                    <Shuffle size={18} />
                </button>
                <button
                  onClick={cycleRepeatMode}
                  className={`inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded ${repeatMode === 'off' ? 'text-gray-400 hover:text-white' : 'text-blue-400'}`}
                  title={repeatModeTitle}
                  aria-label={repeatModeLabel}
                >
                    {repeatMode === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
                    <span className="text-[10px] font-semibold">{repeatModeShortLabel}</span>
                </button>
            </div>
        </div>
      </div>
    </div>
  );
};



const translateViewer = (key: MessageKey, values?: Record<string, string | number>) =>
  formatMessage(useSettingsStore.getState().language, key, values);

const ImageModal: React.FC<ImageModalProps> = ({
  modelCamera,
  onUseModelCamera,
  hostMode = 'inline',
  modalId,
  image,
  prefetchPrevious = null,
  prefetchNext = null,
  onClose,
  onFindRelated,
  onFindSimilar,
  onOpenComfyUIWorkflow,
  onOpenImageEditor,
  textureMaps,
  onOpenTextureMap,
  onOpenLineageImage,
  onImageDeleted,
  onImageRenamed,
  onRequestDelete,
  onRequestRename,
  onRequestReparse,
  onRemoveAutoTags,
  onRequestAutoTag,
  onRequestTagSuggestions,
  onRequestGenerate,
  onImageSaved,
  onRequestBatchExport,
  isAlwaysOnTop = false,
  onToggleAlwaysOnTop,
  currentIndex = 0,
  totalImages = 0,
  onNavigateNext,
  onNavigatePrevious,
  onNavigateToIndex,
  onNavigateNextWrapping,
  onNavigateRandom,
  directoryPath,
  isIndexing = false,
  zIndex = 50,
  isActive = true,
  onActivate,
  initialWindowOffset = 0,
  initialWindowState,
  onWindowStateChange,
  isMinimized = false,
  onMinimize,
  startSlideshow = false,
  closeOnSlideshowExit = false,
  diagnosticsFlowId,
  onSlideshowStartAcknowledged,
}) => {
  const { t } = useTranslation();
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imagePositionDraft, setImagePositionDraft] = useState<string | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [newName, setNewName] = useState(image.name.replace(SUPPORTED_MEDIA_EXTENSION_REGEX, ''));
  const [showRawMetadata, setShowRawMetadata] = useState(false);
  const [hydratedRawMetadataImage, setHydratedRawMetadataImage] = useState<IndexedImage | null>(null);
  const [isHydratingRawMetadata, setIsHydratingRawMetadata] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSlideshowMode, setIsSlideshowMode] = useState(false);
  const [isSlideshowPlaying, setIsSlideshowPlaying] = useState(false);
  const [slideshowVideoDuration, setSlideshowVideoDuration] = useState<number | null>(null);
  // Set when repeat-all/shuffle advanced us because a video ended: the item we land on must keep
  // playing even if auto-play is off, otherwise those modes would just park on a paused video.
  const [isChainedPlayback, setIsChainedPlayback] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    x: 0,
    y: 0,
    visible: false,
    kind: 'media',
    selectionText: '',
  });
  const [isCollectionSubmenuOpen, setIsCollectionSubmenuOpen] = useState(false);
  const [isAddToCollectionSubmenuOpen, setIsAddToCollectionSubmenuOpen] = useState(false);
  const [isCollectionModalOpen, setIsCollectionModalOpen] = useState(false);
  const [showDetails, setShowDetails] = useState(true);
  const [showPerformance, setShowPerformance] = useState(true);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isRapidKeyboardNavigating, setIsRapidKeyboardNavigating] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedRawMetadata, setCopiedRawMetadata] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'details' | 'workflow'>('details');
  const [noteActionsHost, setNoteActionsHost] = useState<HTMLDivElement | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(DETAILS_SIDEBAR_DEFAULT_WIDTH);
  const [sidebarHeight, setSidebarHeight] = useState(DETAILS_SIDEBAR_DEFAULT_HEIGHT);
  const [sidebarResizeState, setSidebarResizeState] = useState<DetailsSidebarResizeState>(null);
  const isResizingSidebar = sidebarResizeState !== null;
  const [detailsPlacement, setDetailsPlacement] = useState<'right' | 'bottom'>('right');
  const [isWindowMaximized, setIsWindowMaximized] = useState(false);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [isAdjustmentPanelOpen, setIsAdjustmentPanelOpen] = useState(false);
  const [imageEditRecipe, setImageEditRecipe] = useState<ImageEditRecipe>(DEFAULT_IMAGE_EDIT_RECIPE);
  const [imageEditorTab, setImageEditorTab] = useState<'adjust' | 'crop' | 'transform' | 'enhance'>('adjust');
  const [imageEditSourceDimensions, setImageEditSourceDimensions] = useState<{ width: number; height: number } | null>(null);
  const [displayedImageNaturalSize, setDisplayedImageNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [cropImageBounds, setCropImageBounds] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [editedPreviewUrl, setEditedPreviewUrl] = useState<string | null>(null);
  const [isRenderingEditedPreview, setIsRenderingEditedPreview] = useState(false);
  const [isShowingOriginalForAdjustmentCompare, setIsShowingOriginalForAdjustmentCompare] = useState(false);
  const [isSavingEditedImage, setIsSavingEditedImage] = useState(false);
  const [isFullImageSourceReady, setIsFullImageSourceReady] = useState(false);
  const [externalMediaPath, setExternalMediaPath] = useState<string | null>(null);
  const [modalWindow, setModalWindow] = useState<ModalWindowState>(() => {
    if (initialWindowState) {
      return clampModalWindowToViewport(initialWindowState);
    }

    const defaultWindow = createDefaultModalWindow();
    return clampModalWindowToViewport({
      ...defaultWindow,
      x: defaultWindow.x + initialWindowOffset,
      y: defaultWindow.y + initialWindowOffset,
    });
  });
  const [modalInteraction, setModalInteraction] = useState<ModalInteractionState>({ mode: 'idle' });
  const modalShellRef = useRef<HTMLDivElement>(null);
  const modalWindowRef = useRef<ModalWindowState>(modalWindow);
  const liveModalWindowRef = useRef<ModalWindowState>(modalWindow);
  const modalPaintFrameRef = useRef<number | null>(null);
  const keyboardNavigationFrameRef = useRef<number | null>(null);
  const pendingKeyboardNavigationRef = useRef<'next' | 'previous' | null>(null);
  const keyboardNavigationIdleTimeoutRef = useRef<number | null>(null);
  const isRapidKeyboardNavigatingRef = useRef(false);
  // Which way the user is travelling, so the neighbour prefetch can spend its budget ahead of
  // them instead of splitting it evenly. Forward until they tell us otherwise.
  const navigationDirectionRef = useRef<'next' | 'previous'>('next');
  const onWindowStateChangeRef = useRef(onWindowStateChange);
  const lastReportedWindowStateRef = useRef<ModalWindowState | null>(null);
  const slideshowTimeoutRef = useRef<number | null>(null);
  const fullImageElementRef = useRef<HTMLImageElement>(null);
  const cropDragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startRect: NonNullable<ImageEditRecipe['crop']['rect']>;
  } | null>(null);
  const restoredModalWindowRef = useRef<ModalWindowState | null>(null);
  const isMinimizeAnimatingRef = useRef(false);
  const wasMinimizedRef = useRef(isMinimized);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const canDragExternally = typeof window !== 'undefined' && !!window.electronAPI?.startFileDrag;
  const enableAnimations = useSettingsStore((state) => state.enableAnimations);
  const slideshowIntervalSeconds = useSettingsStore((state) => state.slideshowIntervalSeconds);
  const slideshowShowFilename = useSettingsStore((state) => state.slideshowShowFilename);
  const autoPlayMedia = useSettingsStore((state) => state.autoPlayMedia);
  const imageViewerDefaultZoom = useSettingsStore((state) => state.imageViewerDefaultZoom);
  const setImageViewerDefaultZoom = useSettingsStore((state) => state.setImageViewerDefaultZoom);
  // A running slideshow and a repeat-all/shuffle chain both imply continuous playback, so they
  // start the media regardless of the auto-play preference.
  const shouldAutoPlayMedia = autoPlayMedia || isChainedPlayback || (isSlideshowMode && isSlideshowPlaying);
  const modalProfilerOnRender = useMemo(() => createProfilerOnRender('ImageModal'), []);
  const hasMarkedModalShellRef = useRef(false);
  const hasMarkedPreviewVisibleRef = useRef(false);
  const hasMarkedFullMediaReadyRef = useRef(false);
  const isNativeWindow = hostMode === 'native-window';
  const isFullViewportModal = isFullscreen || isSlideshowMode;

  useEffect(() => {
    if (!isNativeWindow) {
      return;
    }
    document.title = `${image.name} — Image MetaHub`;
  }, [image.name, isNativeWindow]);

  useEffect(() => {
    if (!isMinimized) {
      isMinimizeAnimatingRef.current = false;
    }
  }, [isMinimized]);

  useEffect(() => {
    hasMarkedModalShellRef.current = false;
    hasMarkedPreviewVisibleRef.current = false;
    hasMarkedFullMediaReadyRef.current = false;
  }, [diagnosticsFlowId, image.id]);

  useLayoutEffect(() => {
    const wasMinimized = wasMinimizedRef.current;
    wasMinimizedRef.current = isMinimized;

    if (isMinimized || !wasMinimized || shouldSkipWindowAnimation(enableAnimations)) {
      return;
    }

    const modalElement = modalShellRef.current;
    const targetElement = getFooterWindowElement(modalId);

    if (!modalElement || !targetElement) {
      return;
    }

    const modalRect = modalElement.getBoundingClientRect();
    const targetRect = targetElement.getBoundingClientRect();

    modalElement.style.pointerEvents = 'none';
    modalElement.style.opacity = '0';

    const restoreModalInteractivity = () => {
      modalElement.style.pointerEvents = '';
      modalElement.style.opacity = '';
    };

    void animateWindowProxy(targetRect, modalRect, zIndex).then(restoreModalInteractivity, restoreModalInteractivity);
  }, [enableAnimations, isMinimized, modalId, zIndex]);

  const [zoom, setZoom] = useState(1);
  const [viewerZoomMode, setViewerZoomMode] = useState<ViewerZoomMode>(() => imageViewerDefaultZoom);
  const [windowZoomFactor, setWindowZoomFactor] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const { copyToA1111, isCopying, copyStatus } = useCopyToA1111();
  const { generateWithA1111, isGenerating: isGeneratingLocalA1111, generateStatus: localGenerateStatus } = useGenerateWithA1111();

  const { copyToComfyUI, isCopying: isCopyingComfyUI, copyStatus: copyStatusComfyUI } = useCopyToComfyUI();
  const {
    generateWithComfyUI,
    isGenerating: isGeneratingLocalComfyUI,
    generateStatus: localGenerateStatusComfyUI,
  } = useGenerateWithComfyUI();

  // The generation queue runner only lives in the main renderer. When this modal is
  // hosted in a detached window, `onRequestGenerate` ships the request there instead
  // of enqueueing into a local store that nothing would ever drain.
  const [forwardedGenerate, setForwardedGenerate] = useState<{
    provider: 'a1111' | 'comfyui';
    isGenerating: boolean;
    status: { success: boolean; message: string } | null;
  } | null>(null);

  const runGenerateRequest = useCallback(async (
    provider: 'a1111' | 'comfyui',
    // Built lazily so the inline host never pays for serializing the request.
    buildRequest: () => Promise<ImageViewerGenerateRequest> | ImageViewerGenerateRequest,
    runLocally: () => Promise<void>,
  ) => {
    if (!onRequestGenerate) {
      await runLocally();
      return;
    }

    setForwardedGenerate({ provider, isGenerating: true, status: null });
    let status: { success: boolean; message: string };
    try {
      const result = await onRequestGenerate(await buildRequest());
      status = result.success
        ? { success: true, message: translateViewer('imageViewer.details.queued') }
        : { success: false, message: result.error || translateViewer('imageViewer.details.queueFailed') };
    } catch (error) {
      status = {
        success: false,
        message: error instanceof Error ? error.message : translateViewer('imageViewer.details.queueFailed'),
      };
    }
    setForwardedGenerate({ provider, isGenerating: false, status });
    setTimeout(() => setForwardedGenerate(null), TEMPORARY_STATUS_TIMEOUT_MS);
  }, [onRequestGenerate]);

  const isGenerating = isGeneratingLocalA1111
    || Boolean(forwardedGenerate?.provider === 'a1111' && forwardedGenerate.isGenerating);
  const generateStatus = forwardedGenerate?.provider === 'a1111'
    ? forwardedGenerate.status
    : localGenerateStatus;
  const isGeneratingComfyUI = isGeneratingLocalComfyUI
    || Boolean(forwardedGenerate?.provider === 'comfyui' && forwardedGenerate.isGenerating);
  const generateStatusComfyUI = forwardedGenerate?.provider === 'comfyui'
    ? forwardedGenerate.status
    : localGenerateStatusComfyUI;

  const { addImage, comparisonCount } = useImageComparison();
  const { isReparsing, reparseImages } = useReparseMetadata();

  const { canUseA1111, canUseComfyUI, canUseComparison, canUseBatchExport, canUseImageEditor, canUseDuringTrialOrPro, showProModal, initialized } = useFeatureAccess();
  const { a1111Enabled, comfyUIEnabled, singleVisibleProvider } = useGenerationProviderAvailability();

  const toggleFavorite = useImageStore((state) => state.toggleFavorite);
  const setImageRating = useImageStore((state) => state.setImageRating);
  const addTagToImage = useImageStore((state) => state.addTagToImage);
  const removeTagFromImage = useImageStore((state) => state.removeTagFromImage);
  const removeAutoTagFromImage = useImageStore((state) => state.removeAutoTagFromImage);
  const startAutoTaggingForImage = useImageStore((state) => state.startAutoTaggingForImage);
  const isAutoTagging = useImageStore((state) => state.isAutoTagging);
  const autoTaggingImageId = useImageStore((state) => state.autoTaggingImageId);
  const availableTags = useImageStore((state) => state.availableTags);
  const setSearchQuery = useImageStore((state) => state.setSearchQuery);
  const recentTags = useImageStore((state) => state.recentTags);
  const setSelectedImage = useImageStore((state) => state.setSelectedImage);
  const setPreviewImage = useImageStore((state) => state.setPreviewImage);
  const collections = useImageStore((state) => state.collections);
  const createCollection = useImageStore((state) => state.createCollection);
  const addImagesToCollection = useImageStore((state) => state.addImagesToCollection);
  const addImages = useImageStore((state) => state.addImages);
  const mergeImages = useImageStore((state) => state.mergeImages);
  const setImageThumbnail = useImageStore((state) => state.setImageThumbnail);
  const setError = useImageStore((state) => state.setError);
  const setSuccess = useImageStore((state) => state.setSuccess);
  const directories = useImageStore((state) => state.directories);
  const scanSubfolders = useImageStore((state) => state.scanSubfolders);
  const filteredImages = useImageStore((state) => state.filteredImages);
  const allImages = useImageStore((state) => state.images);
  const selectedImages = useImageStore((state) => state.selectedImages);
  const activeImageScope = useImageStore((state) => state.activeImageScope);
  const selectedNodes = useImageStore((state) => state.selectedNodes);
  const clusterNavigationContext = useImageStore((state) => state.clusterNavigationContext);

  const [isMetadataEditorOpen, setIsMetadataEditorOpen] = useState(false);
  const [isBatchExportModalOpen, setIsBatchExportModalOpen] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [requestedAutoTagImageId, setRequestedAutoTagImageId] = useState<string | null>(null);
  const [autoTagError, setAutoTagError] = useState<{ imageId: string; message: string } | null>(null);

  const imageFromStore = useImageStore(
    useCallback(
      (state) => state.images.find((candidate) => candidate.id === image.id),
      [image.id]
    )
  );
  const liveImage = imageFromStore ?? image;
  const { metadata: shadowMetadata, isLoading: isShadowLoading, error: shadowError, saveMetadata: saveShadowMetadata, deleteMetadata: deleteShadowMetadata } = useShadowMetadata(liveImage);
  const blockExtraction = usePromptBlockExtraction();
  const selectedBlockTextRef = useRef<string | null>(null);
  const thumbnail = useResolvedThumbnail(liveImage);
  const isVideo = isVideoFileName(image.name, image.fileType);
  const isAudio = isAudioFileName(image.name, image.fileType);
  const isModel3D = isModel3DFileName(image.name, image.fileType);
  const isExr = isExrFileName(liveImage.name);
  const isPlayableMedia = isVideo || isAudio || isModel3D || isExr;
  const canEditImage = !isPlayableMedia && canEditRasterFile(liveImage.name);
  const canOverwriteEditedImage = canEditImage && getFileExtension(liveImage.name) === '.png';
  const showA1111Actions = !isPlayableMedia && a1111Enabled;
  const showComfyUIActions = !isPlayableMedia && comfyUIEnabled;
  const showComfyUIContext = !isVideo && !isAudio && comfyUIEnabled;
  const a1111GenerateLabel = singleVisibleProvider?.id === 'a1111' ? translateViewer('imageViewer.preview.generate') : 'Generate with A1111';
  const currentTags = liveImage.tags || [];
  const currentAutoTags = liveImage.autoTags || [];
  const currentIsFavorite = liveImage.isFavorite ?? false;
  const currentRating = liveImage.rating ?? null;
  const isRejected = currentTags.includes('rejected');
  const tagSuggestionLimit = useSettingsStore((state) => state.tagSuggestionLimit);
  const recentTagChipLimit = useSettingsStore((state) => state.recentTagChipLimit);
  const comfyUIServerUrl = useSettingsStore((state) => state.comfyUIServerUrl);
  const preferredThumbnailUrl = thumbnail?.thumbnailUrl ?? null;
  const recentTagSuggestions = useMemo(() => getRecentTagChips({
    recentTags,
    excludedTags: currentTags,
    limit: recentTagChipLimit,
  }), [currentTags, recentTagChipLimit, recentTags]);
  const createdAtLabel = useMemo(() => new Date(image.lastModified).toLocaleString(), [image.lastModified]);
  const exportScopeImages = useMemo(() => {
    const scopedImages = useImageStore.getState().getScopedFilteredImages();
    const candidateScopes = [
      clusterNavigationContext,
      scopedImages,
      filteredImages,
    ].filter((scope): scope is IndexedImage[] => Array.isArray(scope) && scope.length > 0);

    for (const scope of candidateScopes) {
      if (scope.some((candidate) => candidate.id === liveImage.id)) {
        return scope;
      }
    }

    return [liveImage];
  }, [activeImageScope, selectedNodes, clusterNavigationContext, filteredImages, liveImage]);
  const exportSelectionIds = useMemo(() => {
    if (selectedImages.has(liveImage.id)) {
      return new Set(selectedImages);
    }

    return new Set([liveImage.id]);
  }, [liveImage.id, selectedImages]);

  const [tagInput, setTagInput] = useState('');
  const [remoteAvailableTags, setRemoteAvailableTags] = useState<TagInfo[]>([]);
  const [isMediaOverlayVisible, setIsMediaOverlayVisible] = useState(false);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const imageContainerRef = useRef<HTMLDivElement>(null);
  const mediaOverlayHideTimeoutRef = useRef<number | null>(null);
  const previewKeymap = useSettingsStore((state) => state.keymap.preview as Record<string, string> | undefined);
  const globalKeymap = useSettingsStore((state) => state.keymap.global as Record<string, string> | undefined);
  const toggleFullscreenKeybinding = previewKeymap?.toggleFullscreenInViewer || 'alt+enter';
  const isWindowInteractionActive = modalInteraction.mode !== 'idle';
  const showSidebar = !isFullViewportModal && !isSidebarCollapsed && !isRapidKeyboardNavigating;
  const showSidebarOnBottom = showSidebar && detailsPlacement === 'bottom';
  const showSidebarOnRight = showSidebar && detailsPlacement === 'right';
  const imageFullPath = directoryPath
    ? `${directoryPath}${/[\\/]$/.test(directoryPath) ? '' : '\\'}${image.name}`
    : image.name;
  const mediaOverlayVisibilityClass = isMediaOverlayVisible ? 'opacity-100' : 'opacity-0 pointer-events-none';
  const normalizedImageEditRecipe = useMemo(
    () => normalizeImageEditRecipe(imageEditRecipe, imageEditSourceDimensions || undefined),
    [imageEditRecipe, imageEditSourceDimensions]
  );
  const hasImageEditChanges = hasImageEditRecipeChanges(normalizedImageEditRecipe);
  const imageEditOutputDimensions = useMemo(
    () => imageEditSourceDimensions
      ? getImageEditOutputDimensions(normalizedImageEditRecipe, imageEditSourceDimensions)
      : null,
    [imageEditSourceDimensions, normalizedImageEditRecipe]
  );
  const shouldShowEditedPreview =
    canEditImage &&
    hasImageEditChanges &&
    !isShowingOriginalForAdjustmentCompare &&
    !(imageEditorTab === 'crop' && normalizedImageEditRecipe.crop.enabled);
  // Resolved during render, not in an effect: an effect runs after paint, which would cost the
  // frame this whole path exists to save. When the neighbour prefetch already decoded this
  // source, the <img> can swap straight to it in the same commit as the image id change.
  const warmFullImageUrl = useMemo(() => {
    if (isPlayableMedia) {
      return null;
    }

    const cachedUrl = mediaSourceCache.peek(liveImage, directoryPath);
    return cachedUrl && mediaDecodeCache.isWarm(cachedUrl) ? cachedUrl : null;
  }, [liveImage, directoryPath, isPlayableMedia]);
  const displayedImageUrl = shouldShowEditedPreview && editedPreviewUrl
    ? editedPreviewUrl
    : (warmFullImageUrl ?? imageUrl);

  useLayoutEffect(() => {
    setDisplayedImageNaturalSize(null);
  }, [displayedImageUrl]);

  useEffect(() => {
    let isMounted = true;
    setExternalMediaPath(null);

    const resolveExternalMediaPath = async () => {
      if (!isPlayableMedia) {
        return;
      }

      const handlePath = window.electronAPI ? getElectronAbsoluteMediaPath(liveImage) : null;
      if (handlePath) {
        if (isMounted) setExternalMediaPath(handlePath);
        return;
      }

      if (!directoryPath || !window.electronAPI?.joinPaths) {
        return;
      }

      const joined = await window.electronAPI.joinPaths(directoryPath, getRelativeImagePath(liveImage));
      if (isMounted && joined.success && joined.path) {
        setExternalMediaPath(joined.path);
      }
    };

    void resolveExternalMediaPath();

    return () => {
      isMounted = false;
    };
  }, [directoryPath, isPlayableMedia, liveImage]);

  const cropOverlayStyle = useMemo(() => {
    const rect = normalizedImageEditRecipe.crop.rect;
    if (!cropImageBounds || !imageEditSourceDimensions || !rect) {
      return null;
    }

    const scaleX = cropImageBounds.width / Math.max(1, imageEditSourceDimensions.width);
    const scaleY = cropImageBounds.height / Math.max(1, imageEditSourceDimensions.height);
    return {
      left: cropImageBounds.left + (rect.x * scaleX),
      top: cropImageBounds.top + (rect.y * scaleY),
      width: rect.width * scaleX,
      height: rect.height * scaleY,
    };
  }, [cropImageBounds, imageEditSourceDimensions, normalizedImageEditRecipe.crop.rect]);
  const showCropOverlay =
    canEditImage &&
    imageEditorTab === 'crop' &&
    normalizedImageEditRecipe.crop.enabled &&
    cropOverlayStyle;
  const rawMetadataImage = hydratedRawMetadataImage?.id === liveImage.id ? hydratedRawMetadataImage : liveImage;

  const ensureFullRawMetadata = useCallback(async (
    options: RawMetadataHydrationOptions = {},
  ): Promise<IndexedImage> => {
    if (!options.force && hydratedRawMetadataImage?.id === liveImage.id) {
      return hydratedRawMetadataImage;
    }
    if (!options.force && !hasCompactedRuntimeMetadata(liveImage)) {
      return liveImage;
    }

    setIsHydratingRawMetadata(true);
    try {
      const hydrated = await hydrateImageRawMetadata(liveImage, directoryPath, options);
      setHydratedRawMetadataImage(hydrated);
      return hydrated;
    } finally {
      setIsHydratingRawMetadata(false);
    }
  }, [directoryPath, hydratedRawMetadataImage, liveImage]);

  // Checkpoint/LoRA references for on-demand Civitai links. Extraction is
  // local-only (reads the raw metadata); the network lookup happens on click.
  // Runtime metadata is compacted for large payloads (the params string, where
  // hashes live, is stripped), so hydrate on demand before extracting.
  const [resourceRefs, setResourceRefs] = useState<ResourceRef[]>([]);
  useEffect(() => {
    let cancelled = false;
    const immediate = extractResourceRefs(rawMetadataImage?.metadata);
    if (immediate.length > 0) {
      setResourceRefs(immediate);
      return;
    }
    if (hasCompactedRuntimeMetadata(liveImage)) {
      ensureFullRawMetadata().then((full) => {
        if (!cancelled) setResourceRefs(extractResourceRefs(full.metadata));
      });
    } else {
      setResourceRefs([]);
    }
    return () => {
      cancelled = true;
    };
  }, [liveImage.id, rawMetadataImage, ensureFullRawMetadata]);

  useEffect(() => {
    setImageEditRecipe(DEFAULT_IMAGE_EDIT_RECIPE);
    setImageEditorTab('adjust');
    setImageEditSourceDimensions(null);
    setCropImageBounds(null);
    setEditedPreviewUrl(null);
    setIsRenderingEditedPreview(false);
    setIsShowingOriginalForAdjustmentCompare(false);
    setIsAdjustmentPanelOpen(false);
    setHydratedRawMetadataImage(null);
    setIsHydratingRawMetadata(false);
  }, [image.id]);

  useEffect(() => () => {
    if (editedPreviewUrl) {
      URL.revokeObjectURL(editedPreviewUrl);
    }
  }, [editedPreviewUrl]);

  useEffect(() => {
    if (!canEditImage || !hasImageEditChanges || !isFullImageSourceReady) {
      setEditedPreviewUrl((current) => {
        if (current) {
          URL.revokeObjectURL(current);
        }
        return null;
      });
      setIsRenderingEditedPreview(false);
      return;
    }

    let canceled = false;
    setIsRenderingEditedPreview(true);
    const timeoutId = window.setTimeout(async () => {
      try {
        const editableSource = await mediaSourceCache.getRendererOwnedObjectUrl(liveImage, directoryPath);
        const blob = await renderEditedImageToPngBlob(editableSource.url, normalizedImageEditRecipe);
        if (canceled) {
          editableSource.revoke();
          return;
        }
        const nextUrl = URL.createObjectURL(blob);
        setEditedPreviewUrl((current) => {
          if (current) {
            URL.revokeObjectURL(current);
          }
          return nextUrl;
        });
        editableSource.revoke();
      } catch (error) {
        if (!canceled) {
          console.warn('[ImageModal] Failed to render edited preview:', error);
        }
      } finally {
        if (!canceled) {
          setIsRenderingEditedPreview(false);
        }
      }
    }, 120);

    return () => {
      canceled = true;
      window.clearTimeout(timeoutId);
    };
  }, [
    canEditImage,
    directoryPath,
    hasImageEditChanges,
    isFullImageSourceReady,
    liveImage,
    normalizedImageEditRecipe,
  ]);

  useEffect(() => {
    const mountStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    markPerformanceFlow(diagnosticsFlowId, 'mounted', {
      imageId: image.id,
      isMinimized,
      isPlayableMedia,
    });

    window.requestAnimationFrame(() => {
      if (!hasMarkedModalShellRef.current) {
        hasMarkedModalShellRef.current = true;
        markPerformanceFlow(diagnosticsFlowId, 'shell-visible', {
          imageId: image.id,
          isMinimized,
          isPlayableMedia,
        });
      }

      recordPerformanceDuration('modal.shell-visible', (typeof performance !== 'undefined' ? performance.now() : Date.now()) - mountStartedAt, {
        imageId: image.id,
        isMinimized,
        isPlayableMedia,
      });
    });
  }, [diagnosticsFlowId, image.id, isMinimized, isPlayableMedia]);

  useEffect(() => {
    if (contextMenu.visible) {
      return;
    }

    setIsCollectionSubmenuOpen(false);
    setIsAddToCollectionSubmenuOpen(false);
  }, [contextMenu.visible]);

  const applyModalWindowStyles = useCallback((windowState: ModalWindowState) => {
    if (isFullViewportModal || isNativeWindow || !modalShellRef.current) {
      return;
    }

    modalShellRef.current.style.left = `${windowState.x}px`;
    modalShellRef.current.style.top = `${windowState.y}px`;
    modalShellRef.current.style.width = `${windowState.width}px`;
    modalShellRef.current.style.height = `${windowState.height}px`;
  }, [isFullViewportModal, isNativeWindow]);

  const scheduleModalWindowPaint = useCallback((windowState: ModalWindowState) => {
    liveModalWindowRef.current = windowState;

    if (typeof window === 'undefined' || modalPaintFrameRef.current !== null) {
      return;
    }

    modalPaintFrameRef.current = window.requestAnimationFrame(() => {
      modalPaintFrameRef.current = null;
      applyModalWindowStyles(liveModalWindowRef.current);
    });
  }, [applyModalWindowStyles]);

  const setFullscreenMode = useCallback(async (nextIsFullscreen: boolean) => {
    if (window.electronAPI?.setFullscreen) {
      const result = await window.electronAPI.setFullscreen(nextIsFullscreen);
      if (result.success) {
        setIsFullscreen(result.isFullscreen ?? nextIsFullscreen);
      }
      return;
    }

    if (window.electronAPI?.toggleFullscreen) {
      const stateResult = await window.electronAPI.getFullscreenState?.();
      const currentFullscreenState = stateResult?.success
        ? Boolean(stateResult.isFullscreen)
        : isFullscreen;

      if (currentFullscreenState !== nextIsFullscreen) {
        const result = await window.electronAPI.toggleFullscreen();
        if (result.success) {
          setIsFullscreen(result.isFullscreen ?? nextIsFullscreen);
        }
        return;
      }

      setIsFullscreen(currentFullscreenState);
      return;
    }

    try {
      if (nextIsFullscreen) {
        await modalShellRef.current?.requestFullscreen?.();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
      setIsFullscreen(nextIsFullscreen);
    } catch (error) {
      console.warn('Unable to toggle native fullscreen, using viewer fullscreen fallback:', error);
      setIsFullscreen(nextIsFullscreen);
    }
  }, [isFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    await setFullscreenMode(!isFullscreen);
  }, [isFullscreen, setFullscreenMode]);

  const clearMediaOverlayHideTimer = useCallback(() => {
    if (typeof window === 'undefined' || mediaOverlayHideTimeoutRef.current === null) {
      return;
    }

    window.clearTimeout(mediaOverlayHideTimeoutRef.current);
    mediaOverlayHideTimeoutRef.current = null;
  }, []);

  const revealMediaOverlay = useCallback(() => {
    setIsMediaOverlayVisible(true);
    clearMediaOverlayHideTimer();

    if (typeof window === 'undefined') {
      return;
    }

    mediaOverlayHideTimeoutRef.current = window.setTimeout(() => {
      setIsMediaOverlayVisible(false);
      mediaOverlayHideTimeoutRef.current = null;
    }, 1500);
  }, [clearMediaOverlayHideTimer]);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const unsubscribeFullscreenChanged = window.electronAPI?.onFullscreenChanged?.((data) => {
      setIsFullscreen(data.isFullscreen ?? false);
    });

    const unsubscribeFullscreenStateCheck = window.electronAPI?.onFullscreenStateCheck?.((data) => {
      setIsFullscreen(data.isFullscreen ?? false);
    });

    const handleBrowserFullscreenChange = () => {
      if (!window.electronAPI) {
        setIsFullscreen(Boolean(document.fullscreenElement));
      }
    };

    document.addEventListener('fullscreenchange', handleBrowserFullscreenChange);

    return () => {
      unsubscribeFullscreenChanged?.();
      unsubscribeFullscreenStateCheck?.();
      document.removeEventListener('fullscreenchange', handleBrowserFullscreenChange);
    };
  }, [isActive]);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const shouldStartFullscreen = sessionStorage.getItem('openImageFullscreen') === 'true';
    if (shouldStartFullscreen) {
      sessionStorage.removeItem('openImageFullscreen');
      setTimeout(() => {
        if (window.electronAPI?.toggleFullscreen) {
          window.electronAPI.toggleFullscreen().then((result) => {
            if (result?.success) {
              setIsFullscreen(result.isFullscreen ?? false);
            }
          });
        }
      }, 100);
    }
  }, [isActive]);

  useEffect(() => {
    if (!isActive || !startSlideshow) {
      return;
    }

    onSlideshowStartAcknowledged?.();
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSlideshowVideoDuration(null);
    setIsSlideshowMode(true);
    setIsSlideshowPlaying(totalImages > 1);
    setFullscreenMode(true).catch((error) => {
      console.error('Failed to enter slideshow fullscreen:', error);
    });
  }, [isActive, onSlideshowStartAcknowledged, setFullscreenMode, startSlideshow, totalImages]);

  useEffect(() => {
    onWindowStateChangeRef.current = onWindowStateChange;
  }, [onWindowStateChange]);

  useEffect(() => {
    modalWindowRef.current = modalWindow;
    liveModalWindowRef.current = modalWindow;
    applyModalWindowStyles(modalWindow);

    const lastReported = lastReportedWindowStateRef.current;
    if (
      lastReported &&
      lastReported.x === modalWindow.x &&
      lastReported.y === modalWindow.y &&
      lastReported.width === modalWindow.width &&
      lastReported.height === modalWindow.height
    ) {
      return;
    }

    lastReportedWindowStateRef.current = modalWindow;
    onWindowStateChangeRef.current?.(modalWindow);
  }, [applyModalWindowStyles, modalWindow]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && modalPaintFrameRef.current !== null) {
        window.cancelAnimationFrame(modalPaintFrameRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isFullViewportModal || isNativeWindow) {
      return;
    }

    const handleResize = () => {
      if (isWindowMaximized) {
        setModalWindow(createMaximizedModalWindow());
        return;
      }

      setModalWindow((current) => clampModalWindowToViewport(current));
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isFullViewportModal, isNativeWindow, isWindowMaximized]);

  useEffect(() => {
    if (isFullViewportModal || modalInteraction.mode === 'idle') {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      event.preventDefault();
      const metrics = getModalViewportMetrics();
      const currentWindow = liveModalWindowRef.current;

      if (modalInteraction.mode === 'drag') {
        const bounds = getRecoverableModalPositionBounds(currentWindow.width, currentWindow.height);

        scheduleModalWindowPaint({
          ...currentWindow,
          x: clamp(
            modalInteraction.initialX + (event.clientX - modalInteraction.startX),
            bounds.minX,
            bounds.maxX
          ),
          y: clamp(
            modalInteraction.initialY + (event.clientY - modalInteraction.startY),
            bounds.minY,
            bounds.maxY
          ),
        });
        return;
      }

      const deltaX = event.clientX - modalInteraction.startX;
      const deltaY = event.clientY - modalInteraction.startY;
      const resizeFromLeft =
        modalInteraction.direction === 'left' ||
        modalInteraction.direction === 'top-left' ||
        modalInteraction.direction === 'bottom-left';
      const resizeFromRight =
        modalInteraction.direction === 'right' ||
        modalInteraction.direction === 'top-right' ||
        modalInteraction.direction === 'bottom-right';
      const resizeFromTop =
        modalInteraction.direction === 'top' ||
        modalInteraction.direction === 'top-left' ||
        modalInteraction.direction === 'top-right';
      const resizeFromBottom =
        modalInteraction.direction === 'bottom' ||
        modalInteraction.direction === 'bottom-left' ||
        modalInteraction.direction === 'bottom-right';

      let nextX = modalInteraction.initialX;
      let nextY = modalInteraction.initialY;
      let nextWidth = modalInteraction.initialWidth;
      let nextHeight = modalInteraction.initialHeight;

      if (resizeFromLeft) {
        nextX = clamp(
          modalInteraction.initialX + deltaX,
          -modalInteraction.initialWidth + MODAL_MIN_VISIBLE_WIDTH,
          modalInteraction.initialX + modalInteraction.initialWidth - metrics.minWidth
        );
        nextWidth = modalInteraction.initialWidth - (nextX - modalInteraction.initialX);
      }

      if (resizeFromRight) {
        nextWidth = clamp(
          modalInteraction.initialWidth + deltaX,
          metrics.minWidth,
          metrics.viewportWidth - metrics.margin - modalInteraction.initialX
        );
      }

      if (resizeFromTop) {
        nextY = clamp(
          modalInteraction.initialY + deltaY,
          0,
          modalInteraction.initialY + modalInteraction.initialHeight - metrics.minHeight
        );
        nextHeight = modalInteraction.initialHeight - (nextY - modalInteraction.initialY);
      }

      if (resizeFromBottom) {
        nextHeight = clamp(
          modalInteraction.initialHeight + deltaY,
          metrics.minHeight,
          metrics.viewportHeight - metrics.margin - modalInteraction.initialY
        );
      }

      scheduleModalWindowPaint({
        x: nextX,
        y: nextY,
        width: nextWidth,
        height: nextHeight,
      });
    };

    const handlePointerUp = () => {
      if (typeof window !== 'undefined' && modalPaintFrameRef.current !== null) {
        window.cancelAnimationFrame(modalPaintFrameRef.current);
        modalPaintFrameRef.current = null;
        applyModalWindowStyles(liveModalWindowRef.current);
      }

      setModalWindow(clampModalWindowToViewport(liveModalWindowRef.current));
      setModalInteraction({ mode: 'idle' });
    };

    const previousUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [applyModalWindowStyles, isFullViewportModal, modalInteraction, scheduleModalWindowPaint]);

  const nMeta: BaseMetadata | undefined = getUsableNormalizedMetadata(liveImage);
  const hasShadowEdits = Object.entries(shadowMetadata ?? {}).some(([key, value]) =>
    value !== undefined && !['imageId', 'assetId', 'persistenceVersion', 'updatedAt'].includes(key),
  );
  useEffect(() => {
    if (!hasShadowEdits && !isShadowLoading) setShowOriginal(false);
  }, [hasShadowEdits, isShadowLoading]);
  const canFindSimilar = Boolean(nMeta?.prompt) && Boolean(onFindSimilar);
  const effectiveMetadata = buildEffectiveMetadata(nMeta, shadowMetadata, showOriginal);
  const { isPromptSaved, isBookmarkPending, togglePromptBookmark } = usePromptBookmark(effectiveMetadata?.prompt, effectiveMetadata?.negativePrompt);

  // The single checkpoint reference (if any) links the "Model" value.
  const checkpointRef = useMemo(
    () => resourceRefs.find((ref) => ref.type === 'checkpoint'),
    [resourceRefs],
  );
  // LoRA refs keyed by normalized name so a displayed LoRA can be matched to its
  // reference; unmatched LoRAs simply render as plain text.
  const loraRefByName = useMemo(() => {
    const map = new Map<string, ResourceRef>();
    for (const ref of resourceRefs) {
      if (ref.type === 'lora') map.set(normalizeResourceName(ref.name), ref);
    }
    return map;
  }, [resourceRefs]);

  const generationImage = useMemo<IndexedImage>(() => (
    effectiveMetadata
      ? {
          ...liveImage,
          metadata: {
            ...liveImage.metadata,
            normalizedMetadata: effectiveMetadata,
          },
        }
      : liveImage
  ), [effectiveMetadata, liveImage]);
  const effectiveDuration = shadowMetadata?.duration ?? (nMeta as any)?.video?.duration_seconds ?? (nMeta as any)?.audio?.duration_seconds;
  const editorInitialMetadata = useMemo<MetadataEditorDraft | null>(() => {
    const editableFields = getEditableMetadataFields(nMeta, shadowMetadata);
    return {
      imageId: liveImage.id,
      updatedAt: shadowMetadata?.updatedAt ?? Date.now(),
      ...editableFields,
    };
  }, [liveImage.id, nMeta, shadowMetadata]);


  const videoInfo = (nMeta as any)?.video;
  const audioInfo = (nMeta as any)?.audio;
  const motionModel = (nMeta as any)?.motion_model;

  useEffect(() => {
    if (!showComfyUIContext || !nMeta) {
      setSidebarTab('details');
    }
  }, [nMeta, showComfyUIContext]);

  const beginWindowDrag = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (isFullViewportModal || isWindowMaximized || event.button !== 0) {
      return;
    }

    const currentWindow = modalWindowRef.current;
    event.preventDefault();
    setModalInteraction({
      mode: 'drag',
      startX: event.clientX,
      startY: event.clientY,
      initialX: currentWindow.x,
      initialY: currentWindow.y,
    });
  }, [isFullViewportModal, isWindowMaximized]);

  const shouldStartWindowDrag = useCallback((target: EventTarget | null) => {
    if (!(target instanceof Element)) {
      return false;
    }

    return !target.closest([
      '[data-no-window-drag="true"]',
      '[data-window-drag-region="details"]',
      '[data-resize-handle="true"]',
      'button',
      'input',
      'textarea',
      'select',
      'option',
      'a',
      'label',
      'summary',
      '[role="button"]',
      '[role="link"]',
      'img',
      'video',
      'canvas',
    ].join(', '));
  }, []);

  const handleWindowSurfacePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!shouldStartWindowDrag(event.target)) {
      return;
    }

    beginWindowDrag(event);
  }, [beginWindowDrag, shouldStartWindowDrag]);

  const handleImageContainerPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    revealMediaOverlay();

    if (!isFullViewportModal) {
      handleWindowSurfacePointerDown(event);
    }
  }, [handleWindowSurfacePointerDown, isFullViewportModal, revealMediaOverlay]);

  const beginWindowResize = useCallback((direction: 'top' | 'right' | 'bottom' | 'left' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right') => (event: React.PointerEvent<HTMLDivElement>) => {
    if (isFullViewportModal || isWindowMaximized || event.button !== 0) {
      return;
    }

    const currentWindow = modalWindowRef.current;
    event.preventDefault();
    event.stopPropagation();
    setModalInteraction({
      mode: 'resize',
      direction,
      startX: event.clientX,
      startY: event.clientY,
      initialWidth: currentWindow.width,
      initialHeight: currentWindow.height,
      initialX: currentWindow.x,
      initialY: currentWindow.y,
    });
  }, [isFullViewportModal, isWindowMaximized]);

  const toggleWindowMaximize = useCallback(() => {
    if (isWindowMaximized) {
      setIsWindowMaximized(false);
      setModalWindow(restoredModalWindowRef.current ?? createDefaultModalWindow());
      return;
    }

    restoredModalWindowRef.current = modalWindowRef.current;
    setIsWindowMaximized(true);
    setModalWindow(createMaximizedModalWindow());
  }, [isWindowMaximized]);

  const copyToClipboard = async (text: string, type: string, silent = false) => {
    if(!text) {
        alert(t('imageViewer.actions.copyEmpty', { label: type }));
        return false;
    }
    const result = await copyTextToClipboard(text);
    if (!result.success) {
      console.error(`Failed to copy ${type}:`, result.error);
      alert(t('imageViewer.actions.copyFailed', { label: type }));
      return false;
    }
    if (!silent) {
      const notification = document.createElement('div');
      notification.className = 'fixed top-4 right-4 bg-green-600 text-white px-4 py-2 rounded-lg shadow-lg z-50';
      notification.textContent = t('comparison.copiedField', { label: type });
      document.body.appendChild(notification);
      setTimeout(() => {
        if (document.body.contains(notification)) {
          document.body.removeChild(notification);
        }
      }, 2000);
    }
    return true;
  };

  const copyToClipboardElectron = (text: string, type: string) => copyToClipboard(text, type);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      visible: true,
      kind: 'media',
      selectionText: '',
    });
  };

  const handleSelectionContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    selectedBlockTextRef.current = selectedPromptText();
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable="true"]')) {
      return;
    }

    const selection = window.getSelection()?.toString() ?? '';
    if (!selection.trim()) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      visible: true,
      kind: 'selection',
      selectionText: selection,
    });
  };

  const hideContextMenu = () => {
    setContextMenu({ x: 0, y: 0, visible: false, kind: 'media', selectionText: '' });
  };

  const handleAddToExistingCollection = useCallback(async (collection: SmartCollection) => {
    await addImagesToCollection(collection.id, [image.id]);
    hideContextMenu();
  }, [addImagesToCollection, image.id]);

  const handleCreateCollectionFromContext = useCallback(async (values: CollectionFormValues) => {
    const targetImageIds = values.includeTargetImages ? [image.id] : [];
    const coverImageId = targetImageIds.length > 0 ? targetImageIds[0] : null;

    await createCollection({
      kind: 'manual',
      name: values.name,
      description: values.description || undefined,
      sortIndex: collections.length,
      imageIds: targetImageIds,
      snapshotImageIds: [],
      coverImageId,
      autoUpdate: false,
      sourceTag: null,
      thumbnailId: coverImageId ?? undefined,
      type: 'custom',
      query: undefined,
    });

    setIsCollectionModalOpen(false);
    hideContextMenu();
  }, [collections.length, createCollection, image.id]);

  const copyPrompt = () => {
    copyToClipboardElectron(nMeta?.prompt || '', t('libraryGallery.prompt'));
    hideContextMenu();
  };

  const copyNegativePrompt = () => {
    copyToClipboardElectron(nMeta?.negativePrompt || '', t('libraryGallery.negativePrompt'));
    hideContextMenu();
  };

  const copySeed = () => {
    copyToClipboardElectron(String(effectiveMetadata?.seed || ''), t('libraryGallery.seed'));
    hideContextMenu();
  };

  const copyImage = async () => {
    hideContextMenu();
    if (isPlayableMedia) {
      return;
    }
    const result = await copyImageToClipboard(image, directoryPath);
    if (result.success) {
      const notification = document.createElement('div');
      notification.className = 'fixed top-4 right-4 bg-green-600 text-white px-4 py-2 rounded shadow-lg z-50';
      notification.textContent = t('libraryGallery.imageCopiedToClipboard');
      document.body.appendChild(notification);
      setTimeout(() => document.body.removeChild(notification), 2000);
    } else {
      alert(t('imageViewer.actions.copyImageFailed', { error: result.error || '' }));
    }
  };

  const copyModel = () => {
    copyToClipboardElectron(nMeta?.model || '', t('libraryGallery.model'));
    hideContextMenu();
  };

  const copySelection = () => {
    copyToClipboardElectron(contextMenu.selectionText, t('imageViewer.actions.selection'));
    hideContextMenu();
  };

  const searchSelection = () => {
    const query = contextMenu.selectionText.replace(/\s+/g, ' ').trim();
    if (!query) {
      return;
    }
    setSearchQuery(query);
    hideContextMenu();
    onClose();
  };

  const showInFolder = () => {
    hideContextMenu();
    if (!directoryPath) {
      alert(t('imageViewer.actions.missingLocation'));
      return;
    }
    showInExplorer(`${directoryPath}/${image.name}`);
  };

  const handleReparseMetadata = async () => {
    hideContextMenu();
    if (onRequestReparse) {
      const result = await onRequestReparse(liveImage.id);
      if (!result.success) alert(result.error || translateViewer('imageViewer.details.reparseFailed'));
      return;
    }
    await reparseImages([liveImage]);
  };

  const openBatchExport = useCallback(() => {
    // A detached window only mirrors the current image and its two neighbours, so
    // its store cannot describe the real export scope, selection or directories.
    // Hand the export to the main renderer, which owns the whole library.
    if (onRequestBatchExport) {
      void onRequestBatchExport(liveImage.id);
      return;
    }

    if (exportSelectionIds.size > 1 && !canUseBatchExport) {
      showProModal('batch_export');
      return;
    }

    setIsBatchExportModalOpen(true);
  }, [canUseBatchExport, exportSelectionIds.size, liveImage.id, onRequestBatchExport, showProModal]);

  const exportImage = () => {
    hideContextMenu();
    openBatchExport();
  };

  useLayoutEffect(() => {
    setZoom(1);
    setViewerZoomMode(imageViewerDefaultZoom);
    setPan({ x: 0, y: 0 });
    setSlideshowVideoDuration(null);
    revealMediaOverlay();
  }, [image.id, imageViewerDefaultZoom, revealMediaOverlay]);

  useEffect(() => {
    if (!isSlideshowMode) {
      return;
    }

    setZoom(1);
    setViewerZoomMode('fit');
    setPan({ x: 0, y: 0 });
  }, [image.id, isSlideshowMode]);

  useLayoutEffect(() => {
    setZoom(1);
    setViewerZoomMode(isSlideshowMode ? 'fit' : imageViewerDefaultZoom);
    setPan({ x: 0, y: 0 });
    setIsMediaOverlayVisible(false);
    clearMediaOverlayHideTimer();
  }, [clearMediaOverlayHideTimer, imageViewerDefaultZoom, isFullscreen, isSlideshowMode]);

  useEffect(() => {
    const applyWindowZoomFactor = (nextZoomFactor: number) => {
      setWindowZoomFactor(Number.isFinite(nextZoomFactor) && nextZoomFactor > 0 ? nextZoomFactor : 1);
    };

    void window.electronAPI?.getZoomFactor?.().then(applyWindowZoomFactor);
    return window.electronAPI?.onZoomFactorChanged?.(applyWindowZoomFactor);
  }, []);

  const getActualSizeZoom = useCallback(() => {
    const imageElement = fullImageElementRef.current;
    const naturalSize = displayedImageNaturalSize;
    if (!imageElement || !naturalSize || naturalSize.width <= 0 || naturalSize.height <= 0) {
      return 1;
    }

    const renderedWidth = imageElement.clientWidth;
    const renderedHeight = imageElement.clientHeight;
    if (renderedWidth <= 0 || renderedHeight <= 0) {
      return 1;
    }

    const safeWindowZoomFactor = Math.max(windowZoomFactor, 0.01);
    const widthZoom = naturalSize.width / (renderedWidth * safeWindowZoomFactor);
    const heightZoom = naturalSize.height / (renderedHeight * safeWindowZoomFactor);
    return Math.max(widthZoom, heightZoom, 0.1);
  }, [displayedImageNaturalSize, windowZoomFactor]);

  const actualSizeZoom = getActualSizeZoom();
  const minViewerZoom = Math.min(1, actualSizeZoom);
  const maxViewerZoom = Math.max(5, actualSizeZoom);
  const isActualSizeZoom = viewerZoomMode === 'actual' && Math.abs(zoom - actualSizeZoom) < 0.05;
  const isFitZoom = viewerZoomMode === 'fit' && Math.abs(zoom - 1) < 0.05;
  const zoomLabel = isFitZoom ? 'Fit' : isActualSizeZoom ? '1:1' : `${Math.round(zoom * 100)}%`;

  useLayoutEffect(() => {
    if (viewerZoomMode !== 'actual' || typeof window === 'undefined') {
      return;
    }

    setZoom(getActualSizeZoom());
  }, [getActualSizeZoom, viewerZoomMode, windowZoomFactor]);

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();

    const deltaModeScale = e.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 40
      : e.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? Math.max(window.innerHeight, 800)
        : 1;
    const normalizedDeltaY = e.deltaY * deltaModeScale;
    const delta = Math.max(-0.1, Math.min(0.1, normalizedDeltaY * -0.001));
    const newZoom = Math.min(Math.max(minViewerZoom, zoom + delta), maxViewerZoom);

    setViewerZoomMode('manual');
    setZoom(newZoom);

    if (newZoom === 1) {
      setPan({ x: 0, y: 0 });
    }
  }, [maxViewerZoom, minViewerZoom, zoom]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (!(e.target instanceof Element) || !e.target.closest('img, video, audio, canvas, [data-media-element="true"]')) {
      return;
    }

    if (zoom > 1 && e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
      e.preventDefault();
    }
  }, [zoom, pan]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isDragging && zoom > 1) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  }, [isDragging, dragStart, zoom]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const showOriginalForAdjustmentCompare = useCallback((event: React.PointerEvent<HTMLImageElement>) => {
    if (!hasImageEditChanges || event.button !== 0 || imageEditorTab === 'crop') {
      return;
    }

    setIsShowingOriginalForAdjustmentCompare(true);
  }, [hasImageEditChanges, imageEditorTab]);

  const hideOriginalForAdjustmentCompare = useCallback(() => {
    setIsShowingOriginalForAdjustmentCompare(false);
  }, []);

  const updateCropImageBounds = useCallback(() => {
    const imageElement = fullImageElementRef.current;
    const containerElement = imageContainerRef.current;
    if (!imageElement || !containerElement) {
      setCropImageBounds(null);
      return;
    }

    const imageRect = imageElement.getBoundingClientRect();
    const containerRect = containerElement.getBoundingClientRect();
    setCropImageBounds({
      left: imageRect.left - containerRect.left,
      top: imageRect.top - containerRect.top,
      width: imageRect.width,
      height: imageRect.height,
    });
  }, []);

  useLayoutEffect(() => {
    updateCropImageBounds();
  }, [
    updateCropImageBounds,
    image.id,
    imageEditorTab,
    normalizedImageEditRecipe.crop.enabled,
    normalizedImageEditRecipe.crop.rect,
    zoom,
    pan.x,
    pan.y,
    displayedImageUrl,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleResize = () => {
      updateCropImageBounds();
      if (viewerZoomMode === 'actual') {
        setZoom(getActualSizeZoom());
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [getActualSizeZoom, updateCropImageBounds, viewerZoomMode]);

  const handleCropDragStart = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!imageEditSourceDimensions || !normalizedImageEditRecipe.crop.rect) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    cropDragRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startRect: normalizedImageEditRecipe.crop.rect,
    };
  }, [imageEditSourceDimensions, normalizedImageEditRecipe.crop.rect]);

  const handleCropDragMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const drag = cropDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !cropImageBounds || !imageEditSourceDimensions) {
      return;
    }

    const scaleX = imageEditSourceDimensions.width / Math.max(1, cropImageBounds.width);
    const scaleY = imageEditSourceDimensions.height / Math.max(1, cropImageBounds.height);
    const nextRect = clampImageEditCropRect({
      ...drag.startRect,
      x: drag.startRect.x + ((event.clientX - drag.startClientX) * scaleX),
      y: drag.startRect.y + ((event.clientY - drag.startClientY) * scaleY),
    }, imageEditSourceDimensions);

    if (nextRect) {
      setImageEditRecipe((current) => normalizeImageEditRecipe({
        ...current,
        crop: {
          ...current.crop,
          enabled: true,
          rect: nextRect,
        },
      }, imageEditSourceDimensions));
    }
  }, [cropImageBounds, imageEditSourceDimensions]);

  const handleCropDragEnd = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (cropDragRef.current?.pointerId === event.pointerId) {
      cropDragRef.current = null;
    }
  }, []);

  const handleDragStart = useCallback((e: React.DragEvent<HTMLImageElement>) => {
    if (!canDragExternally) {
      return;
    }

    if (!directoryPath) {
      return;
    }

    const [, relativeFromId] = image.id.split('::');
    const relativePath = relativeFromId || image.name;

    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'copy';
    }
    window.electronAPI?.startFileDrag({ directoryPath, relativePath, imageId: image.id });
  }, [canDragExternally, directoryPath, image.id, image.name]);

  useEffect(() => {
    if (!isShowingOriginalForAdjustmentCompare || typeof window === 'undefined') {
      return;
    }

    window.addEventListener('pointerup', hideOriginalForAdjustmentCompare);
    window.addEventListener('pointercancel', hideOriginalForAdjustmentCompare);
    window.addEventListener('blur', hideOriginalForAdjustmentCompare);

    return () => {
      window.removeEventListener('pointerup', hideOriginalForAdjustmentCompare);
      window.removeEventListener('pointercancel', hideOriginalForAdjustmentCompare);
      window.removeEventListener('blur', hideOriginalForAdjustmentCompare);
    };
  }, [hideOriginalForAdjustmentCompare, isShowingOriginalForAdjustmentCompare]);

  const handleZoomIn = () => {
    setViewerZoomMode('manual');
    setZoom(prev => Math.min(prev + 0.5, maxViewerZoom));
  };

  const handleZoomOut = () => {
    const newZoom = Math.max(zoom - 0.5, minViewerZoom);
    setViewerZoomMode('manual');
    setZoom(newZoom);
    if (Math.abs(newZoom - 1) < 0.01) {
      setPan({ x: 0, y: 0 });
    }
  };

  const handleFitToScreen = () => {
    setImageViewerDefaultZoom('fit');
    setViewerZoomMode('fit');
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleActualSize = () => {
    const nextZoom = getActualSizeZoom();
    setImageViewerDefaultZoom('actual');
    setViewerZoomMode('actual');
    setZoom(nextZoom);
    if (Math.abs(nextZoom - 1) < 0.01) {
      setPan({ x: 0, y: 0 });
    }
  };

  const buildEditedDefaultPath = useCallback(async () => {
    const relativePath = getRelativeImagePath(liveImage);
    const { folderPath, fileName } = splitRelativePath(relativePath);
    const dotIndex = fileName.lastIndexOf('.');
    const basename = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
    const editedRelativePath = folderPath ? `${folderPath}/${basename}-edited.png` : `${basename}-edited.png`;

    if (!directoryPath || !window.electronAPI?.joinPaths) {
      return `${basename}-edited.png`;
    }

    const joined = await window.electronAPI.joinPaths(directoryPath, editedRelativePath);
    return joined.success && joined.path ? joined.path : `${basename}-edited.png`;
  }, [directoryPath, liveImage]);

  const handleAIUpscale = useCallback(async () => {
    if (!canUseComfyUI) {
      showProModal('comfyui');
      return;
    }

    if (!comfyUIEnabled || !comfyUIServerUrl) {
      setError(translateViewer('imageViewer.errors.upscaleSettings'));
      return;
    }

    if (!liveImage.handle && !directoryPath) {
      setError(translateViewer('imageViewer.errors.upscaleDesktop'));
      return;
    }

    const customMetadata = { prompt: liveImage.prompt || 'ComfyUI upscale' };
    await runGenerateRequest(
      'comfyui',
      () => ({
        provider: 'comfyui',
        imageId: liveImage.id,
        workflowMode: 'upscale',
        customMetadata,
      }),
      () => generateWithComfyUI(liveImage, {
        workflowMode: 'upscale',
        directoryPath,
        customMetadata,
      }),
    );
  }, [
    canUseComfyUI,
    comfyUIEnabled,
    comfyUIServerUrl,
    generateWithComfyUI,
    directoryPath,
    liveImage,
    runGenerateRequest,
    setError,
    showProModal,
  ]);

  const findDirectoryForAbsolutePath = useCallback((filePath: string) => {
    const normalize = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    const normalizedFile = normalize(filePath);
    return directories.find((directory) => {
      const normalizedDirectory = normalize(directory.path);
      return normalizedFile.startsWith(`${normalizedDirectory}/`);
    }) ?? null;
  }, [directories]);

  const writeEditedImage = useCallback(async (
    targetPath: string,
    mode: 'save_as' | 'overwrite',
    sourceMetadata?: BaseMetadata,
    sourceRawMetadata?: Record<string, unknown>,
  ) => {
    if (!imageUrl || !isFullImageSourceReady) {
      throw new Error(translateViewer('imageViewer.errors.imageLoading'));
    }

    if (!window.electronAPI?.writeFile) {
      throw new Error(translateViewer('imageViewer.errors.saveDesktop'));
    }

    const editableSource = await mediaSourceCache.getRendererOwnedObjectUrl(liveImage, directoryPath);
    let pngBytes: Uint8Array;
    try {
      pngBytes = await renderEditedImageToPngBytes(editableSource.url, normalizedImageEditRecipe);
    } finally {
      editableSource.revoke();
    }

    const outputBytes = embedMetaHubMetadataInPngBytes(
      pngBytes,
      sourceMetadata,
      normalizedImageEditRecipe,
      sourceRawMetadata,
      imageEditOutputDimensions || undefined,
    );
    if (mode === 'overwrite') {
      try {
        await prepareUserDataForImages([liveImage]);
      } catch (error) {
        throw new Error(translateViewer('imageViewer.editor.stageFailed', { error: error instanceof Error ? error.message : String(error) }));
      }
    }
    const result = await window.electronAPI.writeFile(targetPath, outputBytes, {
      kind: mode,
      ...(mode === 'overwrite'
        ? { sourcePath: targetPath, userDataContext: { legacyImageId: liveImage.id } }
        : {}),
    });
    if (!result.success) {
      throw new Error(result.error || translateViewer('imageViewer.editor.writeFailed'));
    }

    return pngBytes;
  }, [directoryPath, imageEditOutputDimensions, imageUrl, isFullImageSourceReady, liveImage, normalizedImageEditRecipe]);

  const handleSaveEditedImageAs = useCallback(async () => {
    if (!canUseImageEditor) {
      showProModal('image_editor');
      return;
    }

    if (!canEditImage || !hasImageEditChanges || isSavingEditedImage) {
      return;
    }

    if (!window.electronAPI?.showSaveDialog) {
      setError(translateViewer('imageViewer.editor.saveAsDesktop'));
      return;
    }

    setIsSavingEditedImage(true);
    try {
      const defaultPath = await buildEditedDefaultPath();
      const saveResult = await window.electronAPI.showSaveDialog({
        title: translateViewer('imageViewer.editor.saveDialog'),
        defaultPath,
        filters: [{ name: 'PNG Image', extensions: ['png'] }],
      });

      if (saveResult.canceled || !saveResult.path) {
        return;
      }

      const sourceImageWithMetadata = await ensureFullRawMetadata();
      const sourceMetadata = getUsableNormalizedMetadata(sourceImageWithMetadata);
      const sourceRawMetadata = sourceImageWithMetadata.metadata as Record<string, unknown>;
      await writeEditedImage(saveResult.path, 'save_as', sourceMetadata, sourceRawMetadata);

      // A detached window only holds a three-image slice of the library, so the
      // authoritative indexing has to happen in the main renderer.
      if (onImageSaved) {
        const result = await onImageSaved({
          mode: 'save-as',
          savedPath: saveResult.path,
          sourceImageId: liveImage.id,
          sourceMetadata: sourceMetadata ?? null,
        });
        if (!result.success) {
          throw new Error(result.error || translateViewer('imageViewer.errors.indexSavedFailed'));
        }
        setSuccess(result.savedImageName ? t('imageViewer.navigation.savedAs', { name: result.savedImageName }) : t('imageViewer.navigation.saved'));
        return;
      }

      const targetDirectory = findDirectoryForAbsolutePath(saveResult.path);
      if (targetDirectory) {
        const savedImage = await indexSavedEditedImageCopy({
          savedPath: saveResult.path,
          targetDirectory,
          sourceImage: liveImage,
          sourceMetadata,
          scanSubfolders,
          allImages,
          addImages,
          mergeImages,
        });
        setSuccess(savedImage ? t('imageViewer.navigation.savedAs', { name: savedImage.name }) : t('imageViewer.navigation.saved'));
      } else {
        setSuccess(t('imageViewer.navigation.saved'));
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : translateViewer('imageViewer.errors.saveFailed'));
    } finally {
      setIsSavingEditedImage(false);
    }
  }, [
    addImages,
    allImages,
    buildEditedDefaultPath,
    canEditImage,
    canUseImageEditor,
    ensureFullRawMetadata,
    findDirectoryForAbsolutePath,
    hasImageEditChanges,
    isSavingEditedImage,
    liveImage,
    mergeImages,
    onImageSaved,
    scanSubfolders,
    setError,
    setSuccess,
    showProModal,
    t,
    writeEditedImage,
  ]);

  const handleOverwriteEditedImage = useCallback(async () => {
    if (!canUseImageEditor) {
      showProModal('image_editor');
      return;
    }

    if (!canEditImage || !hasImageEditChanges || isSavingEditedImage) {
      return;
    }

    if (!canOverwriteEditedImage) {
      setError(translateViewer('imageViewer.errors.pngOverwrite'));
      return;
    }

    if (!window.electronAPI?.joinPaths) {
      setError(translateViewer('imageViewer.errors.overwriteDesktop'));
      return;
    }

    const confirmed = window.confirm(t('imageViewer.navigation.overwriteConfirm'));
    if (!confirmed) {
      return;
    }

    const sourceDirectory = directories.find((directory) => directory.id === liveImage.directoryId);
    if (!sourceDirectory) {
      setError(translateViewer('imageViewer.errors.overwriteSource'));
      return;
    }

    setIsSavingEditedImage(true);
    try {
      const relativePath = getRelativeImagePath(liveImage);
      const joined = await window.electronAPI.joinPaths(sourceDirectory.path, relativePath);
      if (!joined.success || !joined.path) {
        throw new Error(joined.error || translateViewer('imageViewer.errors.sourcePath'));
      }

      const sourceImageWithMetadata = await ensureFullRawMetadata();
      const sourceMetadata = getUsableNormalizedMetadata(sourceImageWithMetadata);
      const sourceRawMetadata = sourceImageWithMetadata.metadata as Record<string, unknown>;
      await writeEditedImage(joined.path, 'overwrite', sourceMetadata, sourceRawMetadata);

      if (onImageSaved) {
        // See Save As: the real library lives in the main renderer.
        const result = await onImageSaved({
          mode: 'overwrite',
          savedPath: joined.path,
          sourceImageId: liveImage.id,
          sourceMetadata: sourceMetadata ?? null,
        });
        if (!result.success) {
          throw new Error(result.error || translateViewer('imageViewer.errors.reindexFailed'));
        }
      } else {
        await reindexOverwrittenEditedImage({
          sourceImage: liveImage,
          sourceDirectory,
          sourceMetadata,
          scanSubfolders,
          mergeImages,
          setImageThumbnail,
        });
      }
      setImageEditRecipe(DEFAULT_IMAGE_EDIT_RECIPE);
      setSuccess(translateViewer('imageViewer.errors.overwritten'));
    } catch (error) {
      setError(error instanceof Error ? error.message : translateViewer('imageViewer.errors.overwriteFailed'));
    } finally {
      setIsSavingEditedImage(false);
    }
  }, [
    canEditImage,
    canOverwriteEditedImage,
    canUseImageEditor,
    directories,
    ensureFullRawMetadata,
    hasImageEditChanges,
    isSavingEditedImage,
    liveImage,
    mergeImages,
    onImageSaved,
    scanSubfolders,
    setError,
    setImageThumbnail,
    setSuccess,
    showProModal,
    t,
    writeEditedImage,
  ]);

  const clearSlideshowTimer = useCallback(() => {
    if (typeof window === 'undefined' || slideshowTimeoutRef.current === null) {
      return;
    }

    window.clearTimeout(slideshowTimeoutRef.current);
    slideshowTimeoutRef.current = null;
  }, []);

  const showImagePreviewWhileLoading = !isPlayableMedia && imageViewerDefaultZoom !== 'actual';

  useEffect(() => {
    let isMounted = true;
    const hasPreview = !isPlayableMedia && Boolean(preferredThumbnailUrl);
    const showPreviewWhileLoading = showImagePreviewWhileLoading && hasPreview;
    const sourceLoadStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

    if (warmFullImageUrl) {
      // Already fetched and decoded by the neighbour prefetch. Showing the thumbnail first would
      // only add a second decode and a visible resolution pop, so go straight to the full source.
      setImageUrl(warmFullImageUrl);
      setIsFullImageSourceReady(true);
    } else {
      setIsFullImageSourceReady(false);
      setImageUrl(isPlayableMedia || !showPreviewWhileLoading ? null : preferredThumbnailUrl);
    }

    const loadImage = async () => {
      if (!isMounted || isExr) return;

      const electronAbsoluteMediaPath = window.electronAPI ? getElectronAbsoluteMediaPath(liveImage) : null;

      if (!directoryPath && window.electronAPI && !electronAbsoluteMediaPath) {
        console.error('Cannot load image: directoryPath is undefined');
        if (isMounted) {
          if (hasPreview) {
            setImageUrl(preferredThumbnailUrl);
          } else {
            setImageUrl(null);
            alert(translateViewer('imageViewer.details.missingDirectory'));
          }
        }
        return;
      }

      try {
        const url = await mediaSourceCache.getOrLoad(liveImage, directoryPath, { prioritize: true });
        if (isMounted) {
          setImageUrl(url);
          setIsFullImageSourceReady(true);
          markPerformanceFlow(diagnosticsFlowId, 'full-source-ready', {
            imageId: liveImage.id,
            isPlayableMedia,
          });

          // Keep the image we are showing in the decode cache too, so stepping back onto it is
          // as instant as stepping forward. Neighbours are warmed by their own effect below.
          if (!isPlayableMedia) {
            void mediaDecodeCache.warm(url);
          }
        }
      } catch (loadError) {
        console.error('Failed to load full image source:', loadError);
        if (isMounted) {
          // The warm branch above marks the source ready before this confirms it, so a failure
          // here has to take that back: otherwise export and editing stay enabled over nothing.
          setIsFullImageSourceReady(false);
          setImageUrl(hasPreview ? preferredThumbnailUrl : null);
        }
      } finally {
        recordPerformanceDuration('modal.full-source-load', (typeof performance !== 'undefined' ? performance.now() : Date.now()) - sourceLoadStartedAt, {
          imageId: liveImage.id,
          hasPreview,
          isPlayableMedia,
        });
      }
    };

    loadImage();

    return () => {
      isMounted = false;
    };
    // warmFullImageUrl is read from the closure on purpose. It is computed in the same render as
    // the image id change, so the run that matters already sees the right value; adding it here
    // would re-run the whole load when a later prefetch flips warmth for the image on screen.
  }, [diagnosticsFlowId, liveImage.id, liveImage.handle, liveImage.thumbnailHandle, liveImage.name, liveImage.lastModified, directoryPath, preferredThumbnailUrl, showImagePreviewWhileLoading, isPlayableMedia, isVideo]);

  // Decoded bitmaps are worth tens of megabytes, so they only stay alive while a modal is open.
  useEffect(() => {
    mediaDecodeCache.retain();
    return () => {
      mediaDecodeCache.release();
    };
  }, []);

  // Warm the neighbours the user is most likely to land on next. Resolving a source only produces
  // a URL string, so this decodes the bytes as well: that decode is the part that cannot fit in
  // the frame where the <img> src changes.
  useEffect(() => {
    // Waiting on isFullImageSourceReady keeps the image on screen ahead of the ones that are not,
    // without chaining this to the load promise. During a held-arrow burst the user outruns any
    // decode we could start, so queueing work there would only compete with the image they stop on.
    if (isPlayableMedia || !isFullImageSourceReady || isRapidKeyboardNavigating) {
      return;
    }

    const primaryNeighbor = navigationDirectionRef.current === 'previous'
      ? prefetchPrevious
      : prefetchNext;
    const secondaryNeighbor = navigationDirectionRef.current === 'previous'
      ? prefetchNext
      : prefetchPrevious;
    const neighbors = [primaryNeighbor, secondaryNeighbor].filter(
      (candidate): candidate is { image: IndexedImage; directoryPath: string } =>
        Boolean(candidate)
        && !isVideoFileName(candidate.image.name, candidate.image.fileType)
        && !isAudioFileName(candidate.image.name, candidate.image.fileType)
        && !isModel3DFileName(candidate.image.name, candidate.image.fileType)
    );

    if (neighbors.length === 0) {
      return;
    }

    let isMounted = true;
    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;

    const scheduleIdle = (callback: () => void) => {
      if (typeof window.requestIdleCallback === 'function') {
        idleHandle = window.requestIdleCallback(callback, { timeout: 500 });
        return;
      }

      timeoutHandle = window.setTimeout(callback, 32);
    };

    let queueIndex = 0;
    const warmNextNeighbor = () => {
      if (!isMounted || queueIndex >= neighbors.length) {
        return;
      }

      const neighbor = neighbors[queueIndex++]!;

      void (async () => {
        try {
          // No prioritize here: this must not pause the grid's background thumbnail work.
          const url = await mediaSourceCache.getOrLoad(neighbor.image, neighbor.directoryPath);
          if (isMounted) {
            await mediaDecodeCache.warm(url);
          }
        } catch {
          // A neighbour that refuses to load is not worth surfacing: the user may never reach it,
          // and opening it directly still reports the failure through the load effect.
        }

        // One at a time, so multiple multi-megabyte decodes never land on the main thread together.
        if (isMounted && queueIndex < neighbors.length) {
          scheduleIdle(warmNextNeighbor);
        }
      })();
    };

    scheduleIdle(warmNextNeighbor);

    return () => {
      isMounted = false;
      if (idleHandle !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
      }
    };
  }, [
    directoryPath,
    isFullImageSourceReady,
    isPlayableMedia,
    isRapidKeyboardNavigating,
    liveImage.id,
    liveImage.lastModified,
    prefetchNext?.directoryPath,
    prefetchNext?.image.id,
    prefetchNext?.image.lastModified,
    prefetchPrevious?.directoryPath,
    prefetchPrevious?.image.id,
    prefetchPrevious?.image.lastModified,
  ]);

  useEffect(() => {
    if (!preferredThumbnailUrl || hasMarkedPreviewVisibleRef.current) {
      return;
    }

    hasMarkedPreviewVisibleRef.current = true;
    markPerformanceFlow(diagnosticsFlowId, 'preview-visible', {
      imageId: image.id,
      source: 'thumbnail',
    });
  }, [diagnosticsFlowId, image.id, preferredThumbnailUrl]);

  const handleToggleFavorite = useCallback(() => {
    toggleFavorite(image.id);
  }, [image.id, toggleFavorite]);

  const handleSetRating = useCallback((rating: 1 | 2 | 3 | 4 | 5 | null) => {
    setImageRating(image.id, rating);
  }, [image.id, setImageRating]);

  const handleToggleRejected = useCallback(() => {
    toggleRejectedCandidates({
      ids: [image.id],
      isRejected: () => currentTags.includes(REJECTED_TAG),
      canUseBulkTagging: true,
      onBulkTaggingBlocked: () => {},
      addTag: (_ids, tag) => addTagToImage(image.id, tag),
      removeTag: (_ids, tag) => removeTagFromImage(image.id, tag),
    });
  }, [addTagToImage, currentTags, image.id, removeTagFromImage]);

  const exitSlideshow = useCallback(() => {
    clearSlideshowTimer();
    setIsSlideshowMode(false);
    setIsSlideshowPlaying(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });

    setFullscreenMode(false)
      .catch((error) => {
        console.error('Failed to exit slideshow fullscreen:', error);
      })
      .finally(() => {
        if (!closeOnSlideshowExit) {
          return;
        }

        if (typeof window !== 'undefined' && window.requestAnimationFrame) {
          window.requestAnimationFrame(() => onClose());
          return;
        }

        onClose();
      });
  }, [clearSlideshowTimer, closeOnSlideshowExit, onClose, setFullscreenMode]);

  const focusTagInput = useCallback(async () => {
    const focusInput = () => {
      tagInputRef.current?.focus();
      tagInputRef.current?.select();
    };

    if (isFullscreen) {
      await toggleFullscreen();
      window.setTimeout(focusInput, 50);
      return;
    }

    focusInput();
  }, [isFullscreen, toggleFullscreen]);

  useEffect(() => {
    const imageContainer = imageContainerRef.current;
    if (imageContainer && !isPlayableMedia) {
      imageContainer.addEventListener('wheel', handleWheel, { passive: false });
    }

    return () => {
      if (imageContainer && !isPlayableMedia) {
        imageContainer.removeEventListener('wheel', handleWheel);
      }
    };
  }, [handleWheel, isPlayableMedia]);

  useEffect(() => {
    if (!isSlideshowMode || currentIndex < totalImages - 1) {
      return;
    }

    setIsSlideshowPlaying(false);
  }, [currentIndex, isSlideshowMode, totalImages]);

  useEffect(() => {
    if (!isActive || !isSlideshowMode || !isSlideshowPlaying || totalImages <= 1) {
      return;
    }

    const intervalDelayMs = slideshowIntervalSeconds * 1000;
    const videoDelayMs = isVideo && slideshowVideoDuration && Number.isFinite(slideshowVideoDuration)
      ? (slideshowVideoDuration + 0.5) * 1000
      : 0;
    const delayMs = Math.max(intervalDelayMs, videoDelayMs);

    clearSlideshowTimer();
    slideshowTimeoutRef.current = window.setTimeout(() => {
      slideshowTimeoutRef.current = null;
      if (currentIndex >= totalImages - 1) {
        setIsSlideshowPlaying(false);
        return;
      }

      onNavigateNext?.();
    }, delayMs);

    return clearSlideshowTimer;
  }, [
    clearSlideshowTimer,
    currentIndex,
    isActive,
    isSlideshowMode,
    isSlideshowPlaying,
    isVideo,
    onNavigateNext,
    slideshowIntervalSeconds,
    slideshowVideoDuration,
    totalImages,
  ]);

  const handleVideoEnded = useCallback(() => {
    // A running slideshow drives its own pacing, so it wins over the player's repeat/shuffle modes.
    if (isSlideshowMode && isSlideshowPlaying) {
      clearSlideshowTimer();
      if (currentIndex >= totalImages - 1) {
        setIsSlideshowPlaying(false);
        return;
      }

      onNavigateNext?.();
      return;
    }

    // Repeat decides whether playback continues at all, shuffle only decides where it goes next --
    // so repeat off stops here even with shuffle on. 'one' never reaches this handler: the native
    // `loop` attribute restarts the video without firing `ended`.
    const { videoRepeatMode, videoShuffle } = useSettingsStore.getState();

    if (videoRepeatMode !== 'all') {
      return;
    }

    setIsChainedPlayback(true);

    if (videoShuffle) {
      onNavigateRandom?.();
      return;
    }

    onNavigateNextWrapping?.();
  }, [
    clearSlideshowTimer,
    currentIndex,
    isSlideshowMode,
    isSlideshowPlaying,
    onNavigateNext,
    onNavigateNextWrapping,
    onNavigateRandom,
    totalImages,
  ]);

  const handleDelete = useCallback(async () => {
    if (isIndexing) {
      return;
    }

    const { skipDeleteConfirmation } = useSettingsStore.getState();
    if (skipDeleteConfirmation || window.confirm(t('imageViewer.navigation.deleteConfirm'))) {
      const idToDelete = image.id;
      const imageToDelete = image;
      const sourceDirectory = directories.find((directory) => directory.id === imageToDelete.directoryId);
      const shouldAwaitWatcherRemoval = Boolean(window.electronAPI && sourceDirectory?.autoWatch);

      const hasMoreImages = totalImages > 1;
      
      const result = onRequestDelete
        ? await onRequestDelete(imageToDelete.id)
        : await FileOperations.deleteFile(imageToDelete);
      if (result.success) {
        const handledNavigation = 'handledNavigation' in result && result.handledNavigation === true;
        if (hasMoreImages && !handledNavigation) {
          if (currentIndex < totalImages - 1) {
            onNavigateNext?.();
          } else {
            onNavigatePrevious?.();
          }
        }
        if (!onRequestDelete && !shouldAwaitWatcherRemoval) {
          onImageDeleted?.(idToDelete);
        }
        
        if (!hasMoreImages && !handledNavigation) {
          onClose();
        }
      } else {
        alert(translateViewer('imageViewer.details.deleteFailed', { error: result.error || '' }));
      }
    }
  }, [currentIndex, directories, image, isIndexing, onClose, onImageDeleted, onNavigateNext, onNavigatePrevious, onRequestDelete, t, totalImages]);

  // Navigation the user asked for explicitly: it ends any repeat-all/shuffle chain, so the item we
  // land on obeys the auto-play setting again.
  const navigateManually = useCallback((direction: 'next' | 'previous') => {
    setIsChainedPlayback(false);
    navigationDirectionRef.current = direction;

    if (direction === 'next') {
      // Shuffle randomizes forward navigation as well, the way a shuffled playlist does. It only
      // applies while a video is open, which is the only place its button exists to be turned off:
      // browsing images stays sequential instead of obeying a control that isn't on screen.
      if (isVideo && useSettingsStore.getState().videoShuffle && onNavigateRandom) {
        onNavigateRandom();
        return;
      }

      onNavigateNext?.();
      return;
    }

    onNavigatePrevious?.();
  }, [isVideo, onNavigateNext, onNavigatePrevious, onNavigateRandom]);

  const scheduleKeyboardNavigation = useCallback((direction: 'next' | 'previous', isRepeatedKey = false) => {
    if (!isRepeatedKey) {
      if (keyboardNavigationFrameRef.current !== null) {
        window.cancelAnimationFrame(keyboardNavigationFrameRef.current);
        keyboardNavigationFrameRef.current = null;
      }
      pendingKeyboardNavigationRef.current = null;
      navigateManually(direction);
      return;
    }

    pendingKeyboardNavigationRef.current = direction;

    if (!isRapidKeyboardNavigatingRef.current) {
      isRapidKeyboardNavigatingRef.current = true;
      setIsRapidKeyboardNavigating(true);
    }

    if (keyboardNavigationIdleTimeoutRef.current !== null) {
      window.clearTimeout(keyboardNavigationIdleTimeoutRef.current);
    }

    keyboardNavigationIdleTimeoutRef.current = window.setTimeout(() => {
      keyboardNavigationIdleTimeoutRef.current = null;
      isRapidKeyboardNavigatingRef.current = false;
      setIsRapidKeyboardNavigating(false);
    }, RAPID_KEYBOARD_NAVIGATION_IDLE_MS);

    if (keyboardNavigationFrameRef.current !== null) {
      return;
    }

    keyboardNavigationFrameRef.current = window.requestAnimationFrame(() => {
      keyboardNavigationFrameRef.current = null;
      const nextDirection = pendingKeyboardNavigationRef.current;
      pendingKeyboardNavigationRef.current = null;

      if (nextDirection === 'next' || nextDirection === 'previous') {
        navigateManually(nextDirection);
      }
    });
  }, [navigateManually]);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (hotkeyManager.areHotkeysPaused()) {
        return;
      }

      if (isRenaming) return;
      const isTypingContext = isTypingElement(event.target);

      if (event.key === 'Escape') {
        if (isTypingContext) {
          return;
        }

        event.stopPropagation();
        if (isSlideshowMode) {
          exitSlideshow();
        } else if (isFullscreen) {
          void toggleFullscreen();
        } else {
          onClose();
        }
        return;
      }

      if (isTypingContext) {
        return;
      }

      if (isNativeWindow && !event.repeat) {
        const annotationShortcut = resolveAnnotationShortcut(event, globalKeymap);
        if (annotationShortcut) {
          event.preventDefault();
          if (annotationShortcut.type === 'toggle-rejected') handleToggleRejected();
          else handleSetRating(annotationShortcut.rating);
          return;
        }
      }

      if (eventMatchesKeybinding(event, toggleFullscreenKeybinding)) {
        event.preventDefault();
        event.stopPropagation();
        void toggleFullscreen();
        return;
      }

      if (isSlideshowMode && event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        setIsSlideshowPlaying((current) => !current);
        return;
      }

      if (eventMatchesKeybinding(event, previewKeymap?.toggleFavoriteInViewer)) {
        event.preventDefault();
        handleToggleFavorite();
        return;
      }

      if (eventMatchesKeybinding(event, previewKeymap?.focusAddTagInViewer)) {
        event.preventDefault();
        focusTagInput().catch((error) => {
          console.error('Failed to focus tag input:', error);
        });
        return;
      }

      const deleteImageKeybinding = previewKeymap?.deleteImageInViewer?.trim() || 'delete';
      const isNativeDeleteKey =
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey &&
        (
          event.key === 'Delete' ||
          event.key === 'Del' ||
          event.key === 'Backspace' ||
          event.code === 'Delete' ||
          event.code === 'NumpadDecimal'
        );

      if (isNativeDeleteKey || eventMatchesKeybinding(event, deleteImageKeybinding)) {
        event.preventDefault();
        handleDelete().catch((error) => {
          console.error('Failed to delete image from shortcut:', error);
        });
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        event.stopPropagation();
        scheduleKeyboardNavigation('previous', event.repeat);
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        scheduleKeyboardNavigation('next', event.repeat);
        return;
      }
    };

    const handleClickOutside = () => {
      hideContextMenu();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('click', handleClickOutside);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('click', handleClickOutside);
    };
  }, [
    focusTagInput,
    handleDelete,
    handleToggleFavorite,
    handleToggleRejected,
    handleSetRating,
    hideContextMenu,
    exitSlideshow,
    isActive,
    isNativeWindow,
    isFullscreen,
    isRenaming,
    isSlideshowMode,
    onClose,
    previewKeymap,
    globalKeymap,
    scheduleKeyboardNavigation,
    toggleFullscreen,
    toggleFullscreenKeybinding,
  ]);

  useEffect(() => {
    return () => {
      clearMediaOverlayHideTimer();
      clearSlideshowTimer();
      if (keyboardNavigationFrameRef.current !== null) {
        window.cancelAnimationFrame(keyboardNavigationFrameRef.current);
        keyboardNavigationFrameRef.current = null;
      }
      if (keyboardNavigationIdleTimeoutRef.current !== null) {
        window.clearTimeout(keyboardNavigationIdleTimeoutRef.current);
        keyboardNavigationIdleTimeoutRef.current = null;
      }
      isRapidKeyboardNavigatingRef.current = false;
      pendingKeyboardNavigationRef.current = null;
    };
  }, [clearMediaOverlayHideTimer, clearSlideshowTimer]);

  useEffect(() => {
    if (!sidebarResizeState || typeof window === 'undefined') {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const modalRect = modalShellRef.current?.getBoundingClientRect();
      if (!modalRect) {
        return;
      }

      if (sidebarResizeState.axis === 'horizontal') {
        const deltaX = event.clientX - sidebarResizeState.startX;
        const nextWidth = sidebarResizeState.startSize - deltaX;
        setSidebarWidth(clampDetailsSidebarWidth(nextWidth, modalRect.width));
        return;
      }

      const deltaY = event.clientY - sidebarResizeState.startY;
      const nextHeight = sidebarResizeState.startSize - deltaY;
      setSidebarHeight(clampDetailsSidebarHeight(nextHeight, modalRect.height));
    };

    const handlePointerUp = () => {
      setSidebarResizeState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('blur', handlePointerUp);
    document.body.style.cursor = sidebarResizeState.axis === 'horizontal' ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('blur', handlePointerUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [sidebarResizeState]);

  const handleDetailsSidebarResizeStart = useCallback((
    event: React.PointerEvent<HTMLDivElement>,
    axis: 'horizontal' | 'vertical'
  ) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);

    setSidebarResizeState({
      axis,
      startX: event.clientX,
      startY: event.clientY,
      startSize: axis === 'horizontal' ? sidebarWidth : sidebarHeight,
    });
  }, [sidebarHeight, sidebarWidth]);

  useEffect(() => {
    if (!isRenaming) {
      setNewName(getRenameBasename(image));
    }
  }, [image.name, isRenaming]);

  useEffect(() => {
    if (!isRenaming) {
      return;
    }

    const timeout = window.setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 0);

    return () => window.clearTimeout(timeout);
  }, [isRenaming]);

  const confirmRename = async () => {
    const oldImageId = image.id;
    const result = onRequestRename
      ? await onRequestRename(image.id, newName)
      : await renameIndexedImage(image, newName);
    if (result.success) {
      if (!onRequestRename) {
        onImageRenamed?.(oldImageId, result.newImageId || oldImageId, result.newRelativePath || image.name);
      }
      setIsRenaming(false);
    } else {
      alert(translateViewer('imageViewer.details.renameFailed', { error: result.error || '' }));
    }
  };

  const handleAddTag = (value = tagInput) => {
    if (!value.trim()) return;
    addTagToImage(image.id, value);
    setTagInput('');
  };

  const handleRemoveTag = (tag: string) => {
    removeTagFromImage(image.id, tag);
  };

  const handleRemoveAutoTag = async (tag?: string) => {
    if (!onRemoveAutoTags) {
      removeAutoTagFromImage(image.id, tag);
      return;
    }
    try {
      const result = await onRemoveAutoTags(image.id, tag);
      if (!result.success) throw new Error(result.error || translateViewer('imageViewer.errors.removeAutoTagsFailed'));
    } catch (error) {
      setAutoTagError({ imageId: image.id, message: error instanceof Error ? error.message : String(error) });
    }
  };

  const handleAutoTagImage = async () => {
    if (!liveImage.prompt?.trim() || isAutoTagging || requestedAutoTagImageId) return;
    const imageId = liveImage.id;
    setRequestedAutoTagImageId(imageId);
    setAutoTagError(null);
    try {
      const result = onRequestAutoTag
        ? await onRequestAutoTag(imageId)
        : { success: await startAutoTaggingForImage(imageId) };
      if (!result.success) setAutoTagError({
        imageId,
        message: result.error || useImageStore.getState().error || translateViewer('imageViewer.details.autoTagsFailed'),
      });
    } catch (error) {
      setAutoTagError({ imageId, message: error instanceof Error ? error.message : translateViewer('imageViewer.details.autoTagsFailed') });
    } finally {
      setRequestedAutoTagImageId(null);
    }
  };

  const handleMinimizeWithAnimation = useCallback(async () => {
    if (!onMinimize || isMinimizeAnimatingRef.current) {
      return;
    }

    const modalElement = modalShellRef.current;
    const targetElement = getFooterWindowElement(modalId);
    onWindowStateChange?.(clampModalWindowToViewport(liveModalWindowRef.current));

    if (!modalElement || !targetElement || shouldSkipWindowAnimation(enableAnimations)) {
      onMinimize();
      return;
    }

    const modalRect = modalElement.getBoundingClientRect();
    const targetRect = targetElement.getBoundingClientRect();

    isMinimizeAnimatingRef.current = true;
    modalElement.style.pointerEvents = 'none';
    modalElement.style.opacity = '0';

    try {
      await animateWindowProxy(modalRect, targetRect, zIndex);
    } finally {
      onMinimize();
    }
  }, [enableAnimations, modalId, onMinimize, onWindowStateChange, zIndex]);

  const handlePromoteAutoTag = async (tag: string) => {
    await addTagToImage(image.id, tag);
    void handleRemoveAutoTag(tag);
  };

  if (isMinimized) {
    return null;
  }

  const modalShellStateClass = isActive
    ? 'border-gray-800 shadow-2xl ring-1 ring-white/10'
    : 'border-gray-800/70 shadow-lg ring-1 ring-white/5';
  const titleBarStateClass = isActive
    ? 'border-gray-800 bg-gray-950/95'
    : 'border-gray-700 bg-gray-800/95';
  const titleTextClass = isActive ? 'text-gray-100' : 'text-gray-400';
  const titleMetaClass = isActive
    ? 'text-gray-400 dark:text-gray-500'
    : 'text-gray-500 dark:text-gray-600';
  const modalEntryAnimationClass = !enableAnimations || (wasMinimizedRef.current && !isMinimized)
    ? ''
    : 'animate-in fade-in zoom-in-95';

  return (
    <React.Profiler id="ImageModal" onRender={modalProfilerOnRender}>
    <div
      className={`fixed inset-0 transition-all duration-300 ${
        isFullViewportModal || isNativeWindow ? 'pointer-events-auto bg-black' : 'pointer-events-none'
      }`}
      style={{ zIndex: isFullViewportModal ? Math.max(zIndex, 9999) : zIndex }}
      onClick={isFullscreen && !isSlideshowMode ? onClose : undefined}
    >
      <div
        ref={modalShellRef}
        role="dialog"
        aria-modal={isFullViewportModal ? 'true' : 'false'}
        aria-label={t('imageViewer.navigation.dialog', { name: image.name })}
        className={`${
          isFullViewportModal || isNativeWindow
            ? 'fixed inset-0 z-[9999] h-screen w-screen rounded-none bg-black'
            : `fixed bg-gray-900 border rounded-2xl overflow-hidden ${modalShellStateClass}`
        } pointer-events-auto flex flex-col ${modalEntryAnimationClass} ${isWindowInteractionActive ? 'select-none' : ''}`}
        onPointerDown={() => onActivate?.()}
        onClick={(e) => {
          e.stopPropagation();
          hideContextMenu();
        }}
        style={
          isFullViewportModal || isNativeWindow
            ? undefined
            : {
                left: `${modalWindow.x}px`,
                top: `${modalWindow.y}px`,
                width: `${modalWindow.width}px`,
                height: `${modalWindow.height}px`,
                transition: isWindowInteractionActive ? 'none' : 'box-shadow 160ms ease, border-color 160ms ease',
              }
        }
      >
        {!isFullViewportModal && (
          <div
            className={`flex items-center justify-between gap-3 border-b px-4 py-1.5 backdrop-blur-sm transition-colors duration-150 ${isNativeWindow ? '' : 'cursor-move'} ${titleBarStateClass}`}
            onPointerDown={isNativeWindow ? undefined : handleWindowSurfacePointerDown}
            onDoubleClick={isNativeWindow ? undefined : toggleWindowMaximize}
          >
            {!isNativeWindow && (
              <button
                type="button"
                onClick={onClose}
                onPointerDown={(event) => event.stopPropagation()}
                className="shrink-0 rounded-md p-2 text-gray-300 hover:bg-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                title={translateViewer('imageViewer.details.exitHint')}
                aria-label={translateViewer('imageViewer.details.exit')}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div className="min-w-0 flex-1">
              {isRenaming ? (
                <div
                  className="flex items-center gap-2"
                  onPointerDown={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => event.stopPropagation()}
                >
                  <input
                    ref={renameInputRef}
                    type="text"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        void confirmRename();
                      } else if (event.key === 'Escape') {
                        setIsRenaming(false);
                        setNewName(image.name.replace(SUPPORTED_MEDIA_EXTENSION_REGEX, ''));
                      }
                    }}
                    className="min-w-0 flex-1 rounded-lg border border-gray-600 bg-gray-900 px-2 py-1 text-sm font-semibold text-white outline-none transition-colors focus:border-blue-500"
                    aria-label={t('imageViewer.navigation.renameImage')}
                  />
                  <button
                    onClick={() => void confirmRename()}
                    className="rounded-lg bg-green-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-green-500"
                    title={t('imageViewer.navigation.saveRename')}
                  >
                    {translateViewer('imageViewer.editor.save')}
                  </button>
                  <button
                    onClick={() => {
                      setIsRenaming(false);
                      setNewName(image.name.replace(SUPPORTED_MEDIA_EXTENSION_REGEX, ''));
                    }}
                    className="rounded-lg bg-gray-700 px-2.5 py-1 text-xs font-medium text-gray-100 transition-colors hover:bg-gray-600"
                    title={t('imageViewer.navigation.cancelRename')}
                  >
                    {translateViewer('batchExport.cancel')}
                  </button>
                </div>
              ) : !isNativeWindow ? (
                <div className={`truncate text-sm font-semibold ${titleTextClass}`} title={image.name}>
                  {image.name}
                </div>
              ) : null}
              <div className={`flex items-center gap-2 text-[11px] ${titleMetaClass}`}>
                <span className="min-w-0 truncate" title={imageFullPath}>
                  {isNativeWindow ? (directoryPath || imageFullPath) : imageFullPath}
                </span>
                {hasVerifiedTelemetry(liveImage) && (
                  <span
                    className="shrink-0 rounded-full border border-green-300 bg-green-100 px-1.5 py-0.5 text-[10px] font-medium leading-none text-green-700 dark:border-green-500/20 dark:bg-green-500/10 dark:text-green-400"
                    title="MetaHub Save Node"
                  >
                    MetaHub Save Node
                  </span>
                )}
                {getAvifCarrierConflicts(liveImage.metadata).length > 0 && (
                  <span
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-300"
                    title={t('imageViewer.preview.metadataConflictHint')}
                  >
                    <AlertTriangle className="h-3 w-3" />
                    {t('imageViewer.preview.metadataConflict')}
                  </span>
                )}
                <span className="shrink-0 text-[10px] text-gray-400 dark:text-gray-500" title={createdAtLabel}>
                  {createdAtLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isNativeWindow && onToggleAlwaysOnTop && (
                <motion.button
                  onClick={onToggleAlwaysOnTop}
                  whileTap={{ scale: 0.9 }}
                  className={`rounded-lg border p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    isAlwaysOnTop
                      ? 'border-blue-400/50 bg-blue-500/20 text-blue-300'
                      : 'border-gray-700 bg-gray-800 text-gray-300 hover:border-gray-600 hover:bg-gray-700 hover:text-white'
                  }`}
                  aria-pressed={isAlwaysOnTop}
                  aria-label={isAlwaysOnTop ? t('imageViewer.navigation.disableAlwaysOnTop') : t('imageViewer.navigation.enableAlwaysOnTop')}
                  title={isAlwaysOnTop ? t('imageViewer.navigation.stopOnTop') : t('imageViewer.navigation.keepOnTop')}
                >
                  <Pin className={`h-3.5 w-3.5 ${isAlwaysOnTop ? 'fill-current' : ''}`} />
                </motion.button>
              )}
              <motion.button
                onClick={handleDelete}
                whileTap={{ scale: 0.9 }}
                onPointerDown={(event) => event.stopPropagation()}
                disabled={isIndexing}
                className="rounded-lg border border-red-300 bg-red-100 p-1.5 text-red-700 transition-colors hover:border-red-400 hover:bg-red-200 hover:text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:border-gray-800 disabled:bg-gray-900 disabled:text-gray-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400 dark:hover:border-red-500/50 dark:hover:bg-red-500/15 dark:hover:text-red-300"
                title={isIndexing ? t('imageViewer.navigation.deleteIndexing') : t('imageViewer.navigation.deleteImage')}
                aria-label={isIndexing ? t('imageViewer.navigation.deleteIndexing') : t('imageViewer.navigation.deleteImage')}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </motion.button>
              <motion.button
                onClick={() => setIsRenaming(true)}
                whileTap={{ scale: 0.9 }}
                onPointerDown={(event) => event.stopPropagation()}
                disabled={isIndexing}
                className="rounded-lg border border-gray-700 bg-gray-800 p-1.5 text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-orange-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:border-gray-800 disabled:bg-gray-900 disabled:text-gray-600"
                title={isIndexing ? t('imageViewer.navigation.renameIndexing') : t('imageViewer.navigation.renameImage')}
                aria-label={isIndexing ? t('imageViewer.navigation.renameIndexing') : t('imageViewer.navigation.renameImage')}
              >
                <Pencil className="w-3.5 h-3.5" />
              </motion.button>
              {!isNativeWindow && (
                <>
                  <motion.button
                    onClick={() => void handleMinimizeWithAnimation()}
                    whileTap={{ scale: 0.9 }}
                    onPointerDown={(event) => event.stopPropagation()}
                    className="rounded-lg border border-gray-700 bg-gray-800 p-1.5 text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    title={t('imageViewer.navigation.minimize')}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </motion.button>
                  <motion.button
                    onClick={toggleWindowMaximize}
                    whileTap={{ scale: 0.9 }}
                    onPointerDown={(event) => event.stopPropagation()}
                    className="rounded-lg border border-gray-700 bg-gray-800 p-1.5 text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    title={isWindowMaximized ? t('imageViewer.navigation.restore') : t('imageViewer.navigation.maximize')}
                  >
                    {isWindowMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </motion.button>
                  <motion.button
                    onClick={onClose}
                    whileTap={{ scale: 0.9 }}
                    onPointerDown={(event) => event.stopPropagation()}
                    className="rounded-lg border border-gray-700 bg-gray-800 p-1.5 text-gray-300 transition-colors hover:border-gray-600 hover:bg-gray-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    aria-label={t('imageViewer.navigation.closeImage')}
                    title={t('imageViewer.navigation.closeEscape')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </motion.button>
                </>
              )}
            </div>
          </div>
        )}

        <div className={`flex min-h-0 flex-1 ${showSidebarOnBottom ? 'flex-col' : 'flex-row'}`}>
        {/* Image Display Section */}
        <div
          ref={imageContainerRef}
          className={`w-full ${
            isFullViewportModal
              ? 'h-full'
              : !showSidebar
                ? 'h-full'
              : showSidebarOnBottom
                ? 'min-h-[280px] flex-1'
                : 'h-full flex-1 min-w-0'
          } bg-black flex items-center justify-center ${isFullViewportModal || isNativeWindow ? 'p-0' : 'p-2'} relative group overflow-hidden`}
          onPointerDown={handleImageContainerPointerDown}
          onPointerMove={revealMediaOverlay}
          onMouseDown={isPlayableMedia ? undefined : handleMouseDown}
          onMouseMove={isPlayableMedia ? undefined : handleMouseMove}
          onMouseUp={isPlayableMedia ? undefined : handleMouseUp}
          onMouseLeave={isPlayableMedia ? undefined : handleMouseUp}
          style={{ cursor: !isPlayableMedia && zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default' }}
        >
          {isExr ? (
            <div className="absolute inset-x-0 bottom-0 top-20"><ExrViewer key={liveImage.id} image={liveImage} directoryPath={directoryPath} navigation={<>
              {onNavigatePrevious && <button type="button" aria-label={t('imageViewer.navigation.previous')} title={t('imageViewer.navigation.previous')} disabled={currentIndex <= 0 || totalImages <= 1} onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); navigateManually('previous'); }} className="absolute inset-y-0 left-0 z-20 flex w-12 items-center justify-start text-white disabled:opacity-25"><ChevronLeft className="h-9 w-9 rounded-full bg-black/50" /></button>}
              {onNavigateNext && <button type="button" aria-label={t('imageViewer.navigation.next')} title={t('imageViewer.navigation.next')} disabled={currentIndex < 0 || currentIndex >= totalImages - 1 || totalImages <= 1} onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); navigateManually('next'); }} className="absolute inset-y-0 right-0 z-20 flex w-12 items-center justify-end text-white disabled:opacity-25"><ChevronRight className="h-9 w-9 rounded-full bg-black/50" /></button>}
            </>} /></div>
          ) : isModel3D ? (
            <div data-no-window-drag="true" className="flex h-full min-h-0 w-full min-w-0 flex-col">
              <div className="min-h-0 flex-1">
                <Model3DViewer
                  key={liveImage.id}
                  image={liveImage}
                  directoryPath={directoryPath}
                  modalControls
                  externalCamera={modelCamera}
                  onUseCamera={onUseModelCamera}
                  onOpenSourceImage={onUseModelCamera ? undefined : (targetImage) => {
                    setPreviewImage(targetImage);
                    setSelectedImage(targetImage);
                  }}
                />
              </div>
              {onOpenTextureMap && (
                <TextureMapsSection key={liveImage.id} image={liveImage} maps={textureMaps} onOpen={onOpenTextureMap} />
              )}
            </div>
          ) : imageUrl ? (
            isAudio ? (
              <div data-no-window-drag="true" className="h-full w-full" onContextMenu={handleContextMenu}>
                <AudioPlayer
                  key={image.id}
                  src={imageUrl}
                  title={image.name}
                  autoPlay={shouldAutoPlayMedia}
                  externalPath={externalMediaPath}
                  diagnostics={{ fileName: image.name, surface: isSlideshowMode ? 'slideshow' : 'image-modal' }}
                  onContextMenu={handleContextMenu}
                  onLoadedMetadata={() => markPerformanceFlow(diagnosticsFlowId, 'audio-loadedmetadata', { imageId: image.id })}
                  onCanPlay={() => markPerformanceFlow(diagnosticsFlowId, 'audio-canplay', { imageId: image.id })}
                  onPlaying={() => {
                    if (!hasMarkedFullMediaReadyRef.current) {
                      hasMarkedFullMediaReadyRef.current = true;
                      markPerformanceFlow(diagnosticsFlowId, 'audio-playing', { imageId: image.id });
                      finishPerformanceFlow(diagnosticsFlowId, {
                        imageId: image.id,
                        mediaType: 'audio',
                        status: 'playing',
                      });
                    }
                  }}
                />
              </div>
            ) : isVideo ? (
              <div data-no-window-drag="true" className="h-full min-h-0 w-full min-w-0">
                <VideoPlayer
                  key={image.id}
                  src={imageUrl}
                  poster={preferredThumbnailUrl ?? undefined}
                  autoPlay={shouldAutoPlayMedia}
                  externalPath={externalMediaPath}
                  diagnostics={{ fileName: image.name, surface: isSlideshowMode ? 'slideshow' : 'image-modal' }}
                  hasAudioTrack={Boolean((image.metadata?.normalizedMetadata as any)?.audio)}
                  onContextMenu={handleContextMenu}
                  onLoadedMetadata={(event) => {
                    const duration = event.currentTarget.duration;
                    setSlideshowVideoDuration(Number.isFinite(duration) && duration > 0 ? duration : null);
                    markPerformanceFlow(diagnosticsFlowId, 'video-loadedmetadata', { imageId: image.id });
                  }}
                  onCanPlay={() => markPerformanceFlow(diagnosticsFlowId, 'video-canplay', { imageId: image.id })}
                  onPlaying={() => {
                    if (!hasMarkedFullMediaReadyRef.current) {
                      hasMarkedFullMediaReadyRef.current = true;
                      markPerformanceFlow(diagnosticsFlowId, 'video-playing', { imageId: image.id });
                      finishPerformanceFlow(diagnosticsFlowId, {
                        imageId: image.id,
                        mediaType: 'video',
                        status: 'playing',
                      });
                    }
                  }}
                  onEnded={handleVideoEnded}
                />
              </div>
            ) : (
              <>
                <img
                  ref={fullImageElementRef}
                  src={displayedImageUrl}
                  alt={image.name}
                  className="max-w-full max-h-full object-contain select-none image-alpha-grid"
                  onLoad={(event) => {
                    const target = event.currentTarget;
                    const naturalWidth = target.naturalWidth || target.width;
                    const naturalHeight = target.naturalHeight || target.height;
                    if (naturalWidth > 0 && naturalHeight > 0) {
                      setDisplayedImageNaturalSize({ width: naturalWidth, height: naturalHeight });
                    }
                    const loadedUrl = target.currentSrc || target.src;
                    const loadedSourceImage = Boolean(imageUrl && loadedUrl === imageUrl);
                    if (isFullImageSourceReady && loadedSourceImage && naturalWidth > 0 && naturalHeight > 0) {
                      setImageEditSourceDimensions({ width: naturalWidth, height: naturalHeight });
                    }
                    updateCropImageBounds();
                    if (!hasMarkedFullMediaReadyRef.current) {
                      hasMarkedFullMediaReadyRef.current = true;
                      markPerformanceFlow(diagnosticsFlowId, 'image-onload', { imageId: image.id });
                      finishPerformanceFlow(diagnosticsFlowId, {
                        imageId: image.id,
                        mediaType: 'image',
                        status: 'onload',
                      });
                    }
                  }}
                  onContextMenu={handleContextMenu}
                  onPointerDown={showOriginalForAdjustmentCompare}
                  onPointerUp={hideOriginalForAdjustmentCompare}
                  onPointerCancel={hideOriginalForAdjustmentCompare}
                  onPointerLeave={hideOriginalForAdjustmentCompare}
                  onDragStart={handleDragStart}
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    transition: isDragging || viewerZoomMode !== 'manual' ? 'none' : 'transform 0.1s ease-out',
                    opacity: viewerZoomMode === 'actual' && !displayedImageNaturalSize ? 0 : 1,
                  }}
                  title={hasImageEditChanges && editedPreviewUrl ? t('imageViewer.navigation.holdCompare') : undefined}
                  draggable={canDragExternally && zoom === 1}
                />
                {showCropOverlay && cropOverlayStyle && (
                  <div
                    data-no-window-drag="true"
                    className="absolute z-30 cursor-move border-2 border-cyan-300 bg-cyan-300/10 shadow-[0_0_0_9999px_rgba(0,0,0,0.38)]"
                    style={cropOverlayStyle}
                    onPointerDown={handleCropDragStart}
                    onPointerMove={handleCropDragMove}
                    onPointerUp={handleCropDragEnd}
                    onPointerCancel={handleCropDragEnd}
                    title={t('imageViewer.navigation.moveCrop')}
                  >
                    <div className="absolute left-1/3 top-0 h-full w-px bg-cyan-200/45" />
                    <div className="absolute left-2/3 top-0 h-full w-px bg-cyan-200/45" />
                    <div className="absolute left-0 top-1/3 h-px w-full bg-cyan-200/45" />
                    <div className="absolute left-0 top-2/3 h-px w-full bg-cyan-200/45" />
                  </div>
                )}
                {isRenderingEditedPreview && hasImageEditChanges && (
                  <div className="absolute bottom-4 right-4 z-30 rounded-md border border-white/10 bg-black/60 px-2 py-1 text-xs text-white/80 backdrop-blur-sm">
                    {translateViewer('imageViewer.editor.rendering')}
                  </div>
                )}
              </>
            )
          ) : (
            <div className="w-full h-full animate-pulse bg-gray-700 rounded-md"></div>
          )}

          {onNavigatePrevious && !isExr && (
            <button
              data-no-window-drag="true"
              type="button"
              disabled={currentIndex <= 0 || totalImages <= 1}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                navigateManually('previous');
              }}
              className="absolute inset-y-0 left-0 z-20 flex w-16 items-center justify-start pl-2 text-white transition-opacity duration-150 hover:bg-gradient-to-r hover:from-white/15 hover:to-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 disabled:cursor-default disabled:opacity-25 sm:w-20 lg:w-24"
              aria-label={t('imageViewer.navigation.previous')}
              title={t('imageViewer.navigation.previous')}
            >
              <ChevronLeft className="h-9 w-9 rounded-full border border-white/20 bg-black/50 p-1" aria-hidden="true" />
            </button>
          )}
          {onNavigateNext && !isExr && (
            <button
              data-no-window-drag="true"
              type="button"
              disabled={currentIndex < 0 || currentIndex >= totalImages - 1 || totalImages <= 1}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                navigateManually('next');
              }}
              className="absolute inset-y-0 right-0 z-20 flex w-16 items-center justify-end pr-2 text-white transition-opacity duration-150 hover:bg-gradient-to-l hover:from-white/15 hover:to-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 disabled:cursor-default disabled:opacity-25 sm:w-20 lg:w-24"
              aria-label={t('imageViewer.navigation.next')}
              title={t('imageViewer.navigation.next')}
            >
              <ChevronRight className="h-9 w-9 rounded-full border border-white/20 bg-black/50 p-1" aria-hidden="true" />
            </button>
          )}

          <div data-no-window-drag="true" className="absolute top-4 left-4 z-30 max-w-[min(80vw,520px)] rounded-lg border border-white/20 bg-black/60 px-3 py-1 text-sm font-medium text-white backdrop-blur-sm">
            {onNavigateToIndex && totalImages > 1 ? (
              <form
                className="whitespace-nowrap text-xs text-white/80"
                onPointerDown={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.stopPropagation()}
                onClick={(event) => event.stopPropagation()}
                onSubmit={(event) => {
                  event.preventDefault();
                  const input = event.currentTarget.querySelector('input');
                  if (!input) return;

                  const value = input.value.trim();
                  const index = Number(value) - 1;
                  if (!/^\d+$/.test(value) || index < 0 || index >= totalImages) {
                    input.setCustomValidity(t('imageViewer.navigation.jumpToImage', { total: totalImages }));
                    input.reportValidity();
                    return;
                  }

                  input.blur();
                  if (index !== currentIndex) {
                    setIsChainedPlayback(false);
                    navigationDirectionRef.current = index > currentIndex ? 'next' : 'previous';
                    onNavigateToIndex(index);
                  }
                }}
              >
                <label className="inline-flex cursor-text items-center gap-1" title={t('imageViewer.navigation.jumpToImage', { total: totalImages })}>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label={t('imageViewer.navigation.jumpToImage', { total: totalImages })}
                    className="cursor-text rounded-sm bg-transparent text-right tabular-nums text-white hover:bg-white/15 focus:bg-white/15 focus:outline focus:outline-1 focus:outline-blue-400"
                    style={{ width: `${String(totalImages).length}ch` }}
                    value={imagePositionDraft ?? String(currentIndex + 1)}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => {
                      event.currentTarget.setCustomValidity('');
                      setImagePositionDraft(event.currentTarget.value);
                    }}
                    onBlur={(event) => {
                      event.currentTarget.setCustomValidity('');
                      setImagePositionDraft(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.preventDefault();
                        event.stopPropagation();
                        event.currentTarget.blur();
                      }
                    }}
                  />
                  <span>/ {totalImages}</span>
                </label>
              </form>
            ) : (
              <div className="whitespace-nowrap text-xs text-white/80">
                {currentIndex + 1} / {totalImages}
              </div>
            )}
            {isSlideshowMode && slideshowShowFilename && (
              <div className="mt-0.5 truncate" title={image.name}>
                {image.name}
              </div>
            )}
          </div>

          {!isPlayableMedia && !isModel3D && (
            <div data-no-window-drag="true" className={`absolute bottom-4 left-4 z-30 flex flex-col gap-2 rounded-lg border border-white/10 bg-black/35 p-2 backdrop-blur-sm transition-opacity duration-300 ease-out ${mediaOverlayVisibilityClass}`}>
              <button
                onClick={handleZoomIn}
                disabled={zoom >= maxViewerZoom}
                className="rounded p-2 text-white/90 transition-all hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
                title={zoom >= maxViewerZoom ? t('imageViewer.maximumZoom') : t('comparisonPane.zoomIn')}
                aria-label={zoom >= maxViewerZoom ? t('imageViewer.maximumZoom') : t('comparisonPane.zoomIn')}
              >
                <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>
              <div className="min-w-10 text-center font-mono text-xs text-white/80">{zoomLabel}</div>
              <button
                onClick={handleZoomOut}
                disabled={zoom <= minViewerZoom}
                className="rounded p-2 text-white/90 transition-all hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
                title={zoom <= minViewerZoom ? t('imageViewer.minimumZoom') : t('comparisonPane.zoomOut')}
                aria-label={zoom <= minViewerZoom ? t('imageViewer.minimumZoom') : t('comparisonPane.zoomOut')}
              >
                <svg aria-hidden="true" className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                </svg>
              </button>
              <button
                onClick={handleActualSize}
                className={`rounded p-2 text-xs text-white/90 transition-all hover:bg-white/10 ${isActualSizeZoom ? 'bg-white/15 ring-1 ring-white/25' : ''}`}
                title={isActualSizeZoom ? t('imageViewer.actualSizeCurrent') : t('imageViewer.actualSize')}
                aria-label={isActualSizeZoom ? t('imageViewer.actualSizeCurrent') : t('imageViewer.actualSize')}
              >
                1:1
              </button>
              <button
                onClick={handleFitToScreen}
                className={`rounded p-2 text-xs text-white/90 transition-all hover:bg-white/10 ${isFitZoom ? 'bg-white/15 ring-1 ring-white/25' : ''}`}
                title={isFitZoom ? t('imageViewer.fitToScreenCurrent') : t('imageViewer.fitToScreen')}
                aria-label={isFitZoom ? t('imageViewer.fitToScreenCurrent') : t('imageViewer.fitToScreen')}
              >
                {t('settings.viewer.fit')}
              </button>
            </div>
          )}

          {isSlideshowMode && (
            <div
              data-no-window-drag="true"
              className="absolute bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center justify-center gap-2 rounded-lg border border-white/10 bg-black/60 px-3 py-2 text-white shadow-xl backdrop-blur-sm"
              onClick={(event) => event.stopPropagation()}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setIsSlideshowPlaying((current) => !current)}
                className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-sm font-medium transition-colors hover:bg-white/20"
                title={isSlideshowPlaying ? t('imageViewer.pauseSlideshow') : t('imageViewer.playSlideshow')}
              >
                {isSlideshowPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {isSlideshowPlaying ? t('settings.visualSearch.pause') : t('imageViewer.play')}
              </button>
              <button
                type="button"
                onClick={exitSlideshow}
                className="rounded-md bg-white/10 p-1.5 text-white/90 transition-colors hover:bg-white/20"
                aria-label={t('imageViewer.exitSlideshow')}
                title={t('imageViewer.exitSlideshow')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {!isSlideshowMode && (
          <div data-no-window-drag="true" className={`absolute top-4 right-4 z-30 flex items-end gap-2 transition-opacity duration-300 ease-out ${mediaOverlayVisibilityClass}`}>
            {isFullscreen ? (
              <div className="flex flex-row items-center gap-2">
                <button
                  onClick={toggleFullscreen}
                  className="rounded-full border border-white/10 bg-black/35 p-2 text-white/90 transition-colors hover:bg-black/55"
                  title={t('imageViewer.navigation.exitFullscreen', { shortcut: toggleFullscreenKeybinding })}
                >
                  <Minimize2 className="h-4 w-4" />
                </button>
                <button
                    onClick={onClose}
                    className="rounded-full border border-white/10 bg-black/35 p-2 text-white/90 transition-colors hover:bg-black/55"
                    aria-label={t('imageViewer.navigation.closeImage')}
                    title={t('imageViewer.navigation.closeEscape')}
                  >
                    <X className="w-4 h-4" />
                  </button>
              </div>
            ) : (
              <div className="flex flex-row items-center gap-2">
                {canEditImage && onOpenImageEditor && (
                  <button
                    onClick={() => {
                      if (!canUseImageEditor) {
                        showProModal('image_editor');
                        return;
                      }
                      onOpenImageEditor(liveImage);
                    }}
                    className="rounded-full border border-white/10 bg-black/35 p-2 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/55"
                    title={!canUseImageEditor && initialized ? t('imageViewer.navigation.editorPro') : t('imageViewer.navigation.openEditor')}
                  >
                    <ImageIcon className="h-4 w-4" />
                  </button>
                )}
                {canEditImage && (
                  <button
                    onClick={() => {
                      if (!canUseImageEditor) {
                        showProModal('image_editor');
                        return;
                      }
                      setIsAdjustmentPanelOpen((current) => !current);
                      setIsSidebarCollapsed(false);
                      setSidebarTab('details');
                    }}
                    className={`rounded-full border p-2 text-white/90 backdrop-blur-sm transition-colors ${
                      isAdjustmentPanelOpen
                        ? 'border-cyan-400/40 bg-cyan-500/25'
                        : 'border-white/10 bg-black/35 hover:bg-black/55'
                    }`}
                    title={!canUseImageEditor && initialized ? t('imageViewer.navigation.adjustmentsPro') : isAdjustmentPanelOpen ? t('imageViewer.navigation.hideAdjustments') : t('imageViewer.navigation.editAdjustments')}
                    aria-label={!canUseImageEditor && initialized ? t('imageViewer.navigation.adjustmentsPro') : isAdjustmentPanelOpen ? t('imageViewer.navigation.hideAdjustments') : t('imageViewer.navigation.editAdjustments')}
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={() => setDetailsPlacement((current) => current === 'right' ? 'bottom' : 'right')}
                  className="rounded-full border border-white/10 bg-black/35 p-2 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/55"
                  title={showSidebarOnRight ? t('imageViewer.navigation.detailsBottom') : t('imageViewer.navigation.detailsRight')}
                  aria-label={showSidebarOnRight ? t('imageViewer.navigation.detailsBottom') : t('imageViewer.navigation.detailsRight')}
                >
                  {showSidebarOnRight ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
                <button
                  onClick={() => setIsSidebarCollapsed((current) => !current)}
                  className="rounded-full border border-white/10 bg-black/35 p-2 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/55"
                  title={showSidebar ? t('imageViewer.navigation.hideSidebar') : t('imageViewer.navigation.showSidebar')}
                  aria-label={showSidebar ? t('imageViewer.navigation.hideSidebar') : t('imageViewer.navigation.showSidebar')}
                >
                  {showSidebar ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <button
                  onClick={toggleFullscreen}
                  className="rounded-full border border-white/10 bg-black/35 p-2 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/55"
                  title={t('imageViewer.navigation.fullscreen', { shortcut: toggleFullscreenKeybinding })}
                  aria-label={t('imageViewer.navigation.fullscreen', { shortcut: toggleFullscreenKeybinding })}
                >
                  <Maximize2 className="h-4 w-4" />
                </button>
                <button
                  onClick={onClose}
                  className="rounded-full border border-white/10 bg-black/35 p-2 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/55"
                  aria-label={t('imageViewer.navigation.closeImage')}
                  title={t('imageViewer.navigation.closeEscape')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
          )}
        </div>

        {/* Metadata Panel */}
        {showSidebar && (
        <>
        <div
          data-window-drag-region="details"
          className={`w-full ${
            showSidebarOnBottom
              ? `border-t border-gray-800/80 ${isResizingSidebar ? 'transition-none' : 'transition-[height] duration-300 ease-in-out'}`
              : `h-full border-l border-transparent ${isResizingSidebar ? 'transition-none' : 'transition-[width] duration-300 ease-in-out'}`
          } relative flex flex-col bg-gray-900`}
          style={
            showSidebarOnBottom
              ? { height: sidebarHeight, minHeight: DETAILS_SIDEBAR_MIN_HEIGHT, maxHeight: `${DETAILS_SIDEBAR_MAX_RATIO * 100}%` }
              : { width: sidebarWidth, minWidth: DETAILS_SIDEBAR_MIN_WIDTH, maxWidth: `${DETAILS_SIDEBAR_MAX_RATIO * 100}%` }
          }
          onContextMenu={handleSelectionContextMenu}
        >
          {showSidebarOnBottom ? (
            <div
              onPointerDown={(event) => handleDetailsSidebarResizeStart(event, 'vertical')}
              className="absolute inset-x-0 top-0 z-50 flex h-3 -translate-y-1/2 cursor-row-resize items-center justify-center touch-none"
              title={t('imageViewer.navigation.resizeSidebar')}
            >
              <div className={`h-1 w-16 rounded-full transition-colors duration-150 ${isResizingSidebar ? 'bg-blue-400/90 shadow-[0_0_16px_rgba(96,165,250,0.55)]' : 'bg-gray-500/70 hover:bg-blue-400/80'}`} />
            </div>
          ) : (
            <div
              onPointerDown={(event) => handleDetailsSidebarResizeStart(event, 'horizontal')}
              className="absolute left-0 top-0 z-50 flex h-full w-3 -translate-x-1/2 cursor-col-resize items-center justify-center touch-none"
              title={t('imageViewer.navigation.resizeSidebar')}
            >
              <div className={`h-16 w-1 rounded-full transition-colors duration-150 ${isResizingSidebar ? 'bg-blue-400/90 shadow-[0_0_16px_rgba(96,165,250,0.55)]' : 'bg-gray-500/70 hover:bg-blue-400/80'}`} />
            </div>
          )}
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {canEditImage && (
            <>
              {(onOpenImageEditor || !isAdjustmentPanelOpen) && (
                <div className="grid grid-cols-2 gap-2">
                  {onOpenImageEditor && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!canUseImageEditor) {
                          showProModal('image_editor');
                          return;
                        }
                        onOpenImageEditor(liveImage);
                      }}
                      className={`ui-btn h-8 ${isAdjustmentPanelOpen ? 'col-span-2' : ''}`}
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-gray-400" />
                      <span className="truncate">{t('imageViewer.navigation.openEditor')}</span>
                      {!canUseDuringTrialOrPro && initialized && <ProBadge size="sm" />}
                    </button>
                  )}

                  {!isAdjustmentPanelOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!canUseImageEditor) {
                          showProModal('image_editor');
                          return;
                        }
                        setIsAdjustmentPanelOpen(true);
                      }}
                      className={`ui-btn h-8 ${!onOpenImageEditor ? 'col-span-2' : ''}`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5 text-gray-400" />
                      <span className="truncate">{translateViewer('imageViewer.details.adjustImage')}</span>
                      {!canUseDuringTrialOrPro && initialized && <ProBadge size="sm" />}
                    </button>
                  )}
                </div>
              )}

              {isAdjustmentPanelOpen && canUseImageEditor && (
                <ImageAdjustmentPanel
                  recipe={normalizedImageEditRecipe}
                  onChange={setImageEditRecipe}
                  onReset={() => setImageEditRecipe(DEFAULT_IMAGE_EDIT_RECIPE)}
                  onSaveAs={() => void handleSaveEditedImageAs()}
                  onOverwrite={() => void handleOverwriteEditedImage()}
                  sourceDimensions={imageEditSourceDimensions || undefined}
                  activeTab={imageEditorTab}
                  onActiveTabChange={setImageEditorTab}
                  canOverwrite={canOverwriteEditedImage}
                  overwriteUnavailableReason={t('imageViewer.errors.pngOverwrite')}
                  isSaving={isSavingEditedImage}
                  disabled={!isFullImageSourceReady}
                  onAIUpscale={() => void handleAIUpscale()}
                  canAIUpscale={canUseComfyUI}
                  aiUpscaleDisabledReason={t('imageViewer.adjustments.enableComfy')}
                  isAIUpscaling={isGeneratingComfyUI}
                />
              )}
            </>
          )}

          {/* Annotations Section */}
          <div className="bg-gray-900/50 p-3 rounded-lg border border-gray-700/50 space-y-2">
            {/* Favorite, Rating, and Tags */}
            <div className="space-y-3">
              <div className="flex w-fit max-w-full flex-wrap items-center gap-x-1 gap-y-2 rounded-lg border border-gray-700/60 bg-gray-950/30 px-1.5 py-1.5">
                <motion.button
                  onClick={handleToggleFavorite}
                  whileTap={{ scale: 0.9 }}
                  className={`shrink-0 p-1 rounded transition-all focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none ${
                    currentIsFavorite
                      ? 'text-rose-400 hover:text-rose-300'
                      : 'text-gray-500 hover:text-rose-400'
                  }`}
                  title={currentIsFavorite ? t('libraryGallery.removeFromFavorites') : t('libraryGallery.addToFavorites')}
                  aria-label={currentIsFavorite ? t('libraryGallery.removeFromFavorites') : t('libraryGallery.addToFavorites')}
                >
                  <Heart className={`w-5 h-5 ${currentIsFavorite ? 'fill-current' : ''}`} />
                </motion.button>
                <div className="h-5 w-px shrink-0 bg-gray-700/70" />
                <RatingStars rating={currentRating} onChange={handleSetRating} size={16} />
                <div className="h-5 w-px shrink-0 bg-gray-700/70" />
                <button
                  type="button"
                  onClick={handleToggleRejected}
                  className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/70 ${isRejected ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30' : 'text-gray-500 hover:bg-gray-800 hover:text-amber-300'}`}
                  aria-pressed={isRejected}
                  aria-label={isRejected ? translateViewer('imageViewer.details.rejectedRestore') : translateViewer('imageViewer.details.rejectCandidate')}
                  title={isRejected ? translateViewer('imageViewer.details.restoreCandidate') : translateViewer('imageViewer.details.rejectHint')}
                >
                  <Ban className="h-4 w-4" />
                </button>
                <div ref={setNoteActionsHost} className="contents" />
              </div>

              {/* Tags Pills */}
              <div className="space-y-2">
                {/* Add Tag Input */}
                <TagInputCombobox
                  ref={tagInputRef}
                  value={tagInput}
                  onValueChange={(value) => {
                    setTagInput(value);
                    if (onRequestTagSuggestions && value.trim()) {
                      void onRequestTagSuggestions(value).then(setRemoteAvailableTags);
                    }
                  }}
                  onSubmit={handleAddTag}
                  recentTags={recentTags}
                  availableTags={onRequestTagSuggestions ? remoteAvailableTags : availableTags}
                  excludedTags={currentTags}
                  suggestionLimit={tagSuggestionLimit}
                  placeholder={t('imageViewer.preview.addTag')}
                  inputClassName="ui-input"
                  dropdownClassName="absolute z-10 mt-1 max-h-32 w-full overflow-y-auto rounded-lg border border-gray-600 bg-gray-800 shadow-lg"
                  optionClassName="w-full text-left px-2 py-1.5 text-xs text-gray-200 hover:bg-gray-700 flex justify-between items-center"
                  activeOptionClassName="bg-gray-700 text-white"
                  metaClassName="text-xs text-gray-500"
                  onEscape={() => {
                    setTagInput('');
                    tagInputRef.current?.focus();
                  }}
                />

                {/* Current Tags */}
                {currentTags && currentTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {currentTags.map(tag => (
                      <button
                        key={tag}
                        onClick={() => handleRemoveTag(tag)}
                        className="flex items-center gap-1 bg-blue-600/20 border border-blue-500/50 text-blue-300 px-2 py-0.5 rounded-full text-xs hover:bg-red-600/20 hover:border-red-500/50 hover:text-red-300 transition-all"
                        title={translateViewer('imageViewer.details.clickRemove')}
                      >
                        {tag}
                        <X size={12} />
                      </button>
                    ))}
                  </div>
                )}

                {/* Tag Suggestions */}
                {tagInput.trim().length === 0 && recentTagSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {recentTagSuggestions.map(tag => (
                      <button
                        key={tag}
                        onClick={() => addTagToImage(image.id, tag)}
                        className="text-xs bg-gray-700/30 text-gray-400 px-1.5 py-0.5 rounded hover:bg-gray-600 hover:text-gray-200"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-medium uppercase tracking-wider text-gray-400">{t('imageViewer.preview.autoTags')}</p>
                    {currentAutoTags.length > 0 && (
                      <button type="button" className="ml-auto text-xs text-gray-400 hover:text-red-400" onClick={() => {
                        if (window.confirm(t('imageViewer.preview.deleteAutoTags'))) void handleRemoveAutoTag();
                      }}>
                        {translateViewer('librarySearch.clearAll')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleAutoTagImage()}
                      disabled={!liveImage.prompt?.trim() || isAutoTagging || requestedAutoTagImageId !== null}
                      className="text-xs font-medium text-accent hover:underline disabled:cursor-not-allowed disabled:text-gray-500 disabled:no-underline"
                      title={!liveImage.prompt?.trim()
                        ? translateViewer('imageViewer.details.noPromptAutoTag')
                        : currentAutoTags.length > 0
                          ? translateViewer('imageViewer.details.otherTags')
                          : translateViewer('imageViewer.details.autoTagOnly')}
                      aria-label={currentAutoTags.length > 0 ? translateViewer('imageViewer.details.regenerateTags') : translateViewer('imageViewer.details.generateTags')}
                    >
                      {requestedAutoTagImageId === liveImage.id || autoTaggingImageId === liveImage.id
                        ? translateViewer('imageViewer.details.generating')
                        : currentAutoTags.length > 0 ? translateViewer('imageViewer.details.regenerate') : translateViewer('imageViewer.preview.generate')}
                    </button>
                  </div>
                  {autoTagError?.imageId === liveImage.id && <p role="alert" className="text-xs text-red-400">{autoTagError.message}</p>}
                  {currentAutoTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {currentAutoTags.map(tag => (
                        <div key={`auto-${tag}`} className="inline-flex items-center overflow-hidden rounded-md border border-gray-700/70 bg-gray-800/70">
                          <button
                            onClick={() => handlePromoteAutoTag(tag)}
                            className="px-1.5 py-0.5 text-gray-400 transition-colors hover:bg-accent/20 hover:text-accent"
                            title={translateViewer('imageViewer.details.promoteTag')}
                          >
                            <ArrowUp size={12} />
                          </button>
                          <span className="px-1 text-xs text-gray-200">{tag}</span>
                          <button
                            onClick={() => handleRemoveAutoTag(tag)}
                            className="px-1.5 py-0.5 text-gray-400 transition-colors hover:bg-red-500/20 hover:text-red-300"
                            title={translateViewer('imageViewer.details.removeAutoTag')}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {nMeta && showComfyUIContext && (
            <div className="rounded-lg border border-gray-700/50 bg-gray-900/50 p-2">
              <div className="flex gap-2">
                <button
                  onClick={() => setSidebarTab('details')}
                  className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    sidebarTab === 'details'
                      ? 'bg-gray-800 text-gray-100 ring-1 ring-gray-600'
                      : 'text-gray-400 hover:bg-gray-800/70 hover:text-gray-200'
                  }`}
                >
                  {translateViewer('imageViewer.details.details')}
                </button>
                <button
                  onClick={() => {
                    if (!canUseComfyUI) {
                      showProModal('comfyui');
                      return;
                    }
                    setSidebarTab('workflow');
                  }}
                  className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                    sidebarTab === 'workflow'
                      ? 'bg-purple-500/15 text-purple-100 ring-1 ring-purple-400/40'
                      : 'text-gray-300 hover:bg-gray-800/70 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span>{translateViewer('imageViewer.details.workflowTools')}</span>
                    {!canUseComfyUI && initialized && <ProBadge size="sm" />}
                  </span>
                </button>
              </div>
            </div>
          )}

          {sidebarTab === 'details' ? (
            <div className="space-y-4">
          <ImageNotes
            key={liveImage.id}
            originalNotes={getMetadataNotes(nMeta)}
            notesOverride={shadowMetadata?.notes}
            isLoading={isShadowLoading}
            showOriginal={showOriginal && hasShadowEdits}
            actionsHost={noteActionsHost}
            onSave={(notes) => saveShadowMetadata({ notes })}
            onCopy={(notes) => void copyToClipboard(notes, t('comparison.notes'))}
          />

          {nMeta ? (
            <div className="space-y-4">
              {/* Prompt Section - Always Visible */}
              <div className="space-y-3">
                <ImageLineageSection
                  image={liveImage}
                  metadata={nMeta}
                  onOpenImage={onOpenLineageImage ?? (() => undefined)}
                />
                <MetadataItem
                  label={t('libraryGallery.prompt')}
                  value={effectiveMetadata?.prompt}
                  isPrompt
                  onCopy={() => copyToClipboard(effectiveMetadata?.prompt || '', t('libraryGallery.prompt'), true)}
                  labelAction={
                    <button
                      type="button"
                      disabled={isBookmarkPending || isShadowLoading || Boolean(shadowError)}
                      onClick={async () => {
                        try {
                          const message = await togglePromptBookmark(liveImage, {
                            directoryPath,
                            showOriginal,
                            shadowMetadata,
                            shadowReady: !isShadowLoading && !shadowError,
                          });
                          if (message) setSuccess(message);
                        } catch (cause) {
                          setError(cause instanceof Error ? cause.message : t('imageViewer.preview.bookmarkFailed'));
                        }
                      }}
                      className="inline-flex rounded p-0.5 text-accent hover:bg-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
                      title={isPromptSaved ? t('imageViewer.preview.removePrompt') : t('imageViewer.preview.savePrompt')}
                      aria-label={isPromptSaved ? t('imageViewer.preview.removePrompt') : t('imageViewer.preview.savePrompt')}
                      aria-pressed={isPromptSaved}
                    >
                      <Bookmark size={14} fill={isPromptSaved ? 'currentColor' : 'none'} />
                    </button>
                  }
                />
                <MetadataItem label={t('libraryGallery.negativePrompt')} value={effectiveMetadata?.negativePrompt} isPrompt onCopy={() => copyToClipboard(effectiveMetadata?.negativePrompt || '', t('libraryGallery.negativePrompt'), true)} />
                
                {/* Shadow Resources List */}
                {shadowMetadata?.resources && shadowMetadata.resources.length > 0 && (
                  <div className="bg-gray-900/50 p-3 rounded-md border border-gray-700/50">
                     <p className="font-semibold text-gray-400 text-xs uppercase tracking-wider mb-2">{translateViewer('imageViewer.details.overrideResources')}</p>
                     <ul className="space-y-1">
                       {shadowMetadata.resources.map(r => (
                         <li key={r.id} className="text-sm text-gray-200 flex justify-between">
                           <span>{r.name} <span className="text-gray-500 text-xs">({r.type})</span></span>
                           {r.weight !== undefined && <span className="text-gray-400 text-xs">{r.weight}</span>}
                         </li>
                       ))}
                     </ul>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <MetadataItem label={t('libraryGallery.seed')} value={effectiveMetadata?.seed} onCopy={() => copyToClipboard(String(effectiveMetadata?.seed || ''), t('libraryGallery.seed'), true)} />
                  <MetadataItem
                    label={t('libraryGallery.model')}
                    value={effectiveMetadata?.model}
                    onCopy={() => copyToClipboard(effectiveMetadata?.model || '', t('libraryGallery.model'), true)}
                    renderValue={checkpointRef
                      ? (value) => <CivitaiResourceLink resource={checkpointRef}>{value}</CivitaiResourceLink>
                      : undefined}
                  />
                </div>
              </div>

              {/* Details Section - Collapsible */}
              <div>
                <motion.button
                  onClick={() => setShowDetails(!showDetails)} 
                  whileTap={{ scale: 0.99 }}
                  className="text-gray-600 dark:text-gray-300 text-sm w-full text-left py-2 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  <span className="font-semibold">{isModel3D ? translateViewer('imageViewer.preview.generation3d') : translateViewer('imageViewer.details.generationDetails')}</span>
                  {showDetails ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </motion.button>
                {showDetails && (
                  <div className="space-y-3 mt-3">
                    {nMeta.generationType && (
                      <MetadataItem label={t('imageViewer.preview.generationType')} value={getGenerationTypeLabel(nMeta.generationType, t)} />
                    )}
                    <MetadataItem
                      label={t('libraryGallery.model')}
                      value={nMeta.model}
                      onCopy={(v) => copyToClipboard(v, "Model", true)}
                      renderValue={checkpointRef
                        ? (value) => <CivitaiResourceLink resource={checkpointRef}>{value}</CivitaiResourceLink>
                        : undefined}
                    />
                    {nMeta.generator && (
                      <MetadataItem label={t('comparison.generator')} value={nMeta.generator} />
                    )}
                    {((nMeta as any).vae || (nMeta as any).vaes?.[0]?.name) && (
                      <MetadataItem label="VAE" value={(nMeta as any).vae || (nMeta as any).vaes?.[0]?.name} />
                    )}
                    {effectiveMetadata?.loras && effectiveMetadata.loras.length > 0 && (
                      <div className="bg-gray-900/50 p-3 rounded-md border border-gray-700/50">
                        <p className="font-semibold text-gray-400 text-xs uppercase tracking-wider">{t('comparison.loras')}</p>
                        <ul aria-label={t('comparison.loras')} className="mt-2 divide-y divide-gray-700/50">
                          {effectiveMetadata.loras.map((lora, index) => {
                            const { name, weight } = getLoRADisplay(lora);
                            const rawName = typeof lora === 'string' ? lora : (lora.name || lora.model_name || name);
                            const ref = loraRefByName.get(normalizeResourceName(rawName))
                              ?? loraRefByName.get(normalizeResourceName(name));
                            return (
                              <li key={index} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
                                <span className="min-w-0 text-gray-200 text-sm break-all" title={name}>
                                  {ref ? <CivitaiResourceLink resource={ref}>{name}</CivitaiResourceLink> : name}
                                </span>
                                {weight !== undefined && (
                                  <span title={translateViewer('imageViewer.details.loraWeight')} className="shrink-0 rounded bg-gray-800 px-2 py-0.5 text-xs font-mono tabular-nums text-gray-300 border border-gray-700/50">
                                    {weight}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <MetadataItem label={t('libraryGallery.steps')} value={effectiveMetadata?.steps} onCopy={(v) => copyToClipboard(v, "Steps", true)} />
                      <MetadataItem label={t('comparison.cfgScale')} value={effectiveMetadata?.cfg_scale} onCopy={(v) => copyToClipboard(v, "CFG Scale", true)} />
                      {nMeta.clip_skip && nMeta.clip_skip > 1 && (
                        <MetadataItem label={t('comparison.clipSkip')} value={nMeta.clip_skip} />
                      )}
                      <MetadataItem label={t('libraryGallery.seed')} value={effectiveMetadata?.seed} onCopy={(v) => copyToClipboard(v, "Seed", true)} />
                      <MetadataItem label={t('librarySearch.sampler')} value={effectiveMetadata?.sampler} onCopy={(v) => copyToClipboard(v, "Sampler", true)} />
                      <MetadataItem label={t('librarySearch.scheduler')} value={effectiveMetadata?.scheduler} onCopy={(v) => copyToClipboard(v, "Scheduler", true)} />
                      <MetadataItem label={t('librarySearch.dimensions')} value={effectiveMetadata?.width && effectiveMetadata?.height ? `${effectiveMetadata.width}x${effectiveMetadata.height}` : undefined} onCopy={(v) => copyToClipboard(v, "Dimensions", true)} />
                      {(nMeta as any).denoise != null && (nMeta as any).denoise < 1 && (
                        <MetadataItem label={t('imageViewer.preview.denoise')} value={(nMeta as any).denoise} />
                      )}
                    </div>
                    {nMeta.model_3d && (
                      <div className="grid grid-cols-2 gap-2 border-t border-gray-700/50 pt-3">
                        <MetadataItem label={t('imageViewer.preview.format3d')} value={nMeta.model_3d.format?.toUpperCase()} />
                        <MetadataItem label={t('imageViewer.preview.vertices')} value={nMeta.model_3d.vertexCount} />
                        <MetadataItem label={t('imageViewer.preview.faces')} value={nMeta.model_3d.faceCount} />
                        <MetadataItem label={t('imageViewer.preview.materials')} value={nMeta.model_3d.materialCount} />
                        <MetadataItem label={t('imageViewer.preview.textures')} value={nMeta.model_3d.hasTextures == null ? undefined : (nMeta.model_3d.hasTextures ? t('imageViewer.preview.yes') : t('imageViewer.preview.no'))} />
                        <MetadataItem label={t('imageViewer.preview.sourceNode')} value={nMeta.model_3d.sourceNodeClass} />
                      </div>
                    )}
                    {videoInfo && (
                      <div className="grid grid-cols-2 gap-2">
                        <MetadataItem label={t('imageViewer.preview.frames')} value={videoInfo.frame_count} />
                        <MetadataItem label="FPS" value={videoInfo.frame_rate != null ? Number(videoInfo.frame_rate).toFixed(2) : undefined} />
                        {effectiveDuration != null && (
                          <MetadataItem label={t('imageViewer.preview.duration')} value={formatDurationSeconds(Number(effectiveDuration))} />
                        )}
                        <MetadataItem label={t('imageViewer.preview.videoCodec')} value={videoInfo.codec} />
                        <MetadataItem 
                          label={t('imageViewer.preview.videoFormat')}
                          value={(() => {
                            if (!videoInfo.format) return undefined;
                            const formats = videoInfo.format.split(',');
                            const ext = image.name.split('.').pop()?.toLowerCase();
                            if (ext && formats.includes(ext)) return ext;
                            return formats[0];
                          })()} 
                        />
                      </div>
                    )}
                    {audioInfo && (
                      <div className="grid grid-cols-2 gap-2">
                        {effectiveDuration != null && (
                          <MetadataItem label={t('imageViewer.preview.duration')} value={formatDurationSeconds(Number(effectiveDuration))} />
                        )}
                        <MetadataItem label={t('imageViewer.preview.audioCodec')} value={audioInfo.codec} />
                        <MetadataItem label={t('imageViewer.preview.audioFormat')} value={audioInfo.format} />
                        <MetadataItem label={t('imageViewer.preview.sampleRate')} value={audioInfo.sample_rate ? `${audioInfo.sample_rate} Hz` : undefined} />
                        <MetadataItem label={t('imageViewer.preview.channels')} value={audioInfo.channels} />
                        <MetadataItem label={t('imageViewer.preview.bitRate')} value={audioInfo.bit_rate ? `${audioInfo.bit_rate} bps` : undefined} />
                      </div>
                    )}
                    {motionModel?.name && (
                      <MetadataItem label={t('imageViewer.preview.motionModel')} value={motionModel.name} />
                    )}
                    {motionModel?.hash && (
                      <MetadataItem label={t('imageViewer.preview.motionHash')} value={motionModel.hash} />
                    )}
                    {(nMeta as any)?._metahub_pro?.project_name && (
                      <MetadataItem label={t('imageViewer.preview.project')} value={(nMeta as any)._metahub_pro.project_name} />
                    )}
                  </div>
                )}
              </div>

              {/* Performance Section - Collapsible */}
              {nMeta && nMeta._analytics && (
                <div>
                  <motion.button
                    onClick={() => setShowPerformance(!showPerformance)}
                    whileTap={{ scale: 0.99 }}
                    className="text-gray-600 dark:text-gray-300 text-sm w-full text-left py-2 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between hover:text-gray-900 dark:hover:text-white transition-colors"
                  >
                    <span className="font-semibold flex items-center gap-2">
                      <Zap size={16} className="text-yellow-600 dark:text-yellow-400" />
                      {t('imageViewer.preview.performance')}
                    </span>
                    {showPerformance ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </motion.button>

                  {showPerformance && (
                    <div className="space-y-3 mt-3">
                      {/* Tier 1: CRITICAL */}
                      <div className="grid grid-cols-2 gap-2">
                        {nMeta._analytics.generation_time_ms != null && nMeta._analytics.generation_time_ms > 0 && (
                          <MetadataItem
                            label={t('imageViewer.preview.generationTime')}
                            value={formatGenerationTime(nMeta._analytics.generation_time_ms)}
                          />
                        )}
                        {nMeta._analytics.vram_peak_mb != null && (
                          <MetadataItem
                            label={t('imageViewer.preview.vramPeak')}
                            value={formatVRAM(nMeta._analytics.vram_peak_mb, nMeta._analytics.gpu_device)}
                          />
                        )}
                      </div>

                      {nMeta._analytics.gpu_device && (
                        <MetadataItem label={t('imageViewer.preview.gpuDevice')} value={nMeta._analytics.gpu_device} />
                      )}

                      {/* Tier 2: VERY USEFUL */}
                      <div className="grid grid-cols-2 gap-2">
                        {nMeta._analytics.steps_per_second != null && (
                          <MetadataItem
                            label={t('librarySearch.speed')}
                            value={t('imageViewer.preview.stepsPerSecond', { speed: nMeta._analytics.steps_per_second.toFixed(2) })}
                          />
                        )}
                        {nMeta._analytics.comfyui_version && (
                          <MetadataItem label="ComfyUI" value={nMeta._analytics.comfyui_version} />
                        )}
                      </div>

                      {/* Tier 3: NICE-TO-HAVE (small text) */}
                      {(nMeta._analytics.torch_version || nMeta._analytics.python_version) && (
                        <div className="text-xs text-gray-500 dark:text-gray-400 border-t border-gray-200 dark:border-gray-700/50 pt-2 space-y-1">
                          {nMeta._analytics.torch_version && <div>PyTorch: {nMeta._analytics.torch_version}</div>}
                          {nMeta._analytics.python_version && <div>Python: {nMeta._analytics.python_version}</div>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

            </div>
          ) : liveImage.enrichmentState === 'catalog' ? (
            <div role="status" className="rounded-lg border border-blue-500/20 bg-blue-500/10 px-4 py-3 text-sm text-blue-300">
              {t('imageViewer.preview.indexing')}
            </div>
          ) : (
            <div className="bg-yellow-900/50 border border-yellow-700 text-yellow-300 px-4 py-3 rounded-lg text-sm">
                {t('imageViewer.preview.noNormalized')}
            </div>
          )}

          <ProvenanceSection
            image={liveImage}
            metadata={nMeta}
            rawMetadata={rawMetadataImage.metadata}
            loadFullRawMetadata={ensureFullRawMetadata}
            displayMode="details-compact"
          />

          <div className="grid grid-cols-2 gap-2 pt-2">
            <motion.button
              onClick={async () => {
                const success = await copyToClipboard(nMeta?.prompt || '', t('libraryGallery.prompt'), true);
                if (success) {
                  setCopiedPrompt(true);
                  setTimeout(() => setCopiedPrompt(false), 2000);
                }
              }}
              whileTap={{ scale: 0.97 }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-gray-100"
            >
              {copiedPrompt ? <CheckCircle className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedPrompt ? t('comparison.copied') : t('libraryGallery.copyPrompt')}
            </motion.button>
            <motion.button
              onClick={async () => {
                const metadataImage = await ensureFullRawMetadata();
                const success = await copyToClipboard(JSON.stringify(metadataImage.metadata, null, 2), t('imageViewer.actions.rawMetadata'), true);
                if (success) {
                  setCopiedRawMetadata(true);
                  setTimeout(() => setCopiedRawMetadata(false), 2000);
                }
              }}
              whileTap={{ scale: 0.97 }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-gray-100"
            >
              {copiedRawMetadata ? <CheckCircle className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedRawMetadata ? t('comparison.copied') : t('libraryGallery.copyRawMetadata')}
            </motion.button>
            <motion.button
              onClick={async () => {
                if (!directoryPath) {
                  alert(t('imageViewer.actions.missingLocation'));
                  return;
                }
                await showInExplorer(`${directoryPath}/${image.name}`);
              }}
              whileTap={{ scale: 0.97 }}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-gray-100"
            >
              <Folder className="w-3.5 h-3.5" />
              {t('libraryGallery.showInFolder')}
            </motion.button>
            <motion.button
              onClick={() => {
                if (!canUseComparison) {
                  showProModal('comparison');
                  return;
                }
                const added = addImage(image);
                if (added && comparisonWillAutoOpen(comparisonCount)) {
                  onClose(); // Close ImageModal, ComparisonModal will auto-open
                }
              }}
              whileTap={{ scale: 0.97 }}
              disabled={canUseComparison && comparisonCount >= 4}
              className="order-5 col-span-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              title={!canUseComparison ? t('imageViewer.actions.comparisonPro') : comparisonCount >= 4 ? t('imageViewer.actions.queueFull') : t('imageViewer.actions.addComparison')}
            >
              <GitCompare className="w-3 h-3" />
              {t('imageViewer.actions.addCompare')} {canUseComparison && comparisonCount > 0 && `(${comparisonCount}/4)`}
              {!canUseComparison && initialized && <ProBadge size="sm" />}
            </motion.button>
            <motion.button
              onClick={() => onFindSimilar?.(image)}
              whileTap={{ scale: 0.97 }}
              disabled={!canFindSimilar}
              className="order-4 flex w-full items-center justify-center gap-1.5 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              title={canFindSimilar ? t('libraryGallery.findImagesWithMatchingPromptAndMetadata') : t('libraryGallery.requiresPromptMetadata')}
            >
              <Search className="w-3 h-3" />
               {t('libraryGallery.findByMetadata')}
            </motion.button>
          </div>

          {/* A1111 Integration - Separate Buttons with Visual Hierarchy */}
          {nMeta && showA1111Actions && (
            <div className="mt-3 space-y-2">
              {/* Hero Button: Generate Variation */}
              <button
                onClick={() => {
                  if (!canUseA1111) {
                    showProModal('a1111');
                    return;
                  }
                  setIsGenerateModalOpen(true);
                }}
                disabled={canUseA1111 && !effectiveMetadata?.prompt}
                className="ui-btn-primary h-9 w-full"
              >
                {isGenerating && canUseA1111 ? (
                  <>
                    <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>{t('imageViewer.preview.generating')}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{a1111GenerateLabel}</span>
                    {!canUseA1111 && initialized && <ProBadge size="sm" />}
                  </>
                )}
              </button>

              {/* Utility Button: Copy to A1111 */}
              <button
                onClick={() => {
                  if (!canUseA1111) {
                    showProModal('a1111');
                    return;
                  }
                  copyToA1111(generationImage, effectiveMetadata);
                }}
                disabled={canUseA1111 && (isCopying || !effectiveMetadata?.prompt)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isCopying && canUseA1111 ? (
                  <>
                    <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>{t('metadataEditor.copying')}</span>
                  </>
                ) : (
                  <>
                    <Clipboard className="w-3 h-3" />
                    <span>{t('imageViewer.preview.copyParameters')}</span>
                    {!canUseA1111 && initialized && <ProBadge size="sm" />}
                  </>
                )}
              </button>

              {/* Status messages */}
              <div className="mt-2 min-h-[34px]">
                {(copyStatus || generateStatus) && (
                  <div className={`p-2 rounded text-xs ${
                    (copyStatus?.success || generateStatus?.success)
                      ? 'bg-green-900/50 border border-green-700 text-green-300'
                      : 'bg-red-900/50 border border-red-700 text-red-300'
                  }`}>
                    {copyStatus?.message || generateStatus?.message}
                  </div>
                )}
              </div>

              {/* Generate Variation Modal */}
              {showA1111Actions && isGenerateModalOpen && effectiveMetadata && (
                <A1111GenerateModal
                  isOpen={isGenerateModalOpen}
                  onClose={() => setIsGenerateModalOpen(false)}
                  image={generationImage}
                  onGenerate={async (params: A1111GenerationParams) => {
                    const customMetadata: Partial<BaseMetadata> = {
                      prompt: params.prompt,
                      negativePrompt: params.negativePrompt,
                      cfg_scale: params.cfgScale,
                      steps: params.steps,
                      seed: params.randomSeed ? -1 : params.seed,
                      width: params.width,
                      height: params.height,
                      model: params.model || effectiveMetadata?.model,
                      ...(params.sampler ? { sampler: params.sampler } : {}),
                    };
                    await runGenerateRequest(
                      'a1111',
                      () => ({
                        provider: 'a1111',
                        imageId: generationImage.id,
                        customMetadata,
                        numberOfImages: params.numberOfImages,
                      }),
                      () => generateWithA1111(generationImage, customMetadata, params.numberOfImages),
                    );
                    setIsGenerateModalOpen(false);
                  }}
                  isGenerating={isGenerating}
                />
              )}
            </div>
          )}

          {/* ComfyUI Integration */}
          {effectiveMetadata && showComfyUIActions && (
            <div className="mt-3 border-t border-gray-700 pt-3">
              <h4 className="mb-2 text-xs uppercase tracking-wider text-gray-400">ComfyUI</h4>

              {/* One-click ComfyUI handoff */}
              <button
                onClick={() => {
                  if (!canUseComfyUI) {
                    showProModal('comfyui');
                    return;
                  }
                  onOpenComfyUIWorkflow?.(generationImage);
                }}
                className="ui-btn-primary mb-2 h-9 w-full"
              >
                <Workflow className="w-4 h-4" />
                <span>{translateViewer('imageViewer.details.openComfy')}</span>
                {!canUseComfyUI && initialized && <ProBadge size="sm" />}
              </button>

              {/* Copy Workflow Button */}
              <button
                onClick={() => {
                  if (!canUseComfyUI) {
                    showProModal('comfyui');
                    return;
                  }
                  copyToComfyUI(liveImage, directoryPath);
                }}
                disabled={canUseComfyUI && isCopyingComfyUI}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 py-2 text-xs font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isCopyingComfyUI && canUseComfyUI ? (
                  <>
                    <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    <span>{t('metadataEditor.copying')}</span>
                  </>
                ) : (
                  <>
                    <Clipboard className="w-3 h-3" />
                    <span>{t('imageViewer.preview.copyWorkflow')}</span>
                    {!canUseComfyUI && initialized && <ProBadge size="sm" />}
                  </>
                )}
              </button>

              {/* Status messages */}
              <div className="mt-2 min-h-[34px]">
                {(copyStatusComfyUI || generateStatusComfyUI) && (
                  <div className={`p-2 rounded text-xs ${
                    (copyStatusComfyUI?.success || generateStatusComfyUI?.success)
                      ? 'bg-green-900/50 border border-green-700 text-green-300'
                      : 'bg-red-900/50 border border-red-700 text-red-300'
                  }`}>
                    {copyStatusComfyUI?.message || generateStatusComfyUI?.message}
                  </div>
                )}
              </div>

            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-400" />
                {translateViewer('imageViewer.details.generationData')}
                {hasShadowEdits && (
                  <span className="text-[10px] bg-blue-900/50 text-blue-300 px-1.5 py-0.5 rounded border border-blue-800">
                    {t('imageViewer.preview.edited')}
                  </span>
                )}
              </h3>
              <div className="flex gap-2">
                {hasShadowEdits && (
                  <>
                    <motion.button
                      onClick={() => setShowOriginal(!showOriginal)}
                      whileTap={{ scale: 0.95 }}
                      className={`p-1.5 rounded-md transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none ${showOriginal ? 'bg-blue-900/50 text-blue-300' : 'bg-gray-800 text-gray-400 hover:text-white'}`}
                      title={showOriginal ? t('imageViewer.preview.showEdited') : t('imageViewer.preview.showOriginal')}
                      aria-label={showOriginal ? t('imageViewer.preview.showEdited') : t('imageViewer.preview.showOriginal')}
                    >
                      {showOriginal ? <EyeOff size={14} /> : <Eye size={14} />}
                    </motion.button>
                     <motion.button
                      onClick={() => {
                        if (confirm(t('imageViewer.navigation.revertMetadataConfirm'))) {
                          deleteShadowMetadata();
                        }
                      }}
                      whileTap={{ scale: 0.95 }}
                      className="p-1.5 bg-gray-800 hover:bg-red-900/50 rounded-md transition-colors text-gray-400 hover:text-red-400 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
                      title={t('imageViewer.actions.revertEdits')}
                      aria-label={t('imageViewer.actions.revertEdits')}
                    >
                      <Trash2 size={14} />
                    </motion.button>
                  </>
                )}
                <motion.button
                  onClick={() => setIsMetadataEditorOpen(true)}
                  whileTap={{ scale: 0.95 }}
                  className="p-1.5 bg-gray-800 hover:bg-gray-700 rounded-md transition-colors text-gray-400 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
                  title={t('imageViewer.editShadowMetadata')}
                  aria-label={t('imageViewer.editShadowMetadata')}
                >
                  <Pencil size={14} />
                </motion.button>
                <motion.button
                  onClick={openBatchExport}
                  whileTap={{ scale: 0.95 }}
                  className="p-1.5 bg-gray-800 hover:bg-gray-700 rounded-md transition-colors text-gray-400 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:outline-none"
                  title={exportSelectionIds.size > 1 && !canUseBatchExport && initialized ? t('libraryGallery.proFeature') : t('imageViewer.openExport')}
                  aria-label={exportSelectionIds.size > 1 && !canUseBatchExport && initialized ? t('libraryGallery.proFeature') : t('imageViewer.openExport')}
                >
                  <Download size={14} />
                </motion.button>
                <button
                  onClick={() => {
                    const nextShowRawMetadata = !showRawMetadata;
                    setShowRawMetadata(nextShowRawMetadata);
                    if (nextShowRawMetadata) {
                      void ensureFullRawMetadata();
                    }
                  }}
                  className="text-xs text-gray-400 hover:text-white underline"
                >
                  {showRawMetadata ? t('imageViewer.preview.showParsed') : t('imageViewer.preview.showJson')}
                </button>
              </div>
            </div>
            {showRawMetadata && (
              <pre className="bg-black/50 p-2 rounded-lg text-xs text-gray-300 whitespace-pre-wrap break-all max-h-64 overflow-y-auto mt-2">
                {isHydratingRawMetadata
                  ? t('imageViewer.preview.loadingRaw')
                  : JSON.stringify(rawMetadataImage.metadata, null, 2)}
              </pre>
            )}
          </div>
            </div>
          ) : sidebarTab === 'workflow' && nMeta && showComfyUIContext ? (
            <div className="space-y-4">
              <ComfyUIWorkflowWorkspace
                image={image}
                directoryPath={directoryPath}
                onGenerate={async (params: ComfyUIGenerationParams) => {
                    const customMetadata: Partial<BaseMetadata> = {
                      prompt: params.prompt,
                      negativePrompt: params.negativePrompt,
                      cfg_scale: params.cfgScale,
                      steps: params.steps,
                      seed: params.randomSeed ? -1 : params.seed,
                      width: params.width,
                      height: params.height,
                      batch_size: params.numberOfImages,
                      model: params.model?.name || effectiveMetadata?.model,
                      ...(params.sampler ? { sampler: params.sampler } : {}),
                      ...(params.scheduler ? { scheduler: params.scheduler } : {}),
                    };

                    const generateParams = {
                      customMetadata,
                      overrides: {
                        model: params.model || undefined,
                        loras: params.loras,
                      },
                      workflowMode: params.workflowMode,
                      sourceImagePolicy: params.sourceImagePolicy,
                      advancedPromptJson: params.advancedPromptJson,
                      advancedWorkflowJson: params.advancedWorkflowJson,
                    };

                    await runGenerateRequest(
                      'comfyui',
                      async () => ({
                        provider: 'comfyui',
                        imageId: generationImage.id,
                        ...generateParams,
                        maskFile: await toImageViewerMaskFileDTO(params.maskFile),
                      }),
                      () => generateWithComfyUI(generationImage, {
                        ...generateParams,
                        maskFile: params.maskFile,
                      }),
                    );
                  }}
                  isGenerating={isGeneratingComfyUI}
                  status={generateStatusComfyUI}
                  defaultTab="workflow"
                  viewportHeight={showSidebarOnBottom ? 600 : 680}
                  showCancelButton={false}
                />
            </div>
          ) : null}
          </div>
        </div>
        </>
        )}
        </div>

        {!isFullViewportModal && !isNativeWindow && (
          <>
            <div
              className="absolute inset-x-5 top-0 h-1.5 cursor-ns-resize bg-transparent"
              onPointerDown={beginWindowResize('top')}
              data-resize-handle="true"
              title={t('imageViewer.navigation.resizeHeight')}
            />
            <div
              className="absolute inset-y-5 right-0 w-1.5 cursor-ew-resize bg-transparent"
              onPointerDown={beginWindowResize('right')}
              data-resize-handle="true"
              title={t('imageViewer.navigation.resizeWidth')}
            />
            <div
              className="absolute inset-x-5 bottom-0 h-1.5 cursor-ns-resize bg-transparent"
              onPointerDown={beginWindowResize('bottom')}
              data-resize-handle="true"
              title={t('imageViewer.navigation.resizeHeight')}
            />
            <div
              className="absolute inset-y-5 left-0 w-1.5 cursor-ew-resize bg-transparent"
              onPointerDown={beginWindowResize('left')}
              data-resize-handle="true"
              title={t('imageViewer.navigation.resizeWidth')}
            >
            </div>
            <div
              className="absolute left-0 top-0 h-5 w-5 cursor-nwse-resize"
              onPointerDown={beginWindowResize('top-left')}
              data-resize-handle="true"
              title={t('imageViewer.navigation.resizeWindow')}
            />
            <div
              className="absolute right-0 top-0 h-5 w-5 cursor-nesw-resize"
              onPointerDown={beginWindowResize('top-right')}
              data-resize-handle="true"
              title={t('imageViewer.navigation.resizeWindow')}
            />
            <div
              className="absolute bottom-0 left-0 h-5 w-5 cursor-nesw-resize"
              onPointerDown={beginWindowResize('bottom-left')}
              data-resize-handle="true"
              title={t('imageViewer.navigation.resizeWindow')}
            />
            <div
              className="absolute bottom-0 right-0 h-5 w-5 cursor-nwse-resize"
              onPointerDown={beginWindowResize('bottom-right')}
              data-resize-handle="true"
              title={t('imageViewer.navigation.resizeWindow')}
            />
          </>
        )}
      </div>

      {/* Metadata Editor Modal */}
      <div className="pointer-events-auto">
        <MetadataEditorModal
          isOpen={isMetadataEditorOpen}
          onClose={() => setIsMetadataEditorOpen(false)}
          initialMetadata={editorInitialMetadata}
          onSave={async (metadata) => { await saveShadowMetadata(metadata); }}
          onExportEditedCopy={openBatchExport}
          onApplyToSelected={exportSelectionIds.size > 1 ? async (metadata) => {
            const imagesById = new Map(allImages.map((candidate) => [candidate.id, candidate]));
            await saveShadows(Array.from(exportSelectionIds).map((imageId) => ({
              ...metadata,
              imageId,
              updatedAt: Date.now(),
            })), imagesById);
          } : null}
          selectedImageCount={exportSelectionIds.size}
          onCopyEditableMetadata={(metadata) => {
            copyEditableMetadata(metadata, liveImage.id);
          }}
          onPasteEditableMetadata={() => {
            const clipboardMetadata = readEditableMetadataClipboard()?.metadata;
            if (!clipboardMetadata) {
              return null;
            }

            return {
              ...(editorInitialMetadata ?? {
                imageId: liveImage.id,
                updatedAt: Date.now(),
              }),
              ...clipboardMetadata,
              imageId: liveImage.id,
              updatedAt: Date.now(),
            };
          }}
          imageId={liveImage.id}
        />
      </div>

      <div className="pointer-events-auto">
        <BatchExportModal
          isOpen={isBatchExportModalOpen}
          onClose={() => setIsBatchExportModalOpen(false)}
          selectedImageIds={exportSelectionIds}
          filteredImages={exportScopeImages}
          allImages={allImages}
          directories={directories}
          requestedImageIds={Array.from(exportSelectionIds)}
          preferredSource="selected"
        />
      </div>

      <div className="pointer-events-auto">
        <CollectionFormModal
          isOpen={isCollectionModalOpen}
          title={t('libraryGallery.createCollection')}
          submitLabel={t('libraryGallery.createCollection')}
          initialValues={{
            name: '',
            description: '',
            sourceTag: '',
            autoUpdate: false,
            includeTargetImages: true,
          }}
          onClose={() => setIsCollectionModalOpen(false)}
          onSubmit={handleCreateCollectionFromContext}
          showIncludeTargetImages
        />
      </div>

      {/* Context Menu */}
      {contextMenu.visible && (
        <div
          className="pointer-events-auto fixed z-[10000] bg-gray-800 border border-gray-600 rounded-lg shadow-xl py-1 min-w-[160px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.kind === 'selection' ? (
            <>
              {selectedBlockTextRef.current && <button
                onClick={() => { blockExtraction.open(selectedBlockTextRef.current || '', buildSavedPromptSource(liveImage, directoryPath)); hideContextMenu(); }}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 flex items-center gap-2"
              ><Bookmark className="w-4 h-4" />{t('imageViewer.preview.saveBlock')}</button>}
              <button
                onClick={copySelection}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2"
              >
                <Copy className="w-4 h-4" />
                {t('settings.native.copy')}
              </button>
              <button
                onClick={searchSelection}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2"
              >
                <Search className="w-4 h-4" />
                {t('imageViewer.preview.searchSelection')}
              </button>
            </>
          ) : (
            <>
              {onFindRelated && (
                <RelatedImagesMenu
                  image={liveImage}
                  horizontalClass={contextMenu.x + 440 > window.innerWidth ? 'right-full' : 'left-full'}
                  onFindRelated={onFindRelated}
                  onClose={hideContextMenu}
                />
              )}
              <button
                onClick={copyImage}
                className={`w-full text-left px-4 py-2 text-sm text-gray-200 transition-colors flex items-center gap-2 ${isPlayableMedia ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-700 hover:text-white'}`}
                disabled={isPlayableMedia}
              >
                <Copy className="w-4 h-4" />
                {t('libraryGallery.copyToClipboard')}
              </button>

              <div
                className="relative"
                onMouseEnter={() => setIsCollectionSubmenuOpen(true)}
                onMouseLeave={() => {
                  setIsCollectionSubmenuOpen(false);
                  setIsAddToCollectionSubmenuOpen(false);
                }}
              >
                <button
                  onClick={() => setIsCollectionSubmenuOpen((open) => !open)}
                  className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2"
                >
                  <Folder className="w-4 h-4" />
                  <span className="flex-1">{t('libraryGallery.collection')}</span>
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </button>

                {isCollectionSubmenuOpen && (
                  <div className="absolute left-full top-0 min-w-[220px] rounded-lg border border-gray-600 bg-gray-800 py-1 shadow-xl">
                    <div
                      className="relative"
                      onMouseEnter={() => setIsAddToCollectionSubmenuOpen(true)}
                      onMouseLeave={() => setIsAddToCollectionSubmenuOpen(false)}
                    >
                      <button
                        onClick={() => setIsAddToCollectionSubmenuOpen((open) => !open)}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-gray-200 transition-colors hover:bg-gray-700 hover:text-white"
                      >
                        <span className="flex-1">{t('libraryGallery.addToCollection')}</span>
                        <ChevronRight className="h-4 w-4 text-gray-400" />
                      </button>

                      {isAddToCollectionSubmenuOpen && (
                        <div className="absolute left-full top-0 min-w-[220px] rounded-lg border border-gray-600 bg-gray-800 py-1 shadow-xl">
                          {collections.length === 0 ? (
                            <div className="px-4 py-2 text-sm text-gray-500">{t('libraryGallery.noCollectionsYet')}</div>
                          ) : (
                            collections.map((collection) => (
                              <button
                                key={collection.id}
                                onClick={() => void handleAddToExistingCollection(collection)}
                                className="flex w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm text-gray-200 transition-colors hover:bg-gray-700 hover:text-white"
                              >
                                <span className="truncate">{collection.name}</span>
                                {collection.sourceTag && (
                                  <span className="text-[10px] uppercase tracking-wide text-gray-500">
                                    {collection.autoUpdate !== false ? t('libraryGallery.auto') : t('libraryGallery.linked')}
                                  </span>
                                )}
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => {
                        setIsCollectionModalOpen(true);
                        hideContextMenu();
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-gray-200 transition-colors hover:bg-gray-700 hover:text-white"
                    >
                      {t('libraryGallery.createNewCollection')}
                    </button>
                  </div>
                )}
              </div>

              <div className="border-t border-gray-600 my-1"></div>

              <button
                onClick={copyPrompt}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2"
                disabled={!nMeta?.prompt}
              >
                <Copy className="w-4 h-4" />
                {t('libraryGallery.copyPrompt')}
              </button>
              <button
                onClick={copyNegativePrompt}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2"
                disabled={!nMeta?.negativePrompt}
              >
                <Copy className="w-4 h-4" />
                {t('imageViewer.actions.copyNegative')}
              </button>
              <button
                onClick={copySeed}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2"
                disabled={!nMeta?.seed}
              >
                <Copy className="w-4 h-4" />
                {t('imageViewer.actions.copySeed')}
              </button>
              <button
                onClick={copyModel}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2"
                disabled={!nMeta?.model}
              >
                <Copy className="w-4 h-4" />
                {t('imageViewer.actions.copyModel')}
              </button>

              <button
                onClick={() => onFindSimilar?.(image)}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={!canFindSimilar}
              >
                <Search className="w-4 h-4" />
                 {t('libraryGallery.findByMetadata')}
              </button>

              <div className="border-t border-gray-600 my-1"></div>

              <button
                onClick={handleReparseMetadata}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={isReparsing}
              >
                <RefreshCw className={`w-4 h-4 ${isReparsing ? 'animate-spin' : ''}`} />
                {t('libraryGallery.reparseMetadataMenu')}
              </button>

              <div className="border-t border-gray-600 my-1"></div>

              <button
                onClick={showInFolder}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2"
              >
                <Folder className="w-4 h-4" />
                {t('libraryGallery.showInFolder')}
              </button>

              <button
                onClick={exportImage}
                className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-700 hover:text-white transition-colors flex items-center gap-2"
                title={exportSelectionIds.size > 1 && !canUseBatchExport && initialized ? t('libraryGallery.proFeature') : undefined}
              >
                <Download className="w-4 h-4" />
                {t('imageViewer.export')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
    {blockExtraction.dialog}
    </React.Profiler>
  );
};

export default React.memo(ImageModal, (prevProps, nextProps) => {
  const tagsEqual = (tags1?: string[], tags2?: string[]) => {
    if (!tags1 && !tags2) return true;
    if (!tags1 || !tags2) return false;
    if (tags1.length !== tags2.length) return false;
    return tags1.every((tag, index) => tag === tags2[index]);
  };

  const propsEqual =
    prevProps.textureMaps === nextProps.textureMaps &&
    prevProps.onOpenTextureMap === nextProps.onOpenTextureMap &&
    prevProps.onOpenLineageImage === nextProps.onOpenLineageImage &&
    prevProps.image.id === nextProps.image.id &&
    prevProps.image.name === nextProps.image.name &&
    prevProps.image.isFavorite === nextProps.image.isFavorite &&
    prevProps.image.rating === nextProps.image.rating &&
    tagsEqual(prevProps.image.tags, nextProps.image.tags) &&
    prevProps.currentIndex === nextProps.currentIndex &&
    prevProps.totalImages === nextProps.totalImages &&
    prevProps.directoryPath === nextProps.directoryPath &&
    prevProps.isIndexing === nextProps.isIndexing &&
    prevProps.zIndex === nextProps.zIndex &&
    prevProps.isActive === nextProps.isActive &&
    prevProps.modalId === nextProps.modalId &&
    prevProps.initialWindowOffset === nextProps.initialWindowOffset &&
    prevProps.initialWindowState?.x === nextProps.initialWindowState?.x &&
    prevProps.initialWindowState?.y === nextProps.initialWindowState?.y &&
    prevProps.initialWindowState?.width === nextProps.initialWindowState?.width &&
    prevProps.initialWindowState?.height === nextProps.initialWindowState?.height &&
    prevProps.isMinimized === nextProps.isMinimized &&
    prevProps.hostMode === nextProps.hostMode &&
    prevProps.isAlwaysOnTop === nextProps.isAlwaysOnTop &&
    prevProps.onToggleAlwaysOnTop === nextProps.onToggleAlwaysOnTop &&
    prevProps.startSlideshow === nextProps.startSlideshow &&
    prevProps.closeOnSlideshowExit === nextProps.closeOnSlideshowExit &&
    prevProps.diagnosticsFlowId === nextProps.diagnosticsFlowId &&
    prevProps.onOpenComfyUIWorkflow === nextProps.onOpenComfyUIWorkflow &&
    prevProps.onOpenImageEditor === nextProps.onOpenImageEditor;

  return propsEqual;
});
