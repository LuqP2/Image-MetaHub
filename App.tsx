import { useTranslation } from './i18n/useTranslation';
import { findRelatedImages, type RelatedImagesMode } from './utils/relatedImages';
import { useBoardUIStore } from './store/useBoardUIStore';
import { useLibraryCanvas } from './hooks/useLibraryCanvas';
import React, { startTransition, useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo, useDeferredValue, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { isSqliteLibraryMigrating, subscribeToSqliteLibraryMigration } from './services/sqliteLibraryUserData';
import { useImageStore } from './store/useImageStore';
import { getExcludedFolderAncestor, normalizeLibraryFolderPath } from './utils/libraryFolderExclusion';
import { useSettingsStore } from './store/useSettingsStore';
import { resolveTheme } from './src/theme/themeRegistry';
import { useSemanticStore } from './store/useSemanticStore';
import { useLicenseStore } from './store/useLicenseStore';
import { initializeSavedPromptSynchronization, useSavedPromptStore } from './store/useSavedPromptStore';
import { LibraryActivity } from './components/LibraryActivity';
import { useImageLoader } from './hooks/useImageLoader';
import { useMetadataMigrations } from './hooks/useMetadataMigrations';
import { LIBRARY_CACHE_REBUILD_KEY } from './utils/cacheReset';
import { useImageSelection } from './hooks/useImageSelection';
import { useImageViewerFocus } from './hooks/useImageViewerFocus';
import { useReusableImageViewer } from './hooks/useReusableImageViewer';
import { viewerLibrarySelection } from './utils/viewerLibrarySelection';
import { useClusterCacheRestore } from './hooks/useClusterCacheRestore';
import { useHotkeys } from './hooks/useHotkeys';
import { useBoardPersistenceLifecycle } from './hooks/useBoardPersistenceLifecycle';
import { useFeatureAccess } from './hooks/useFeatureAccess';
import { useTrialExpiryWatcher } from './hooks/useTrialExpiryWatcher';
import { Directory, type LibraryView } from './types';
import BoardReferenceSyncNotice from './components/boards/BoardReferenceSyncNotice';
import { flushReferenceRemaps, useBoardReferenceSync } from './services/boards/referenceSync';

const CanvasWorkspace = React.lazy(() => import('./components/CanvasWorkspace'));
const AddToBoardDialog = React.lazy(() => import('./components/boards/AddToBoardDialog'));
import { EyeOff, Image as ImageIcon, X, Search } from 'lucide-react';

import FolderSelector from './components/FolderSelector';
import ImageGrid from './components/ImageGrid';
import ImageModal from './components/ImageModal';
import { getModelTextureMapIndex } from './utils/modelTextureMaps';
import Sidebar from './components/Sidebar';
import BrowserCompatibilityWarning from './components/BrowserCompatibilityWarning';
import Header from './components/Header';
import Toast from './components/Toast';
import SettingsModal from './components/SettingsModal';
import { OPEN_VISUAL_SEARCH_SETTINGS_EVENT } from './components/SemanticSearchBar';
import VisualSearchOnboarding from './components/VisualSearchOnboarding';
import { SurveyInvite, SurveyQuiz } from './components/Survey';
import { useSurvey } from './hooks/useSurvey';
import { captureSurveyInstall } from './utils/surveyEligibility';
import ChangelogModal from './components/ChangelogModal';
import TrialExtensionModal from './components/TrialExtensionModal';
import UpdateNotificationModal, { type UpdateNotificationStatus } from './components/UpdateNotificationModal';
import ComparisonModal from './components/ComparisonModal';
import { selectInlineComparisonOpen } from './services/comparisonContracts';
import Footer from './components/Footer';
import cacheManager from './services/cacheManager';
import DirectoryList from './components/DirectoryList';
import ImagePreviewSidebar from './components/ImagePreviewSidebar';
import GenerationQueueSidebar from './components/GenerationQueueSidebar';
import GeneratedOutputModal from './components/GeneratedOutputModal';
import CommandPalette from './components/CommandPalette';
import HotkeyHelp from './components/HotkeyHelp';
import Analytics from './components/Analytics';
import ProOnlyModal from './components/ProOnlyModal';
import TrialExpiredBanner from './components/TrialExpiredBanner';
import ExploreWorkspace from './components/ExploreWorkspace';
import { buildWorkflowNodeCatalog, filterImagesByWorkflowNodes } from './services/comfyUIWorkflowNodes';
import FindSimilarModal from './components/FindSimilarModal';
import ModelPromptPickerModal from './components/ModelPromptPickerModal';
import CollectionsWorkspace from './components/CollectionsWorkspace';
import ComfyUIWorkspace from './components/ComfyUIWorkspace';
import ImageEditorWorkspace from './components/ImageEditorWorkspace';
import ModelsWorkspace from './components/ModelsWorkspace';
import { ModelRemovalDialog } from './components/ModelStoragePanel';
import { ModelLibraryPicker } from './components/ModelManagerPanels';
import { startModelManager, setModelLibraryOpener, setModelImageOpener, useModelManager, dismissModelNotification, showModelUpdates } from './services/modelLibrary/manager';
import PromptLibrary from './components/PromptLibrary';
import GridToolbar from './components/GridToolbar';
import AnalyticsSummaryStrip from './components/AnalyticsSummaryStrip';
import BatchExportModal from './components/BatchExportModal';
import CollectionFormModal, { CollectionFormValues } from './components/CollectionFormModal';
import { useA1111ProgressContext } from './contexts/A1111ProgressContext';
import { useGenerationQueueSync } from './hooks/useGenerationQueueSync';
import { useGenerationQueueRunner } from './hooks/useGenerationQueueRunner';
import { useComfyUIQueueMonitor } from './hooks/useComfyUIQueueMonitor';
import { useComfyUIEmbeddedProgress } from './hooks/useComfyUIEmbeddedProgress';
import {
  beginPerformanceFlow,
  createProfilerOnRender,
  finishPerformanceFlowAfterNextPaint,
  markPerformanceFlow,
} from './utils/performanceDiagnostics';
import { GeneratedQueueOutput, useGenerationQueueStore } from './store/useGenerationQueueStore';
// Ensure the correct path to ImageTable
import ImageTable from './components/ImageTable'; // Verify this file exists or adjust the path
import { A1111GenerateModal, type GenerationParams as A1111GenerationParams } from './components/A1111GenerateModal';
import { ComfyUIGenerateModal, type GenerationParams as ComfyUIGenerationParams } from './components/ComfyUIGenerateModal';
import { useGenerateWithA1111 } from './hooks/useGenerateWithA1111';
import { useGenerateWithComfyUI } from './hooks/useGenerateWithComfyUI';
import { type IndexedImage, type BaseMetadata, type SimilarSearchCriteria, type UpdateDownloadProgress, type UpdateNotificationPayload, type ExploreDimension } from './types';
import { type SettingsFocusSection, type SettingsTab, type SettingsTabInput, resolveSettingsTab } from './components/settings/types';
import { buildSlideshowPlaylist } from './utils/slideshowPlaylist';
import { getModelPromptOverlapGroups, type ModelPromptOverlapGroup } from './services/similarImageSearch';
import { resolveWatchedRemovalIdsForDirectory, type WatchedFilesRemovedPayload } from './utils/watcherRemovalUtils';
import { groupImages, isEntityGroupBy, type ImageGroup, type ImageGroupingSortOrder } from './utils/imageGrouping';
import { limitClustersForAccess } from './utils/smartLibraryClusterState';
import { resolveScopeImageIds } from './utils/imageScope';
import { findLatestCreatorAttributionToken } from './utils/creatorAttribution';
import { indexImageFileAtPath } from './services/fileIndexer';
import {
  areFilesystemPathsEqual,
  isFilesystemPathWithinDirectory,
  normalizeFilesystemPath,
} from './utils/filesystemPath';
import { waitForDirectoryActivityToSettle } from './utils/directoryActivity';
import { canEditRasterFile } from './utils/mediaTypes.js';
import { resolveNavigationAfterDeletion } from './utils/viewerNavigation';
import { FileOperations } from './services/fileOperations';
import { renameIndexedImage } from './services/imageRenameService';
import { useReparseMetadata } from './hooks/useReparseMetadata';
import {
  indexSavedEditedImageCopy,
  reindexOverwrittenEditedImage,
} from './services/editedImageIndexing';
import {
  fromImageViewerMaskFileDTO,
  resolveEffectiveImageViewerHost,
  toImageModalImageDTO,
  type DetachedImageViewerStatus,
  type ImageViewerCommand,
  type ImageViewerNavigationSource,
  type ImageViewerSnapshot,
} from './services/imageViewerContracts';

interface OpenImageModalState {
  sessionId: string;
  modalId: string;
  imageId: string;
  navigationImageIds: string[];
  navigationSource: ImageViewerNavigationSource;
  host: 'inline' | 'detached';
  nativeStatus?: DetachedImageViewerStatus;
  zIndex: number;
  initialWindowOffset: number;
  isMinimized: boolean;
  diagnosticsFlowId?: string | null;
  windowState?: ImageModalWindowState;
  startSlideshow?: boolean;
  closeOnSlideshowExit?: boolean;
}

interface ImageModalWindowState {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ComfyUIWorkflowLoadRequest {
  id: number;
  imageId: string;
  title: string;
  preferNewTab: boolean;
}

interface FindSimilarState {
  sourceImage: IndexedImage;
  currentViewImages: IndexedImage[];
  initialCriteria?: Partial<SimilarSearchCriteria>;
}

interface FindSimilarGridFilterState {
  sourceImageName: string;
  imageIds: string[];
}

type BatchExportSource = 'selected' | 'filtered';

interface BatchExportRequestState {
  imageIds?: string[];
  preferredSource?: BatchExportSource;
}

const SIDEBAR_WIDTH_STORAGE_KEY = 'image-metahub-sidebar-width';
const RIGHT_SIDEBAR_WIDTH_STORAGE_KEY = 'image-metahub-right-sidebar-width';
const OPEN_BATCH_EXPORT_EVENT = 'imagemetahub:open-batch-export';
const COMFYUI_WORKSPACE_APPLY_FILTERS_STORAGE_KEY = 'image-metahub-comfyui-workspace-apply-library-filters';
const FIND_SIMILAR_IMAGE_MODAL_MIN_Z_INDEX = 151;
const SIDEBAR_DEFAULT_WIDTH = 320;
const SIDEBAR_MIN_WIDTH = 280;
const SIDEBAR_MAX_WIDTH = 640;
const RIGHT_SIDEBAR_DEFAULT_WIDTH = 384;
const RIGHT_SIDEBAR_MIN_WIDTH = 320;
const RIGHT_SIDEBAR_MAX_WIDTH = 640;
const SIDEBAR_COLLAPSED_CONTENT_OFFSET = 48;
const MAIN_CONTENT_MIN_WIDTH = 560;
const WATCHED_REMOVAL_CACHE_DELTA_DELAY_MS = 750;

interface PendingWatchedRemovalCacheDelta {
  directory: Pick<Directory, 'id' | 'path' | 'name'>;
  removedIds: Set<string>;
  removedNames: Set<string>;
  timerId: number | null;
}

const getImageTimestamp = (image: IndexedImage): number => image.contentModifiedMs ?? image.lastModified ?? 0;

const sortImagesNewestFirst = (images: IndexedImage[]): IndexedImage[] =>
  [...images].sort((a, b) => getImageTimestamp(b) - getImageTimestamp(a) || a.name.localeCompare(b.name));

const sanitizePreferredWidth = (
  width: number,
  fallbackWidth: number,
  minWidth: number,
  maxWidth: number
) => {
  if (!Number.isFinite(width)) {
    return fallbackWidth;
  }

  return Math.min(Math.max(width, minWidth), maxWidth);
};

const clampSidebarWidth = (width: number, viewportWidth: number, reservedRightWidth = 0) => {
  const maxWidthFromViewport = viewportWidth - reservedRightWidth - MAIN_CONTENT_MIN_WIDTH;
  const upperBound = Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, maxWidthFromViewport));

  return Math.min(Math.max(width, SIDEBAR_MIN_WIDTH), upperBound);
};

const clampRightSidebarWidth = (width: number, viewportWidth: number, reservedLeftWidth = 0) => {
  const maxWidthFromViewport = viewportWidth - reservedLeftWidth - MAIN_CONTENT_MIN_WIDTH;
  const upperBound = Math.max(RIGHT_SIDEBAR_MIN_WIDTH, Math.min(RIGHT_SIDEBAR_MAX_WIDTH, maxWidthFromViewport));

  return Math.min(Math.max(width, RIGHT_SIDEBAR_MIN_WIDTH), upperBound);
};

const resolveSidebarWidths = ({
  hasDirectories,
  isSidebarCollapsed,
  hasRightSidebar,
  viewportWidth,
  preferredLeftWidth,
  preferredRightWidth,
}: {
  hasDirectories: boolean;
  isSidebarCollapsed: boolean;
  hasRightSidebar: boolean;
  viewportWidth: number;
  preferredLeftWidth: number;
  preferredRightWidth: number;
}) => {
  let leftWidth = preferredLeftWidth;
  let rightWidth = preferredRightWidth;

  for (let iteration = 0; iteration < 4; iteration += 1) {
    const nextLeftWidth =
      hasDirectories && !isSidebarCollapsed
        ? clampSidebarWidth(preferredLeftWidth, viewportWidth, hasRightSidebar ? rightWidth : 0)
        : preferredLeftWidth;
    const reservedLeftWidth = hasDirectories
      ? (isSidebarCollapsed ? SIDEBAR_COLLAPSED_CONTENT_OFFSET : nextLeftWidth)
      : 0;
    const nextRightWidth = hasRightSidebar
      ? clampRightSidebarWidth(preferredRightWidth, viewportWidth, reservedLeftWidth)
      : preferredRightWidth;

    if (nextLeftWidth === leftWidth && nextRightWidth === rightWidth) {
      break;
    }

    leftWidth = nextLeftWidth;
    rightWidth = nextRightWidth;
  }

  return { leftWidth, rightWidth };
};

export default function App() {
  const { t } = useTranslation();
  useBoardPersistenceLifecycle();
  const { progressState: a1111Progress } = useA1111ProgressContext();
  useGenerationQueueSync();
  useComfyUIQueueMonitor();
  useComfyUIEmbeddedProgress();

  useEffect(() => initializeSavedPromptSynchronization(), []);

  // --- Hooks ---
  const { handleSelectFolder, handleUpdateFolder, handleLoadFromStorage, handleRemoveDirectory, loadDirectory, processNewWatchedFiles, retryDirectoryActivity } = useImageLoader();
  const { handleImageSelection, handleDeleteSelectedImages } = useImageSelection();
  useClusterCacheRestore();
  const { generateWithA1111, isGenerating: isGeneratingA1111 } = useGenerateWithA1111();
  const { generateWithComfyUI, isGenerating: isGeneratingComfyUI } = useGenerateWithComfyUI();

  // --- Zustand Store State (Granular Selectors for Performance) ---
  // Data selectors
  const images = useImageStore((state) => state.images);
  const filteredImages = useImageStore((state) => state.filteredImages);
  useGenerationQueueRunner({ images, filteredImages });
  const selectionTotalImages = useImageStore((state) => state.selectionTotalImages);
  const selectionDirectoryCount = useImageStore((state) => state.selectionDirectoryCount);
  const directories = useImageStore((state) => state.directories);
  const selectedImages = useImageStore((state) => state.selectedImages);
  const selectedImage = useImageStore((state) => state.selectedImage);
  const previewImage = useImageStore((state) => state.previewImage);
  const semanticResultGeneration = useImageStore((state) => state.semanticResult?.generation ?? null);
  const clustersCount = useImageStore((state) => state.clusters.length);
  const clusters = useImageStore((state) => state.clusters);
  const clusterNavigationContext = useImageStore((state) => state.clusterNavigationContext);
  const activeImageScope = useImageStore((state) => state.activeImageScope);
  const validateActiveImageScope = useImageStore((state) => state.validateActiveImageScope);
  const exploreDimension = useImageStore((state) => state.exploreDimension);
  const setExploreDimension = useImageStore((state) => state.setExploreDimension);
  const selectedNodes = useImageStore((state) => state.selectedNodes);
  const setSelectedNodes = useImageStore((state) => state.setSelectedNodes);
  const collections = useImageStore((state) => state.collections);
  const activeCollectionId = useImageStore((state) => state.activeCollectionId);

  // Loading & progress selectors
  const isLoading = useImageStore((state) => state.isLoading);
  const progress = useImageStore((state) => state.progress);
  const indexingState = useImageStore((state) => state.indexingState);
  const enrichmentProgress = useImageStore((state) => state.enrichmentProgress);
  const directoryProgress = useImageStore((state) => state.directoryProgress);

  // Status selectors
  const error = useImageStore((state) => state.error);
  const success = useImageStore((state) => state.success);
  const transferProgress = useImageStore((state) => state.transferProgress);
  const lineageLastBuiltAt = useImageStore((state) => state.lineageBuildState.lastBuiltAt);

  // Filter state selectors
  const searchQuery = useImageStore((state) => state.searchQuery);
  const scanSubfolders = useImageStore((state) => state.scanSubfolders);
  const excludedFolders = useImageStore((state) => state.excludedFolders);
  const addExcludedFolder = useImageStore((state) => state.addExcludedFolder);
  const removeExcludedFolder = useImageStore((state) => state.removeExcludedFolder);
  const availableModels = useImageStore((state) => state.availableModels);
  const availableLoras = useImageStore((state) => state.availableLoras);
  const availableSamplers = useImageStore((state) => state.availableSamplers);
  const availableSchedulers = useImageStore((state) => state.availableSchedulers);
  const availableDimensions = useImageStore((state) => state.availableDimensions);
  const selectedModels = useImageStore((state) => state.selectedModels);
  const excludedModels = useImageStore((state) => state.excludedModels);
  const selectedLoras = useImageStore((state) => state.selectedLoras);
  const excludedLoras = useImageStore((state) => state.excludedLoras);
  const selectedSamplers = useImageStore((state) => state.selectedSamplers);
  const excludedSamplers = useImageStore((state) => state.excludedSamplers);
  const selectedSchedulers = useImageStore((state) => state.selectedSchedulers);
  const excludedSchedulers = useImageStore((state) => state.excludedSchedulers);
  const selectedGenerators = useImageStore((state) => state.selectedGenerators);
  const excludedGenerators = useImageStore((state) => state.excludedGenerators);
  const selectedGpuDevices = useImageStore((state) => state.selectedGpuDevices);
  const excludedGpuDevices = useImageStore((state) => state.excludedGpuDevices);
  const advancedFilters = useImageStore((state) => state.advancedFilters);
  const selectedRatings = useImageStore((state) => state.selectedRatings);
  const selectedTags = useImageStore((state) => state.selectedTags);
  const excludedTags = useImageStore((state) => state.excludedTags);
  const selectedTagsMatchMode = useImageStore((state) => state.selectedTagsMatchMode);
  const selectedAutoTags = useImageStore((state) => state.selectedAutoTags);
  const excludedAutoTags = useImageStore((state) => state.excludedAutoTags);
  const favoriteFilterMode = useImageStore((state) => state.favoriteFilterMode);
  const setSelectedTags = useImageStore((state) => state.setSelectedTags);
  const setExcludedTags = useImageStore((state) => state.setExcludedTags);
  const setSelectedAutoTags = useImageStore((state) => state.setSelectedAutoTags);
  const setExcludedAutoTags = useImageStore((state) => state.setExcludedAutoTags);
  const setFavoriteFilterMode = useImageStore((state) => state.setFavoriteFilterMode);
  const setSelectedRatings = useImageStore((state) => state.setSelectedRatings);

  // Folder selection selectors
  const selectedFolders = useImageStore((state) => state.selectedFolders);
  const isFolderSelectionLoaded = useImageStore((state) => state.isFolderSelectionLoaded);
  const includeSubfolders = useImageStore((state) => state.includeSubfolders);

  // Modal state selectors
  const isInlineComparisonOpen = useImageStore(selectInlineComparisonOpen);
  const isComparisonModalOpen = useImageStore((state) => state.isComparisonModalOpen);
  const migratingLibraryData = useSyncExternalStore(subscribeToSqliteLibraryMigration, isSqliteLibraryMigrating);
  const userDataLoadFailed = useImageStore(state => state.userDataLoadFailed);
  const refreshingDirectories = useImageStore((state) => state.refreshingDirectories);

  // Action selectors
  const setSearchQuery = useImageStore((state) => state.setSearchQuery);
  const setSelectedFilters = useImageStore((state) => state.setSelectedFilters);
  const setAdvancedFilters = useImageStore((state) => state.setAdvancedFilters);
  const setSelectedImage = useImageStore((state) => state.setSelectedImage);
  const removeImage = useImageStore((state) => state.removeImage);
  const removeImages = useImageStore((state) => state.removeImages);
  const toggleAutoWatch = useImageStore((state) => state.toggleAutoWatch);
  const toggleFolderSelection = useImageStore((state) => state.toggleFolderSelection);
  const clearFolderSelection = useImageStore((state) => state.clearFolderSelection);
  const isFolderSelected = useImageStore((state) => state.isFolderSelected);
  const toggleIncludeSubfolders = useImageStore((state) => state.toggleIncludeSubfolders);
  const resetState = useImageStore((state) => state.resetState);
  const setSuccess = useImageStore((state) => state.setSuccess);
  const setError = useImageStore((state) => state.setError);
  const setTransferProgress = useImageStore((state) => state.setTransferProgress);
  const setClusterNavigationContext = useImageStore((state) => state.setClusterNavigationContext);
  const setActiveImageScope = useImageStore((state) => state.setActiveImageScope);
  const cleanupInvalidImages = useImageStore((state) => state.cleanupInvalidImages);
  const closeComparisonModal = useImageStore((state) => state.closeComparisonModal);
  const setComparisonImages = useImageStore((state) => state.setComparisonImages);
  const openComparisonModal = useImageStore((state) => state.openComparisonModal);
  const initializeFolderSelection = useImageStore((state) => state.initializeFolderSelection);
  const loadAnnotations = useImageStore((state) => state.loadAnnotations);
  const loadCollections = useImageStore((state) => state.loadCollections);
  const loadAutomationRules = useImageStore((state) => state.loadAutomationRules);
  const imageStoreSetSortOrder = useImageStore((state) => state.setSortOrder);
  const sortOrder = useImageStore((state) => state.sortOrder);
  const randomSeed = useImageStore((state) => state.randomSeed);
  const reshuffle = useImageStore((state) => state.reshuffle);
  const getResolvedCollectionImages = useImageStore((state) => state.getResolvedCollectionImages);
  const getResolvedFilteredCollectionImages = useImageStore((state) => state.getResolvedFilteredCollectionImages);
  const createCollection = useImageStore((state) => state.createCollection);
  const addImagesToCollection = useImageStore((state) => state.addImagesToCollection);

  const safeImages = useMemo(() => Array.isArray(images) ? images : [], [images]);
  const textureMapIndex = useMemo(() => getModelTextureMapIndex(safeImages), [safeImages]);
  const hideAssociatedTextureMaps = useSettingsStore((state) => state.hideAssociatedTextureMaps);
  const safeFilteredImages = useMemo(() => Array.isArray(filteredImages) ? filteredImages : [], [filteredImages]);
  const safeClusterNavigationContext = useMemo(() => Array.isArray(clusterNavigationContext) ? clusterNavigationContext : [], [clusterNavigationContext]);
  // activeImageScope is a descriptor now; resolve it to the displayed scoped image set
  // (filtered ∩ node filter ∩ scope) so modal Next/Previous stays within the drill-in.
  const safeActiveImageScope = useMemo(() => {
    if (!activeImageScope) return null;
    const resolved = resolveScopeImageIds(activeImageScope, { images: safeImages, clusters, collections });
    if (!resolved) return null;
    const base = selectedNodes.length > 0
      ? filterImagesByWorkflowNodes(safeFilteredImages, selectedNodes)
      : safeFilteredImages;
    return base.filter((image) => resolved.ids.has(image.id));
  }, [activeImageScope, safeImages, clusters, collections, safeFilteredImages, selectedNodes]);
  const safeCollections = useMemo(() => Array.isArray(collections) ? collections : [], [collections]);
  const safeDirectories = useMemo(() => Array.isArray(directories) ? directories : [], [directories]);
  const safeSelectedImages = selectedImages instanceof Set ? selectedImages : new Set<string>();
  const hasDirectories = safeDirectories.length > 0;
  const directoryPathById = useMemo(() => {
    // Optimization: Avoid new Map(arr.map()) temporary tuple array allocation
    // Impact: Eliminates O(N) intermediate memory allocation and GC pressure on re-renders
    const map = new Map<string, string>();
    for (const directory of safeDirectories) {
      map.set(directory.id, directory.path);
    }
    return map;
  }, [safeDirectories]);
  const imageLookup = useMemo(() => {
    const lookup = new Map<string, IndexedImage>();

    for (const image of safeImages) {
      lookup.set(image.id, image);
    }

    for (const image of safeFilteredImages) {
      lookup.set(image.id, image);
    }

    for (const image of safeClusterNavigationContext) {
      if (!lookup.has(image.id)) {
        lookup.set(image.id, image);
      }
    }

    return lookup;
  }, [safeClusterNavigationContext, safeFilteredImages, safeImages]);

  // --- Settings Store State ---
  const {
    itemsPerPage,
    setItemsPerPage,
    viewMode,
    toggleViewMode,
    libraryGridLayout,
    setLibraryGridLayout,
    groupBy,
    setGroupBy,
    theme,
    setLastViewedVersion,
    setHasSeenExploreOnboarding,
    globalAutoWatch,
    generatorLaunchCommand,
    comfyUIWorkspaceAutoOpenSelectedImage,
    creatorAttributionToken,
    setCreatorAttributionToken,
    imageViewerMode,
    reuseImageViewerWindow,
  } = useSettingsStore();

  useEffect(() => {
    const latestAttributionToken = findLatestCreatorAttributionToken(safeImages);
    if (latestAttributionToken && latestAttributionToken !== creatorAttributionToken) {
      setCreatorAttributionToken(latestAttributionToken);
    }
  }, [creatorAttributionToken, safeImages, setCreatorAttributionToken]);

  // --- Local UI State ---
  const [currentPage, setCurrentPage] = useState(1);
  const [pendingJumpGroupRequest, setPendingJumpGroupRequest] = useState<{ groupId: string; requestId: number } | null>(null);
  const [searchInputValue, setSearchInputValue] = useState(searchQuery);
  const previousSearchQueryRef = useRef(searchQuery);
  const previousLibraryGridSignatureRef = useRef<string | null>(null);
  const previousCollectionsGridSignatureRef = useRef<string | null>(null);
  const libraryGridScrollTopRef = useRef(0);
  const libraryMasonryScrollTopRef = useRef(0);
  const collectionsGridScrollTopRef = useRef(0);
  const pendingSearchFlowIdRef = useRef<string | null>(null);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('library');
  const [settingsSection, setSettingsSection] = useState<SettingsFocusSection>(null);
  const [showGeneratorSetupNotice, setShowGeneratorSetupNotice] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [folderToReveal, setFolderToReveal] = useState<{ path: string } | null>(null);
  const clearFolderReveal = useCallback(() => setFolderToReveal(null), []);
  const [viewportWidth, setViewportWidth] = useState(() => {
    if (typeof window === 'undefined') {
      return 1440;
    }

    return window.innerWidth;
  });
  const [preferredSidebarWidth, setPreferredSidebarWidth] = useState(() => {
    if (typeof window === 'undefined') {
      return SIDEBAR_DEFAULT_WIDTH;
    }

    const storedWidth = Number(window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY));

    return sanitizePreferredWidth(
      storedWidth,
      SIDEBAR_DEFAULT_WIDTH,
      SIDEBAR_MIN_WIDTH,
      SIDEBAR_MAX_WIDTH
    );
  });
  const [preferredRightSidebarWidth, setPreferredRightSidebarWidth] = useState(() => {
    if (typeof window === 'undefined') {
      return RIGHT_SIDEBAR_DEFAULT_WIDTH;
    }

    const storedWidth = Number(window.localStorage.getItem(RIGHT_SIDEBAR_WIDTH_STORAGE_KEY));

    return sanitizePreferredWidth(
      storedWidth,
      RIGHT_SIDEBAR_DEFAULT_WIDTH,
      RIGHT_SIDEBAR_MIN_WIDTH,
      RIGHT_SIDEBAR_MAX_WIDTH
    );
  });
  const [sidebarResizeState, setSidebarResizeState] = useState<{
    side: 'left' | 'right';
    startX: number;
    startWidth: number;
  } | null>(null);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isHotkeyHelpOpen, setIsHotkeyHelpOpen] = useState(false);
  const [isChangelogModalOpen, setIsChangelogModalOpen] = useState(false);
  const [surveySettingsReady, setSurveySettingsReady] = useState(false);
  const [surveyLicenseReady, setSurveyLicenseReady] = useState(false);
  const surveyFocusFallback = useRef<HTMLElement>(null);
  const [isTrialExtensionModalOpen, setIsTrialExtensionModalOpen] = useState(false);
  const [updateModalState, setUpdateModalState] = useState<{
    isOpen: boolean;
    status: UpdateNotificationStatus;
    update: UpdateNotificationPayload | null;
    progress: UpdateDownloadProgress | null;
    error: string | null;
  }>({
    isOpen: false,
    status: 'available',
    update: null,
    progress: null,
    error: null,
  });
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);
  const [currentVersion, setCurrentVersion] = useState<string>('0.10.0');
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [libraryView, setBaseLibraryView] = useState<LibraryView>('library');
  const [relatedImages, setRelatedImages] = useState<(NonNullable<ReturnType<typeof findRelatedImages>> & {
    mode: RelatedImagesMode;
  }) | null>(null);
  const [relatedPage, setRelatedPage] = useState(1);
  const relatedSelectionRef = useRef<Pick<ReturnType<typeof useImageStore.getState>,
    'selectedImages' | 'focusedImageIndex' | 'previewImage'> | null>(null);
  const closeRelatedImages = useCallback(() => {
    const selection = relatedSelectionRef.current;
    if (!selection) return;
    relatedSelectionRef.current = null;
    const { images } = useImageStore.getState();
    const byId = new Map(images.map((image) => [image.id, image]));
    useImageStore.setState({
      ...selection,
      selectedImages: new Set([...selection.selectedImages].filter((id) => byId.has(id))),
      previewImage: selection.previewImage ? byId.get(selection.previewImage.id) ?? null : null,
    });
    setRelatedImages(null);
  }, []);
  const setLibraryView = useCallback((view: LibraryView) => {
    closeRelatedImages();
    setBaseLibraryView(view);
  }, [closeRelatedImages]);
  const openRelatedImages = useCallback((source: IndexedImage, mode: RelatedImagesMode) => {
    const state = useImageStore.getState();
    const image = state.images.find((candidate) => candidate.id === source.id);
    if (!image) return;
    const result = findRelatedImages(state.images, image, mode);
    if (!result) return;

    relatedSelectionRef.current ??= {
      selectedImages: state.selectedImages,
      focusedImageIndex: state.focusedImageIndex,
      previewImage: state.previewImage,
    };
    useImageStore.setState({ selectedImages: new Set(), focusedImageIndex: null, previewImage: null });
    setRelatedPage(1);
    setRelatedImages({ ...result, mode });
  }, []);
  const setGalleryPage = relatedImages ? setRelatedPage : setCurrentPage;
  const [sourcePromptId, setSourcePromptId] = useState<string | null>(null);
  const openSavedPrompt = useCallback((id: string) => {
    setSourcePromptId(id);
    setLibraryView('prompts');
  }, [setLibraryView]);
  const modelManager = useModelManager();
  const [isA1111GenerateModalOpen, setIsA1111GenerateModalOpen] = useState(false);
  const [isComfyUIGenerateModalOpen, setIsComfyUIGenerateModalOpen] = useState(false);
  const [selectedImageForGeneration, setSelectedImageForGeneration] = useState<IndexedImage | null>(null);
  const [comfyUIWorkspaceImageId, setComfyUIWorkspaceImageId] = useState<string | null>(null);
  const [comfyUIWorkspaceWorkflowLoadRequest, setComfyUIWorkspaceWorkflowLoadRequest] = useState<ComfyUIWorkflowLoadRequest | null>(null);
  const [comfyUIWorkspaceApplyLibraryFilters, setComfyUIWorkspaceApplyLibraryFilters] = useState(() => {
    if (typeof window === 'undefined') {
      return false;
    }
    return window.localStorage.getItem(COMFYUI_WORKSPACE_APPLY_FILTERS_STORAGE_KEY) === 'true';
  });
  const [editorImageId, setEditorImageId] = useState<string | null>(null);
  const [editorNavigationImageIds, setEditorNavigationImageIds] = useState<string[] | null>(null);
  const [newImagesToast, setNewImagesToast] = useState<{ message: string } | null>(null);
  const [isBatchExportModalOpen, setIsBatchExportModalOpen] = useState(false);
  const [batchExportRequest, setBatchExportRequest] = useState<BatchExportRequestState | null>(null);
  const [isSaveFilteredCollectionModalOpen, setIsSaveFilteredCollectionModalOpen] = useState(false);
  const [openImageModals, setOpenImageModals] = useState<OpenImageModalState[]>([]);
  const [activeImageModalId, setActiveImageModalId] = useState<string | null>(null);
  const openImageModalsRef = useRef(openImageModals);
  openImageModalsRef.current = openImageModals;
  const activeImageModalIdRef = useRef(activeImageModalId);
  activeImageModalIdRef.current = activeImageModalId;
  const [findSimilarState, setFindSimilarState] = useState<FindSimilarState | null>(null);
  const [findSimilarGridFilter, setFindSimilarGridFilter] = useState<FindSimilarGridFilterState | null>(null);
  const [modelPromptPickerState, setModelPromptPickerState] = useState<{
    modelName: string;
    groups: ModelPromptOverlapGroup[];
  } | null>(null);
  const [generatedOutputPreview, setGeneratedOutputPreview] = useState<{
    itemId: string;
    outputs: GeneratedQueueOutput[];
    initialIndex: number;
    jobName?: string;
  } | null>(null);
  const lastOpenedModalImageIdRef = useRef<string | null>(null);
  const suppressSelectedImageModalOpenRef = useRef<string | null>(null);
  const viewerDisplayedImagesRef = useRef<IndexedImage[]>([]);
  const watchedRemovalCacheDeltaQueueRef = useRef<Map<string, PendingWatchedRemovalCacheDelta>>(new Map());
  const startupHydrationPromiseRef = useRef<Promise<void> | null>(null);
  const [isStartupHydrating, setIsStartupHydrating] = useState(true);
  const metadataMigrations = useMetadataMigrations(!isStartupHydrating);
  const [isRebuildingLibraryCache] = useState(() => sessionStorage.getItem(LIBRARY_CACHE_REBUILD_KEY) === '1');
  const appProfilerOnRender = useMemo(() => createProfilerOnRender('App'), []);
  const resolveViewerHost = useCallback(
    () => resolveEffectiveImageViewerHost(imageViewerMode, Boolean(window.electronAPI?.imageViewerOpen)),
    [imageViewerMode]
  );
  const viewerSettingsSyncToken = useSettingsStore((state) => JSON.stringify({
    theme: state.theme,
    enableAnimations: state.enableAnimations,
    slideshowIntervalSeconds: state.slideshowIntervalSeconds,
    slideshowShowFilename: state.slideshowShowFilename,
    autoPlayMedia: state.autoPlayMedia,
    videoRepeatMode: state.videoRepeatMode,
    videoShuffle: state.videoShuffle,
    tagSuggestionLimit: state.tagSuggestionLimit,
    recentTagChipLimit: state.recentTagChipLimit,
    a1111Enabled: state.a1111Enabled,
    comfyUIEnabled: state.comfyUIEnabled,
  }));
  const viewerLicenseSyncToken = useLicenseStore((state) => `${state.initialized}:${state.licenseStatus}:${state.trial.state}`);

  const queueCount = useGenerationQueueStore((state) =>
    state.items.filter((item) => item.status === 'waiting' || item.status === 'processing').length
  );
  const { reparseImages: reparseViewerImages } = useReparseMetadata();

  const libraryTableScrollTopRef = useRef(0);
  const collectionsTableScrollTopRef = useRef(0);
  const handleLibraryTableScroll = useCallback((scrollTop: number) => {
    libraryTableScrollTopRef.current = scrollTop;
  }, []);
  const handleCollectionsTableScroll = useCallback((scrollTop: number) => {
    collectionsTableScrollTopRef.current = scrollTop;
  }, []);

  const resetLibraryGridScrollPosition = useCallback(() => {
    libraryTableScrollTopRef.current = 0;
    libraryGridScrollTopRef.current = 0;
    libraryMasonryScrollTopRef.current = 0;
  }, []);

  const resetCollectionsGridScrollPosition = useCallback(() => {
    collectionsTableScrollTopRef.current = 0;
    collectionsGridScrollTopRef.current = 0;
  }, []);

  const handleLibraryGridScrollPositionChange = useCallback((scrollTop: number) => {
    if (libraryGridLayout === 'masonry') libraryMasonryScrollTopRef.current = scrollTop;
    else libraryGridScrollTopRef.current = scrollTop;
  }, [libraryGridLayout]);

  const handleCollectionsGridScrollPositionChange = useCallback((scrollTop: number) => {
    collectionsGridScrollTopRef.current = scrollTop;
  }, []);

  const handleClearAllFilters = useCallback(() => {
    setSearchInputValue('');
    setSearchQuery('');
    setFindSimilarGridFilter(null);
    setSelectedFilters({
      models: [],
      excludedModels: [],
      loras: [],
      excludedLoras: [],
      samplers: [],
      excludedSamplers: [],
      schedulers: [],
      excludedSchedulers: [],
      generators: [],
      excludedGenerators: [],
      gpuDevices: [],
      excludedGpuDevices: [],
    });
    setSelectedTags([]);
    setExcludedTags([]);
    setSelectedAutoTags([]);
    setExcludedAutoTags([]);
    setFavoriteFilterMode('neutral');
    setSelectedRatings([]);
    setAdvancedFilters({});
    setSelectedNodes([]);
    setActiveImageScope(null);
  }, [
    setAdvancedFilters,
    setExcludedAutoTags,
    setExcludedTags,
    setFavoriteFilterMode,
    setFindSimilarGridFilter,
    setSearchInputValue,
    setSearchQuery,
    setSelectedAutoTags,
    setSelectedFilters,
    setSelectedRatings,
    setSelectedTags,
    setSelectedNodes,
    setActiveImageScope,
  ]);

  const handleClearOtherModelFilters = useCallback(() => {
    const scope = useImageStore.getState().activeImageScope;
    handleClearAllFilters();
    useImageStore.getState().clearFolderSelection();
    useSemanticStore.getState().clearQuery();
    setActiveImageScope(scope);
  }, [handleClearAllFilters, setActiveImageScope]);

  useEffect(() => {
    setModelLibraryOpener((scope) => {
      setActiveImageScope(scope);
      useImageStore.getState().clearImageSelection();
      useImageStore.getState().setPreviewImage(null);
      setLibraryView('library');
      setCurrentPage(1);
      resetLibraryGridScrollPosition();
    });
  }, [setActiveImageScope, resetLibraryGridScrollPosition]);

  const handleSearchChange = useCallback((query: string) => {
    if (pendingSearchFlowIdRef.current) {
      markPerformanceFlow(pendingSearchFlowIdRef.current, 'superseded', {
        nextQuery: query,
      });
      finishPerformanceFlowAfterNextPaint(
        pendingSearchFlowIdRef.current,
        {
          status: 'superseded',
          nextQuery: query,
        },
        1
      );
    }
    pendingSearchFlowIdRef.current = beginPerformanceFlow('search.interaction', {
      query,
      previousQuery: previousSearchQueryRef.current,
      queryLength: query.length,
    });
    setSearchInputValue(query);
  }, []);

  const beginModalOpenFlow = useCallback((imageId: string, source: string) => (
    beginPerformanceFlow('modal.open', {
      imageId,
      source,
    })
  ), []);

  // Scope is a persistent, view-independent drill-in (it renders as a fixed chip in
  // ActiveFilters), so it is no longer cleared on view changes. Instead, when the scope's
  // target vanishes (deleted collection, regenerated cluster, missing model after re-index),
  // it is auto-cleared with a toast. See useImageStore.validateActiveImageScope / D9.
  useEffect(() => {
    if (activeImageScope !== null) {
      validateActiveImageScope();
    }
  }, [activeImageScope, clusters, collections, safeImages, validateActiveImageScope]);

  const [comfyUIWorkspaceToolbarHost, setComfyUIWorkspaceToolbarHost] = useState<HTMLDivElement | null>(null);
  const canvasUIHidden = useBoardUIStore(state => state.uiHidden) && libraryView === 'canvas';
  const globalHeaderRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const header = globalHeaderRef.current;
    if (!header) return;
    const updateHeaderHeight = () => {
      header.parentElement?.style.setProperty('--imh-header-height', `${header.getBoundingClientRect().height}px`);
    };
    updateHeaderHeight();
    const observer = new ResizeObserver(updateHeaderHeight);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  const hasLeftSidebar = hasDirectories && ['library', 'explore'].includes(libraryView);
  const hasRightSidebar = !canvasUIHidden && Boolean(isQueueOpen || (previewImage && !['prompts', 'models', 'comfyui', 'editor', 'canvas'].includes(libraryView)));
  const { leftWidth: sidebarWidth, rightWidth: rightSidebarWidth } = useMemo(
    () =>
      resolveSidebarWidths({
        hasDirectories: hasLeftSidebar,
        isSidebarCollapsed,
        hasRightSidebar,
        viewportWidth,
        preferredLeftWidth: preferredSidebarWidth,
        preferredRightWidth: preferredRightSidebarWidth,
      }),
    [
      hasLeftSidebar,
      hasRightSidebar,
      isSidebarCollapsed,
      preferredRightSidebarWidth,
      preferredSidebarWidth,
      viewportWidth,
    ]
  );
  const mainContentMarginLeft = hasLeftSidebar
    ? (isSidebarCollapsed ? SIDEBAR_COLLAPSED_CONTENT_OFFSET : sidebarWidth)
    : 0;
  const mainContentMarginRight = hasRightSidebar ? rightSidebarWidth : 0;
  const isLeftSidebarResizing = sidebarResizeState?.side === 'left';
  const isRightSidebarResizing = sidebarResizeState?.side === 'right';

  const handleSidebarResizeStart = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);

    setSidebarResizeState({
      side: 'left',
      startX: event.clientX,
      startWidth: sidebarWidth,
    });
  }, [sidebarWidth]);

  const handleRightSidebarResizeStart = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);

    setSidebarResizeState({
      side: 'right',
      startX: event.clientX,
      startWidth: rightSidebarWidth,
    });
  }, [rightSidebarWidth]);

  // --- Hotkeys Hook ---
  const textureFilteredSelectionScopeRef = useRef<IndexedImage[] | undefined>(undefined);
  const getTextureFilteredSelectionScope = useCallback(() => textureFilteredSelectionScopeRef.current, []);
  const { commands } = useHotkeys({
    relatedImageIds: relatedImages?.imageIds,
    getSelectionScope: getTextureFilteredSelectionScope,
    isCanvasActive: !relatedImages && libraryView === 'canvas',
    isCommandPaletteOpen,
    setIsCommandPaletteOpen,
    isHotkeyHelpOpen,
    setIsHotkeyHelpOpen,
    isSettingsModalOpen,
    setIsSettingsModalOpen,
    onNavigateToExplore: (dimension) => {
      setExploreDimension(dimension);
      setLibraryView('explore');
    },
  });

  // --- License/Trial Hook ---
  const {
    proModalOpen,
    proModalFeature,
    closeProModal,
    isTrialActive,
    trialDaysRemaining,
    showTrialExpiredNotice,
    canStartTrial,
    isExpired,
    isFree,
    isPro,
    canUseAnalytics,
    canUseBatchExport,
    canUseImageEditor,
    canUseCanvas,
    canUseModelManager,
    canUseFullClustering,
    showProModal,
    startTrial,
  } = useFeatureAccess();

  const libraryCanvas = useLibraryCanvas({ view: libraryView, navigate: setLibraryView,
    blocked: isStartupHydrating || isLoading || searchInputValue !== searchQuery,
    canEdit: canUseCanvas, upgrade: () => showProModal('canvas') });

  const [boardAddImages, setBoardAddImages] = useState<IndexedImage[] | null>(null);
  const handleAddToBoard = useCallback((selected: IndexedImage[]) => {
    if (!window.electronAPI || !selected.length) return;
    if (!canUseCanvas) { showProModal('canvas'); return; }
    setBoardAddImages(selected);
  }, [canUseCanvas, showProModal]);

  const persistChangelogViewed = async (version: string) => {
    setLastViewedVersion(version);
    if (window.electronAPI?.markChangelogViewed) {
      try {
        const result = await window.electronAPI.markChangelogViewed(version);
        if (!result?.success) console.warn('Failed to persist last viewed changelog version:', result?.error);
      } catch (error) {
        console.warn('Failed to persist last viewed changelog version:', error);
      }
    }
  };

  const handleCloseChangelog = () => {
    setIsChangelogModalOpen(false);
  };

  useEffect(() => {
    void window.electronAPI?.modelManagerSetEnabled(canUseModelManager);
    if (!canUseModelManager) return;
    return startModelManager();
  }, [canUseModelManager]);

  useEffect(() => {
    if (!canUseModelManager && libraryView === 'models') setLibraryView('library');
  }, [canUseModelManager, libraryView]);

  const handleOpenSettings = (tab: SettingsTabInput = 'library', section: SettingsFocusSection = null) => {
    setSettingsTab(resolveSettingsTab(tab));
    setSettingsSection(section);
    setIsSettingsModalOpen(true);
  };

  useEffect(() => {
    const open = () => { setSettingsTab('general'); setSettingsSection('exr'); setIsSettingsModalOpen(true); };
    window.addEventListener('imh-open-exr-settings', open);
    return () => window.removeEventListener('imh-open-exr-settings', open);
  }, []);

  const handleOpenHotkeySettings = () => {
    setIsHotkeyHelpOpen(false);
    handleOpenSettings('shortcuts');
  };

  // The visual-search toggle (deep in the sidebar) asks to open Settings for
  // model setup via a window event, avoiding threading a callback down to it.
  useEffect(() => {
    const openVisualSearchSettings = () => handleOpenSettings('visual-search');
    window.addEventListener(OPEN_VISUAL_SEARCH_SETTINGS_EVENT, openVisualSearchSettings);
    return () => window.removeEventListener(OPEN_VISUAL_SEARCH_SETTINGS_EVENT, openVisualSearchSettings);
  }, []);

  // Visual "find similar": reuses the relevance ranking pipeline rather than the
  // metadata-based FindSimilarModal, so it works on images with no prompt.
  const semanticSearchEnabled = useSettingsStore((s) => s.semanticSearchEnabled);
  const semanticModelInstalled = useSemanticStore((s) => s.modelInstalled);
  const runVisualSimilar = useSemanticStore((s) => s.runVisualSimilar);
  const semanticSimilarSourceName = useSemanticStore((s) => s.similarSourceName);
  const semanticQueryRunning = useSemanticStore((s) => s.queryRunning);
  const semanticResultCount = useSemanticStore((s) => s.queryResultCount);
  const clearSemanticQuery = useSemanticStore((s) => s.clearQuery);
  const canFindVisuallySimilar = semanticSearchEnabled && semanticModelInstalled;

  const handleOpenLicenseSettings = () => {
    handleOpenSettings('license', 'license');
  };

  const handleGeneratorSetupNeeded = () => {
    setShowGeneratorSetupNotice(true);
  };

  const handleOpenGeneratorIntegrations = () => {
    setShowGeneratorSetupNotice(false);
    handleOpenSettings('integrations');
  };

  // Create a dummy image for generation from scratch (no base image)
  const createDummyImage = (): IndexedImage => {
    return {
      id: 'dummy-generation',
      name: 'New Generation',
      lastModified: Date.now(),
      directoryId: '',
      handle: {} as FileSystemFileHandle,
      metadataString: '',
      models: [],
      loras: [],
      sampler: '',
      scheduler: '',
      metadata: {
        normalizedMetadata: {
          prompt: '',
          negativePrompt: '',
          steps: 20,
          cfg_scale: 7.0,
          seed: -1,
          width: 1024,
          height: 1024,
        }
      }
    };
  };

  useEffect(() => {
    if (generatorLaunchCommand.trim()) {
      setShowGeneratorSetupNotice(false);
    }
  }, [generatorLaunchCommand]);

  useEffect(() => {
    if (!isFolderSelectionLoaded) {
      initializeFolderSelection();
    }
  }, [initializeFolderSelection, isFolderSelectionLoaded]);

  // Load annotations on app start
  useEffect(() => {
    void loadAnnotations();
  }, [loadAnnotations]);

  useEffect(() => {
    loadCollections();
  }, [loadCollections]);

  useEffect(() => {
    loadAutomationRules();
  }, [loadAutomationRules]);

  // Initialize license and keep trial opt-in
  useEffect(() => {
    const initializeLicense = async () => {
      // 1. Rehydrate Zustand store from persistent storage
      await useLicenseStore.persist.rehydrate();
      const licenseState = useLicenseStore.getState();

      // 2. Check current status (defaults to free until user opts into trial)
      await licenseState.checkLicenseStatus();
      setSurveyLicenseReady(true);
    };

    initializeLicense();
  }, []);

  // Flip the status the moment the trial lapses, without waiting for a restart.
  useTrialExpiryWatcher();

  // --- Effects ---
  useEffect(() => {
    let active = true;
    const applyTheme = (systemShouldUseDark: boolean) => {
      const resolved = resolveTheme(theme, systemShouldUseDark);
      if (resolved.dark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }

      document.documentElement.setAttribute('data-theme', resolved.id);
    };

    if (window.electronAPI) {
      window.electronAPI.getTheme().then(({ shouldUseDarkColors }) => {
        if (active) applyTheme(shouldUseDarkColors);
      });

      const unsubscribe = window.electronAPI.onThemeUpdated(({ shouldUseDarkColors }) => {
        if (active) applyTheme(shouldUseDarkColors);
      });

      return () => {
        active = false;
        if (unsubscribe) unsubscribe();
      };
    } else {
      // Fallback for browser
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = (event: MediaQueryListEvent) => applyTheme(event.matches);
      applyTheme(mediaQuery.matches);
      mediaQuery.addEventListener('change', onChange);
      return () => {
        active = false;
        mediaQuery.removeEventListener('change', onChange);
      };
    }
  }, [theme]);

  // Initialize the cache manager on startup
  useEffect(() => {
    const initializeCache = async () => {
      // Zustand persistence can be async, wait for it to rehydrate
      await useSettingsStore.persist.rehydrate();
      let path = useSettingsStore.getState().cachePath;
      if (!path && window.electronAPI) {
        path = undefined;
      }
      await cacheManager.init();

      // Validate cached images have valid file handles (for hot reload scenarios in browser)
      // Note: In Electron, mock handles are created with proper getFile() implementation
      const isElectron = typeof window !== 'undefined' && window.electronAPI;
      const currentImages = useImageStore.getState().images;

      if (!isElectron && currentImages.length > 0) {
        const firstImage = currentImages[0];
        const fileHandle = firstImage.thumbnailHandle || firstImage.handle;
        if (!fileHandle || typeof fileHandle.getFile !== 'function') {
          console.warn('⚠️ Detected invalid file handles (likely after hot reload). Clearing state...');
          resetState();
        }
      } else if (currentImages.length > 0) {
        // Clean up any invalid images that might have been loaded
        cleanupInvalidImages();
      }
    };
    initializeCache().catch(console.error);
  }, []); // ✅ Run only once on mount

  // Handler for loading directory from a path
  const handleLoadFromPath = useCallback(async (path: string) => {
    try {
      await startupHydrationPromiseRef.current;

      const existingDir = useImageStore.getState().directories.find(
        (directory) => areFilesystemPathsEqual(directory.path, path)
      );
      if (existingDir) {
        return;
      }

      // Create directory object for Electron environment
      const dirName = path.split(/[\\/]/).pop() || path;
      const mockHandle = {
        name: dirName,
        kind: 'directory' as const
      };

      const newDirectory: Directory = {
        id: path,
        name: dirName,
        path: path,
        handle: mockHandle as unknown as FileSystemDirectoryHandle,
        autoWatch: globalAutoWatch
      };

      useImageStore.getState().addDirectory(newDirectory);
      const persistentPaths = useImageStore.getState().directories
        .filter((directory) => !directory.transient)
        .map((directory) => directory.path);
      localStorage.setItem('image-metahub-directories', JSON.stringify(persistentPaths));

      // Load the directory using the hook's loadDirectory function
      await loadDirectory(newDirectory, false);

      // Start watcher if autoWatch is enabled
      if (window.electronAPI && globalAutoWatch) {
        try {
          const result = await window.electronAPI.startWatchingDirectory({
            directoryId: path,
            dirPath: path
          });
          if (!result.success) {
            console.error(`Failed to start auto-watch: ${result.error}`);
          }
        } catch (err) {
          console.error('Error starting auto-watch:', err);
        }
      }

    } catch (error) {
      console.error('Error loading directory from path:', error);
    }
  }, [loadDirectory, globalAutoWatch]);

  const handleOpenFileFromDeepLink = useCallback(async (filePath: string) => {
    if (!filePath || !window.electronAPI) {
      return;
    }

    try {
      await startupHydrationPromiseRef.current;

      const dirnameResult = await window.electronAPI.dirname(filePath);
      if (!dirnameResult.success || !dirnameResult.path) {
        throw new Error(dirnameResult.error || 'Could not resolve the image directory.');
      }

      const directoryPath = dirnameResult.path;
      const currentState = useImageStore.getState();
      const exactPersistentDirectory = currentState.directories.find(
        (candidate) => !candidate.transient && areFilesystemPathsEqual(candidate.path, directoryPath)
      );
      const ancestorDirectory = currentState.scanSubfolders
        ? currentState.directories
            .filter(
              (candidate) =>
                !candidate.transient &&
                isFilesystemPathWithinDirectory(filePath, candidate.path)
            )
            .sort(
              (left, right) =>
                normalizeFilesystemPath(right.path).length -
                normalizeFilesystemPath(left.path).length
            )[0]
        : undefined;
      let directory = exactPersistentDirectory ??
        ancestorDirectory ??
        currentState.directories.find(
          (candidate) => areFilesystemPathsEqual(candidate.path, directoryPath)
        );

      if (!directory) {
        const directoryName = directoryPath.split(/[\\/]/).pop() || directoryPath;
        directory = {
          id: directoryPath,
          name: directoryName,
          path: directoryPath,
          handle: {
            name: directoryName,
            kind: 'directory',
          } as FileSystemDirectoryHandle,
          autoWatch: false,
          transient: true,
        };
        currentState.addDirectory(directory);
      }
      const targetDirectory = directory;

      await waitForDirectoryActivityToSettle(targetDirectory.id);

      const allowedPaths = useImageStore.getState().directories.map((candidate) => candidate.path);
      const allowResult = await window.electronAPI.updateAllowedPaths(allowedPaths);
      if (!allowResult.success) {
        throw new Error(allowResult.error || 'Could not authorize access to the image directory.');
      }

      const indexedImage = await indexImageFileAtPath(filePath, targetDirectory);
      if (!indexedImage) {
        throw new Error('The selected file could not be indexed.');
      }

      const latestState = useImageStore.getState();
      const imageAlreadyIndexed = latestState.images.some((image) => image.id === indexedImage.id);
      if (imageAlreadyIndexed) {
        latestState.mergeImages([indexedImage]);
      } else {
        latestState.appendImagesSilently([indexedImage]);
      }
      latestState.setSelectedImage(indexedImage);

      if (!targetDirectory.transient) {
        const directoryImages = useImageStore.getState().images.filter(
          (image) => image.directoryId === targetDirectory.id
        );
        await cacheManager.applyChunkedCacheDelta(
          targetDirectory.path,
          targetDirectory.name,
          [indexedImage],
          [],
          [],
          latestState.scanSubfolders,
          { fallbackImages: directoryImages }
        );
      }

      if (!imageAlreadyIndexed || !latestState.isAnnotationsLoaded) {
        await useImageStore.getState().importMetadataTags([indexedImage]);
      }
    } catch (error) {
      console.error('Error opening file from Image MetaHub deep link:', error);
      useImageStore.getState().setError(
        error instanceof Error ? error.message : 'Failed to open the generated image.'
      );
    }
  }, []);

  // On mount, load directories stored in localStorage
  useEffect(() => {
    const hydration = startupHydrationPromiseRef.current ?? handleLoadFromStorage(isRebuildingLibraryCache);
    startupHydrationPromiseRef.current = hydration;
    void hydration.then(
      () => setIsStartupHydrating(false),
      () => setIsStartupHydrating(false),
    );
  }, []);

  useEffect(() => {
    if (isRebuildingLibraryCache && !isStartupHydrating) {
      sessionStorage.removeItem(LIBRARY_CACHE_REBUILD_KEY);
    }
  }, [isRebuildingLibraryCache, isStartupHydrating]);

  // Listen for directory load events from the main process (e.g., from CLI argument)
  useEffect(() => {
    if (window.electronAPI && typeof window.electronAPI.onLoadDirectoryFromCLI === 'function') {
      const unsubscribe = window.electronAPI.onLoadDirectoryFromCLI((path: string) => {
        if (path) {
          handleLoadFromPath(path);
        }
      });

      // Cleanup the listener when the component unmounts
      return unsubscribe;
    }
  }, [handleLoadFromPath]);

  useEffect(() => {
    if (!window.electronAPI || typeof window.electronAPI.onOpenFileFromDeepLink !== 'function') {
      return;
    }

    return window.electronAPI.onOpenFileFromDeepLink((filePath: string) => {
      void handleOpenFileFromDeepLink(filePath);
    });
  }, [handleOpenFileFromDeepLink]);

  const normalizeFolderPath = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '');

  const resolveWatchedRemovalIds = useCallback((
    directory: Directory,
    payload: WatchedFilesRemovedPayload
  ) => resolveWatchedRemovalIdsForDirectory(directory, payload, useImageStore.getState().images), []);

  const flushWatchedRemovalCacheDelta = useCallback((directoryId: string) => {
    const pending = watchedRemovalCacheDeltaQueueRef.current.get(directoryId);
    if (!pending) {
      return;
    }

    if (pending.timerId !== null) {
      window.clearTimeout(pending.timerId);
      pending.timerId = null;
    }

    watchedRemovalCacheDeltaQueueRef.current.delete(directoryId);

    const removedIds = Array.from(pending.removedIds);
    const removedNames = Array.from(pending.removedNames);
    if (removedIds.length === 0 && removedNames.length === 0) {
      return;
    }

    void (async () => {
      await waitForDirectoryActivityToSettle(pending.directory.id);
      const activeScanSubfolders = useImageStore.getState().scanSubfolders;

      // removeCachedImages already covers both scan-mode variants internally
      // and only rewrites the chunk(s) that actually hold the removed ids.
      await cacheManager.removeCachedImages(
        pending.directory.path,
        pending.directory.name,
        removedIds,
        removedNames,
        activeScanSubfolders,
      );
    })().catch((error) => {
      console.error('Failed to update cache after watched file removal:', error);
    });
  }, []);

  const scheduleWatchedRemovalCacheDelta = useCallback((
    directory: Directory,
    removedIds: string[],
    removedNames: string[]
  ) => {
    if (removedIds.length === 0 && removedNames.length === 0) {
      return;
    }

    let pending = watchedRemovalCacheDeltaQueueRef.current.get(directory.id);
    if (!pending) {
      pending = {
        directory: {
          id: directory.id,
          path: directory.path,
          name: directory.name,
        },
        removedIds: new Set(),
        removedNames: new Set(),
        timerId: null,
      };
      watchedRemovalCacheDeltaQueueRef.current.set(directory.id, pending);
    } else {
      pending.directory = {
        id: directory.id,
        path: directory.path,
        name: directory.name,
      };
    }

    removedIds.forEach((imageId) => pending!.removedIds.add(imageId));
    removedNames.forEach((imageName) => pending!.removedNames.add(imageName));

    if (pending.timerId !== null) {
      window.clearTimeout(pending.timerId);
    }

    pending.timerId = window.setTimeout(() => {
      flushWatchedRemovalCacheDelta(directory.id);
    }, WATCHED_REMOVAL_CACHE_DELTA_DELAY_MS);
  }, [flushWatchedRemovalCacheDelta]);

  useEffect(() => {
    return () => {
      watchedRemovalCacheDeltaQueueRef.current.forEach((pending) => {
        if (pending.timerId !== null) {
          window.clearTimeout(pending.timerId);
        }
      });
      watchedRemovalCacheDeltaQueueRef.current.clear();
    };
  }, []);

  // Listen for new images from file watcher
  useEffect(() => {
    if (!window.electronAPI) return;

    const unsubscribe = window.electronAPI.onNewImagesDetected(async (data) => {
      const { directoryId, files } = data;
      const directory = directories.find(d => d.id === directoryId);

      if (!directory || !files || files.length === 0) return;

      // Processar novos arquivos usando a função do useImageLoader
      await processNewWatchedFiles(directory, files);
      // Background arrivals update the library without interrupting browsing.
    });

    return () => unsubscribe();
  }, [directories, processNewWatchedFiles]);

  useEffect(() => {
    // Grouping has no meaning under an ordering with no stable buckets: random
    // and relevance both order by a per-image key rather than a facet.
    if ((sortOrder === 'random' || sortOrder === 'relevance') && groupBy !== 'none') {
      setGroupBy('none');
    }
  }, [groupBy, setGroupBy, sortOrder]);

  useEffect(() => {
    if (!window.electronAPI?.onWatchedFilesRemoved) return;

    const unsubscribe = window.electronAPI.onWatchedFilesRemoved(async (data) => {
      const directory = directories.find(d => d.id === data.directoryId);
      if (!directory) return;

      const { removedIds, removedNames } = resolveWatchedRemovalIds(directory, data);
      if (removedIds.length === 0 && removedNames.length === 0) {
        // Nothing currently indexed matches these paths and there's nothing
        // name-based to prune either — this watcher event is just the
        // filesystem catching up with a delete the app already handled itself
        // (see useImageSelection's handleDeleteSelectedImages, which removes
        // locally and patches the cache by id immediately). Skip entirely.
        return;
      }

      if (removedIds.length === 0) {
        // No in-memory images matched (e.g. the active scan mode is flat but
        // the watcher — which always watches recursively — saw a subfolder
        // file removed). Nothing to remove from the store, but a stale
        // recursive-mode cache on disk may still hold these entries by name,
        // so still queue the name-based cache prune.
        scheduleWatchedRemovalCacheDelta(directory, removedIds, removedNames);
        setNewImagesToast({
          message: `${removedNames.length} file${removedNames.length !== 1 ? 's' : ''} removed from ${directory.name}`,
        });
        return;
      }

      removeImages(removedIds);
      const removedIdSet = new Set(removedIds);
      setOpenImageModals((current) =>
        current.flatMap((modal) => {
          const navigationImageIds = modal.navigationImageIds.filter((id) => !removedIdSet.has(id));
          if (removedIdSet.has(modal.imageId)) {
            return [];
          }
          return [{ ...modal, navigationImageIds }];
        })
      );

      useImageStore.setState((state) => ({
        selectedImages: new Set(Array.from(state.selectedImages).filter((id) => !removedIdSet.has(id))),
        previewImage: state.previewImage && removedIdSet.has(state.previewImage.id) ? null : state.previewImage,
        selectedImage: state.selectedImage && removedIdSet.has(state.selectedImage.id) ? null : state.selectedImage,
        comparisonImages: state.comparisonImages.filter((image) => !removedIdSet.has(image.id)),
      }));

      scheduleWatchedRemovalCacheDelta(directory, removedIds, removedNames);

      setNewImagesToast({
        message: `${removedIds.length} file${removedIds.length !== 1 ? 's' : ''} removed from ${directory.name}`,
      });
    });

    return unsubscribe;
  }, [directories, removeImages, resolveWatchedRemovalIds, scheduleWatchedRemovalCacheDelta]);

  useEffect(() => {
    if (!window.electronAPI?.onTransferIndexedImagesProgress) return;

    const unsubscribe = window.electronAPI.onTransferIndexedImagesProgress((payload) => {
      setTransferProgress(payload);
      if (payload.stage === 'done') {
        setTimeout(() => {
          const latest = useImageStore.getState().transferProgress;
          if (latest?.transferId === payload.transferId) {
            useImageStore.getState().setTransferProgress(null);
          }
        }, 2500);
      }
    });

    return unsubscribe;
  }, [setTransferProgress]);

  // Watcher debug logs
  useEffect(() => {
    if (!window.electronAPI?.onWatcherDebug) return;

    console.log('[App] Setting up watcher-debug listener');
    const unsubscribe = window.electronAPI.onWatcherDebug(({ message }) => {
      console.log('[WATCHER-DEBUG]', message);
    });
    console.log('[App] watcher-debug listener registered successfully');

    return () => {
      console.log('[App] Cleaning up watcher-debug listener');
      unsubscribe();
    };
  }, []);

  // Restore auto-watchers on app start
  useEffect(() => {
    if (isStartupHydrating || !window.electronAPI || directories.length === 0) return;

    let cancelled = false;

    const restoreWatchers = async () => {
      console.log('[App] Restoring watchers for directories:', directories.map(d => ({ id: d.id, name: d.name, autoWatch: d.autoWatch })));
      for (const dir of directories) {
        if (cancelled) return;
        if (dir.transient) {
          continue;
        }
        if (dir.autoWatch) {
          try {
            console.log(`[App] Starting watcher for ${dir.name} (${dir.path})`);
            const result = await window.electronAPI.startWatchingDirectory({
              directoryId: dir.id,
              dirPath: dir.path
            });
            console.log(`[App] Watcher start result for ${dir.name}:`, result);
          } catch (err) {
            console.error(`Failed to restore watcher for ${dir.path}:`, err);
          }
        } else {
          console.log(`[App] Skipping watcher for ${dir.name} (autoWatch: ${dir.autoWatch})`);
        }
      }
    };

    // Give the hydrated library time to paint before watchers scan the folders.
    const timeoutId = setTimeout(restoreWatchers, 1000);

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [directories, isStartupHydrating]);

  // Sync all directories with globalAutoWatch setting when it changes
  useEffect(() => {
    if (isStartupHydrating || !window.electronAPI || directories.length === 0) return;

    let cancelled = false;

    const syncAutoWatch = async () => {
      console.log(`[App] Syncing all directories to globalAutoWatch: ${globalAutoWatch}`);
      for (const dir of directories) {
        if (cancelled) return;
        if (dir.transient) {
          continue;
        }
        // Update directory autoWatch state if it differs from global
        if (dir.autoWatch !== globalAutoWatch) {
          console.log(`[App] Updating ${dir.name} autoWatch from ${dir.autoWatch} to ${globalAutoWatch}`);
          toggleAutoWatch(dir.id);

          // Start or stop watcher based on new state
          try {
            if (globalAutoWatch) {
              const result = await window.electronAPI.startWatchingDirectory({
                directoryId: dir.id,
                dirPath: dir.path
              });
              console.log(`[App] Started watcher for ${dir.name}:`, result);
            } else {
              await window.electronAPI.stopWatchingDirectory({
                directoryId: dir.id
              });
              console.log(`[App] Stopped watcher for ${dir.name}`);
            }
          } catch (err) {
            console.error(`Failed to sync watcher for ${dir.path}:`, err);
          }
        }
      }
    };

    void syncAutoWatch();
    return () => { cancelled = true; };
  }, [globalAutoWatch, isStartupHydrating]);

  // Auto-dismiss new images toast after 5 seconds
  useEffect(() => {
    if (newImagesToast) {
      const timer = setTimeout(() => {
        setNewImagesToast(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [newImagesToast]);

  // Get app version and check if we should show changelog
  useEffect(() => {
    const checkForNewVersion = async () => {
      // Wait for Zustand persistence to rehydrate
      await useSettingsStore.persist.rehydrate();

      let version = '0.10.5'; // Default fallback version

      if (window.electronAPI && window.electronAPI.getAppVersion) {
        try {
          version = await window.electronAPI.getAppVersion();
        } catch (error) {
          console.warn('Failed to get app version from Electron, using fallback:', error);
        }
      }

      setCurrentVersion(version);

      // Get the current lastViewedVersion from the store after rehydration
      const currentLastViewed = useSettingsStore.getState().lastViewedVersion;
      if (window.electronAPI?.getSurveyInfo) {
        captureSurveyInstall(window.localStorage, currentLastViewed);
      }
      setSurveySettingsReady(true);

      // Check if this is a new version since last view (or first run)
      if (currentLastViewed !== version) {
        setIsChangelogModalOpen(true);
        await persistChangelogViewed(version);

        // Navigation-change onboarding: shown once ever to users updating from a previous
        // version (not on a fresh install), gated by a dedicated flag so it never repeats on
        // subsequent version bumps.
        if (currentLastViewed && !useSettingsStore.getState().hasSeenExploreOnboarding) {
          setHasSeenExploreOnboarding(true);
          setSuccess(
            'Navigation updated: Explore now unifies Model View, Smart Library and Collections, and drill-ins appear as a scope chip. Prefer the old tabs? Turn on Classic mode in Settings.',
          );
        }
      }
    };

    checkForNewVersion();
  }, []); // Run only once on mount

  // Listen for menu events
  useEffect(() => {
    if (!window.electronAPI) return;

    const unsubscribeAddFolder = window.electronAPI.onMenuAddFolder(() => {
      handleSelectFolder();
    });

    const unsubscribeOpenSettings = window.electronAPI.onMenuOpenSettings(() => {
      setIsSettingsModalOpen(true);
    });

    const unsubscribeToggleView = window.electronAPI.onMenuToggleView(() => {
      toggleViewMode();
    });

    const unsubscribeShowChangelog = window.electronAPI.onMenuShowChangelog(() => {
      setIsChangelogModalOpen(true);
    });

    return () => {
      unsubscribeAddFolder();
      unsubscribeOpenSettings();
      unsubscribeToggleView();
      unsubscribeShowChangelog();
    };
  }, [handleSelectFolder, toggleViewMode]);

  useEffect(() => {
    if (!window.electronAPI) return;

    const unsubscribeUpdateAvailable = window.electronAPI.onUpdateAvailable((update) => {
      setUpdateModalState({
        isOpen: true,
        status: 'available',
        update,
        progress: null,
        error: null,
      });
    });

    const unsubscribeUpdateProgress = window.electronAPI.onUpdateProgress((progress) => {
      setUpdateModalState((current) => ({
        ...current,
        isOpen: current.update ? true : current.isOpen,
        status: current.update ? 'downloading' : current.status,
        progress,
        error: null,
      }));
    });

    const unsubscribeUpdateDownloaded = window.electronAPI.onUpdateDownloaded((update) => {
      setUpdateModalState((current) => ({
        isOpen: true,
        status: 'downloaded',
        update,
        progress: current.progress,
        error: null,
      }));
    });

    const unsubscribeUpdateError = window.electronAPI.onUpdateError((error) => {
      setUpdateModalState((current) => ({
        ...current,
        isOpen: current.update ? true : current.isOpen,
        status: current.update ? 'error' : current.status,
        error: error.message,
      }));
    });

    return () => {
      unsubscribeUpdateAvailable();
      unsubscribeUpdateProgress();
      unsubscribeUpdateDownloaded();
      unsubscribeUpdateError();
    };
  }, []);

  const handleCloseUpdateModal = useCallback(() => {
    setUpdateModalState((current) => ({
      ...current,
      isOpen: false,
    }));
  }, []);

  const handleDownloadUpdate = useCallback(async () => {
    if (!window.electronAPI?.downloadUpdate) return;

    setUpdateModalState((current) => ({
      ...current,
      status: 'downloading',
      progress: current.progress ?? { percent: 0 },
      error: null,
    }));

    const result = await window.electronAPI.downloadUpdate();
    if (result?.success && result.openedExternal) {
      setUpdateModalState((current) => ({
        ...current,
        isOpen: false,
        status: 'available',
        progress: null,
      }));
    } else if (!result?.success) {
      setUpdateModalState((current) => ({
        ...current,
        status: 'error',
        error: result?.error ?? 'The update could not be downloaded. Please try again later.',
      }));
    }
  }, []);

  const handleSkipUpdate = useCallback(async () => {
    const version = updateModalState.update?.version;
    if (version && window.electronAPI?.skipUpdateVersion) {
      await window.electronAPI.skipUpdateVersion(version);
    }
    handleCloseUpdateModal();
  }, [handleCloseUpdateModal, updateModalState.update?.version]);

  const handleInstallUpdateNow = useCallback(async () => {
    if (!window.electronAPI?.installUpdate) return;

    const result = await window.electronAPI.installUpdate();
    if (!result?.success) {
      setUpdateModalState((current) => ({
        ...current,
        status: 'error',
        error: result?.error ?? 'The update could not be installed. Please try again later.',
      }));
    }
  }, []);

  useEffect(() => {
    setSearchInputValue(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      if (searchInputValue !== searchQuery) {
        startTransition(() => {
          setSearchQuery(searchInputValue);
        });
      }
    }, 120);

    return () => window.clearTimeout(timeoutId);
  }, [searchInputValue, searchQuery, setSearchQuery]);

  useEffect(() => {
    if (previousSearchQueryRef.current !== searchQuery) {
      resetLibraryGridScrollPosition();
      setCurrentPage(1);
      if (pendingSearchFlowIdRef.current) {
        markPerformanceFlow(pendingSearchFlowIdRef.current, 'store-commit', {
          query: searchQuery,
          resultCount: safeFilteredImages.length,
        });
        finishPerformanceFlowAfterNextPaint(
          pendingSearchFlowIdRef.current,
          {
            query: searchQuery,
            resultCount: safeFilteredImages.length,
          },
          2
        );
        pendingSearchFlowIdRef.current = null;
      }
      previousSearchQueryRef.current = searchQuery;
    }
  }, [resetLibraryGridScrollPosition, safeFilteredImages.length, searchQuery]);

  // Reset page if current page exceeds available pages after filtering
  useEffect(() => {
    const totalPages = Math.ceil(safeFilteredImages.length / itemsPerPage);
    if (currentPage > totalPages && totalPages > 0) {
      resetLibraryGridScrollPosition();
      setCurrentPage(1);
    }
  }, [safeFilteredImages.length, itemsPerPage, currentPage, resetLibraryGridScrollPosition]);

  // Clean up selectedImage if its directory no longer exists
  useEffect(() => {
    if (selectedImage && !safeDirectories.find(d => d.id === selectedImage.directoryId)) {
      console.warn('Selected image directory no longer exists, clearing selection');
      setSelectedImage(null);
    }
  }, [selectedImage, safeDirectories, setSelectedImage]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(
      SIDEBAR_WIDTH_STORAGE_KEY,
      String(Math.round(preferredSidebarWidth))
    );
  }, [preferredSidebarWidth]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    window.localStorage.setItem(
      RIGHT_SIDEBAR_WIDTH_STORAGE_KEY,
      String(Math.round(preferredRightSidebarWidth))
    );
  }, [preferredRightSidebarWidth]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleResize = () => {
      setViewportWidth(window.innerWidth);
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    if (!sidebarResizeState || typeof window === 'undefined') {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      const deltaX = event.clientX - sidebarResizeState.startX;
      if (sidebarResizeState.side === 'left') {
        const nextWidth = sidebarResizeState.startWidth + deltaX;
        setPreferredSidebarWidth(
          clampSidebarWidth(nextWidth, viewportWidth, mainContentMarginRight)
        );
        return;
      }

      const nextWidth = sidebarResizeState.startWidth - deltaX;
      setPreferredRightSidebarWidth(
        clampRightSidebarWidth(nextWidth, viewportWidth, mainContentMarginLeft)
      );
    };

    const handlePointerUp = () => {
      setSidebarResizeState(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('blur', handlePointerUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('blur', handlePointerUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [mainContentMarginLeft, mainContentMarginRight, sidebarResizeState, viewportWidth]);

  const synchronizeViewerImage = useCallback((imageId: string) => {
    const image = imageLookup.get(imageId) ?? useImageStore.getState().images.find((candidate) => candidate.id === imageId);
    if (!image) return;
    const state = useImageStore.getState();
    if (state.selectedImage?.id !== imageId) {
      suppressSelectedImageModalOpenRef.current = imageId;
    }
    const selection = viewerLibrarySelection(image, viewerDisplayedImagesRef.current);
    if (state.selectedImage === image && state.previewImage === image
      && state.focusedImageIndex === selection.focusedImageIndex) return;
    useImageStore.setState(selection);
  }, [imageLookup]);

  const { requestActivation: handleActivateImageModal, observeActivation: handleObserveImageModalFocus,
    beginOpening: beginViewerOpening, finishOpening: finishViewerOpening,
    finishSessionOpening: finishViewerSessionOpening } = useImageViewerFocus(
    openImageModals, activeImageModalId, setOpenImageModals, setActiveImageModalId, synchronizeViewerImage,
  );

  const reuseImageViewer = useReusableImageViewer(
    reuseImageViewerWindow && resolveViewerHost() === 'detached',
    openImageModals, activeImageModalId, setOpenImageModals, setActiveImageModalId,
    synchronizeViewerImage, handleActivateImageModal,
  );

  const hideTextureMapsInLibrary = libraryView === 'library' && hideAssociatedTextureMaps
    && !searchQuery.trim() && !advancedFilters.mediaTypes?.includes('image')
    && semanticResultGeneration === null && !findSimilarGridFilter;
  const isLibraryNavigationImageVisible = useCallback(
    (imageId: string) => !hideTextureMapsInLibrary || !textureMapIndex.associatedImageIds.has(imageId),
    [hideTextureMapsInLibrary, textureMapIndex],
  );
  const excludeHiddenTextureMaps = useCallback(
    (images: IndexedImage[]) => hideTextureMapsInLibrary
      ? images.filter((image) => isLibraryNavigationImageVisible(image.id))
      : images,
    [hideTextureMapsInLibrary, isLibraryNavigationImageVisible],
  );
  const visibleLibraryNavigationImages = useMemo(
    () => excludeHiddenTextureMaps(safeFilteredImages),
    [excludeHiddenTextureMaps, safeFilteredImages],
  );
  const visibleScopeNavigationImages = useMemo(
    () => safeActiveImageScope ? excludeHiddenTextureMaps(safeActiveImageScope) : null,
    [excludeHiddenTextureMaps, safeActiveImageScope],
  );

  useEffect(() => {
    if (!selectedImage) {
      lastOpenedModalImageIdRef.current = null;
      suppressSelectedImageModalOpenRef.current = null;
      return;
    }

    if (suppressSelectedImageModalOpenRef.current === selectedImage.id) {
      suppressSelectedImageModalOpenRef.current = null;
      lastOpenedModalImageIdRef.current = selectedImage.id;
      return;
    }

    if (lastOpenedModalImageIdRef.current === selectedImage.id) {
      return;
    }
    lastOpenedModalImageIdRef.current = selectedImage.id;

    const navigationSource =
      clusterNavigationContext && clusterNavigationContext.length > 0
        ? clusterNavigationContext
        : visibleScopeNavigationImages ?? visibleLibraryNavigationImages;
    const navigationImageIds = navigationSource.map((image) => image.id);
    const navigationSourceType: OpenImageModalState['navigationSource'] =
      clusterNavigationContext && clusterNavigationContext.length > 0
        ? 'cluster'
        : safeActiveImageScope
          ? 'scope'
          : 'filtered';

    if (reuseImageViewer({ imageId: selectedImage.id, navigationImageIds, navigationSource: navigationSourceType })) return;

    const existingModalForSelectedImage = openImageModals.find((modal) => modal.imageId === selectedImage.id);
    const selectedModalId = existingModalForSelectedImage?.modalId ?? `image-modal-${Date.now()}-${selectedImage.id}`;
    setActiveImageModalId(selectedModalId);
    if (existingModalForSelectedImage) handleActivateImageModal(selectedModalId);
    else if (resolveViewerHost() === 'detached') beginViewerOpening(selectedImage.id);

    setOpenImageModals((current) => {
      const highestZIndex = current.length > 0 ? Math.max(...current.map((modal) => modal.zIndex)) : 59;
      const existingModal = current.find((modal) => modal.imageId === selectedImage.id);

      if (existingModal) {
        const nextZIndex = current.length > 1 ? highestZIndex + 1 : existingModal.zIndex;
        const shouldUpdate =
          existingModal.isMinimized || existingModal.zIndex !== nextZIndex;

        if (!shouldUpdate) {
          return current;
        }

        return current.map((modal) => {
          if (modal.modalId !== existingModal.modalId) {
            return modal;
          }

          return {
            ...modal,
            zIndex: nextZIndex,
            isMinimized: false,
          };
        });
      }

      const navigationSource =
        safeClusterNavigationContext.length > 0
          ? safeClusterNavigationContext
          : visibleScopeNavigationImages ?? visibleLibraryNavigationImages;
      const navigationImageIds = navigationSource.map((image) => image.id);
      const navigationSourceType: OpenImageModalState['navigationSource'] =
        safeClusterNavigationContext.length > 0
          ? 'cluster'
          : safeActiveImageScope
            ? 'scope'
            : 'filtered';

      return [
        ...current,
        {
          sessionId: selectedModalId,
          modalId: selectedModalId,
          imageId: selectedImage.id,
          navigationImageIds,
          navigationSource: navigationSourceType,
          host: resolveViewerHost(),
          nativeStatus: resolveViewerHost() === 'detached' ? 'pending' : undefined,
          zIndex: highestZIndex + 1,
          initialWindowOffset: current.length * 28,
          isMinimized: false,
          diagnosticsFlowId: beginModalOpenFlow(selectedImage.id, 'selected-image'),
        },
      ];
    });
  }, [beginModalOpenFlow, beginViewerOpening, clusterNavigationContext, handleActivateImageModal, openImageModals, resolveViewerHost, reuseImageViewer, safeActiveImageScope, safeClusterNavigationContext, selectedImage, visibleLibraryNavigationImages, visibleScopeNavigationImages]);

  const filteredNavigationImageIds = useMemo(
    () => visibleLibraryNavigationImages.map((image) => image.id),
    [visibleLibraryNavigationImages]
  );
  const filteredNavigationIndexById = useMemo(() => {
    const indexById = new Map<string, number>();
    filteredNavigationImageIds.forEach((imageId, index) => {
      indexById.set(imageId, index);
    });
    return indexById;
  }, [filteredNavigationImageIds]);

  const activeScopeNavigationImageIds = useMemo(
    () => visibleScopeNavigationImages?.map((image) => image.id) ?? null,
    [visibleScopeNavigationImages]
  );
  const activeScopeNavigationIndexById = useMemo(() => {
    if (!activeScopeNavigationImageIds) {
      return null;
    }

    const indexById = new Map<string, number>();
    activeScopeNavigationImageIds.forEach((imageId, index) => {
      indexById.set(imageId, index);
    });
    return indexById;
  }, [activeScopeNavigationImageIds]);

  const getImageByIdFromStore = useCallback((imageId: string) => {
    if (!imageId) {
      return undefined;
    }

    const fastMatch = imageLookup.get(imageId);
    if (fastMatch) {
      return fastMatch;
    }

    return useImageStore.getState().images.find((image) => image.id === imageId);
  }, [imageLookup]);

  const resolveModalNavigationImageIds = useCallback((modal: OpenImageModalState) => {
    if (modal.navigationSource === 'filtered') {
      return filteredNavigationImageIds;
    }

    if (modal.navigationSource === 'scope') {
      return activeScopeNavigationImageIds ?? modal.navigationImageIds.filter((imageId) =>
        imageLookup.has(imageId) && isLibraryNavigationImageVisible(imageId)
      );
    }

    if (modal.navigationSource === 'slideshow') {
      return modal.navigationImageIds.filter((imageId) => Boolean(getImageByIdFromStore(imageId)));
    }

    if (modal.navigationSource === 'comfyui') {
      return modal.navigationImageIds.filter((imageId) => Boolean(getImageByIdFromStore(imageId)));
    }

    if (modal.navigationSource === 'find-similar' || modal.navigationSource === 'canvas' || modal.navigationSource === 'related-images') {
      return modal.navigationImageIds.filter((imageId) => Boolean(getImageByIdFromStore(imageId)));
    }

    return modal.navigationImageIds.filter((imageId) => imageLookup.has(imageId));
  }, [activeScopeNavigationImageIds, filteredNavigationImageIds, getImageByIdFromStore, imageLookup, isLibraryNavigationImageVisible]);

  const resolveModalNavigationIndex = useCallback((
    modal: OpenImageModalState,
    navigationImageIds: string[]
  ) => {
    if (modal.navigationSource === 'filtered') {
      return filteredNavigationIndexById.get(modal.imageId) ?? -1;
    }

    if (modal.navigationSource === 'scope' && activeScopeNavigationIndexById) {
      return activeScopeNavigationIndexById.get(modal.imageId) ?? -1;
    }

    return navigationImageIds.findIndex((imageId) => imageId === modal.imageId);
  }, [activeScopeNavigationIndexById, filteredNavigationIndexById]);

  const resolveModalNavigationImages = useCallback((modal: OpenImageModalState) => {
    return resolveModalNavigationImageIds(modal)
      .map((imageId) => getImageByIdFromStore(imageId))
      .filter((candidate): candidate is IndexedImage => Boolean(candidate));
  }, [getImageByIdFromStore, resolveModalNavigationImageIds]);

  useEffect(() => {
    if (openImageModals.length === 0) {
      return;
    }

    setOpenImageModals((current) => {
      let changed = false;
      const next = current.flatMap((modal) => {
        const image = getImageByIdFromStore(modal.imageId);
        const directoryExists = image ? safeDirectories.some((directory) => directory.id === image.directoryId) : false;

        if (!image || !directoryExists) {
          changed = true;
          return [];
        }

        if (modal.navigationSource === 'filtered') {
          return [modal];
        }

        if (modal.navigationSource === 'scope' && activeScopeNavigationImageIds === null) {
          return [modal];
        }

        const navigationImageIds = resolveModalNavigationImageIds(modal);
        if (navigationImageIds.length !== modal.navigationImageIds.length) {
          changed = true;
          return [{ ...modal, navigationImageIds }];
        }

        return [modal];
      });

      return changed ? next : current;
    });
  }, [activeScopeNavigationImageIds, getImageByIdFromStore, resolveModalNavigationImageIds, safeDirectories]);

  useEffect(() => {
    const selectedImageId = useImageStore.getState().selectedImage?.id ?? null;
    // Detached sessions follow explicit focus/navigation, never a z-order guess.
    // In particular, closing one must not select a different native window.
    if (openImageModals.some((modal) => modal.host === 'detached'
      && (modal.modalId === activeImageModalId || activeImageModalId === null))) return;
    const nextActiveModal = [...openImageModals]
      .filter((modal) => !modal.isMinimized && modal.host === 'inline')
      .sort((left, right) => right.zIndex - left.zIndex)[0];
    const nextActiveModalId = nextActiveModal?.modalId ?? null;
    const currentActiveModal = activeImageModalId
      ? openImageModals.find((modal) => modal.modalId === activeImageModalId && !modal.isMinimized)
      : null;

    if (selectedImageId && nextActiveModalId !== activeImageModalId) {
      setActiveImageModalId(nextActiveModalId);
      return;
    }

    if (activeImageModalId && !currentActiveModal) {
      setActiveImageModalId(nextActiveModalId);
      return;
    }

    if (currentActiveModal) {
      const nextActiveImage = getImageByIdFromStore(currentActiveModal.imageId);
      if (nextActiveImage && selectedImageId !== nextActiveImage.id) {
        suppressSelectedImageModalOpenRef.current = nextActiveImage.id;
        setSelectedImage(nextActiveImage);
      }
    } else {
      if (selectedImageId !== null) {
        setSelectedImage(null);
      }
      if (openImageModals.length === 0 && useImageStore.getState().clusterNavigationContext !== null) {
        setClusterNavigationContext(null);
      }
    }
  }, [activeImageModalId, getImageByIdFromStore, openImageModals, setClusterNavigationContext, setSelectedImage]);

  // --- Memoized Callbacks for UI ---
  const handleImageDeleted = useCallback((imageId: string) => {
    const navigationUpdates = new Map(openImageModals.map((modal) => [
      modal.modalId,
      resolveNavigationAfterDeletion(
        resolveModalNavigationImageIds(modal),
        imageId,
        modal.navigationImageIds.filter((navigationImageId) => getImageByIdFromStore(navigationImageId)),
      ),
    ]));
    const replacementModal = openImageModals.find((modal) =>
      modal.imageId === imageId && modal.modalId === activeImageModalId
    ) ?? openImageModals.find((modal) => modal.imageId === imageId);
    const replacementId = replacementModal
      ? navigationUpdates.get(replacementModal.modalId)?.nextImageId ?? null
      : null;
    const replacementImage = replacementId ? getImageByIdFromStore(replacementId) ?? null : null;

    // Keep detached sessions alive while deleting their current image. If the
    // store removes it first, reconciliation briefly sees no image for the
    // session, closes the native window, then opens it again on the next item.
    flushSync(() => {
      setOpenImageModals((current) => {
        return current.flatMap((modal) => {
          const update = navigationUpdates.get(modal.modalId)
            ?? resolveNavigationAfterDeletion(modal.navigationImageIds, imageId);
          if (modal.imageId === imageId) {
            return update.nextImageId
              ? [{ ...modal, imageId: update.nextImageId, navigationImageIds: update.navigationImageIds }]
              : [];
          }
          return [{ ...modal, navigationImageIds: update.navigationImageIds }];
        });
      });
      if (useImageStore.getState().selectedImage?.id === imageId) {
        setSelectedImage(replacementImage);
      }
    });
    removeImage(imageId);
  }, [activeImageModalId, getImageByIdFromStore, openImageModals, removeImage, resolveModalNavigationImageIds, setSelectedImage]);

  const handleImageRenamed = useCallback((oldImageId: string, newImageId: string) => {
    if (oldImageId === newImageId) {
      return;
    }

    setRelatedImages((current) => {
      if (!current?.imageIds.has(oldImageId)) return current;
      const imageIds = new Set(current.imageIds);
      imageIds.delete(oldImageId);
      imageIds.add(newImageId);
      return { ...current, imageIds };
    });

    setOpenImageModals((current) =>
      current.map((modal) => ({
        ...modal,
        imageId: modal.imageId === oldImageId ? newImageId : modal.imageId,
        navigationImageIds: modal.navigationImageIds.map((id) => id === oldImageId ? newImageId : id),
      }))
    );
  }, []);

  const handleMinimizeImageModal = useCallback((modalId: string) => {
    setOpenImageModals((current) => {
      const target = current.find((modal) => modal.modalId === modalId);
      // Native minimize events can arrive for a window we already consider
      // minimized; returning the same array keeps the sync effect quiet.
      if (!target || target.isMinimized) {
        return current;
      }

      return current.map((modal) =>
        modal.modalId === modalId
          ? { ...modal, isMinimized: true, nativeStatus: modal.host === 'detached' ? 'minimized' : modal.nativeStatus }
          : modal
      );
    });
  }, []);

  const handleImageModalWindowStateChange = useCallback((
    modalId: string,
    windowState: ImageModalWindowState
  ) => {
    setOpenImageModals((current) => {
      const targetIndex = current.findIndex((modal) => modal.modalId === modalId);
      if (targetIndex === -1) {
        return current;
      }

      const targetModal = current[targetIndex];
      const currentWindowState = targetModal.windowState;
      if (
        currentWindowState &&
        currentWindowState.x === windowState.x &&
        currentWindowState.y === windowState.y &&
        currentWindowState.width === windowState.width &&
        currentWindowState.height === windowState.height
      ) {
        return current;
      }

      const next = [...current];
      next[targetIndex] = { ...targetModal, windowState };
      return next;
    });
  }, []);

  const handleDeactivateImageModal = useCallback(() => {
    setActiveImageModalId(null);
    if (useImageStore.getState().selectedImage !== null) {
      setSelectedImage(null);
    }
  }, [setSelectedImage]);

  const handleCloseImageModal = useCallback((modalId: string, imageId: string) => {
    finishViewerOpening(imageId);
    openImageModalsRef.current = openImageModalsRef.current.filter((modal) => modal.modalId !== modalId);
    if (activeImageModalIdRef.current === modalId) activeImageModalIdRef.current = null;
    setOpenImageModals((current) => current.filter((modal) => modal.modalId !== modalId));
    setActiveImageModalId((current) => current === modalId ? null : current);

    if (useImageStore.getState().selectedImage?.id === imageId) {
      setSelectedImage(null);
    }
  }, [finishViewerOpening, setSelectedImage]);

  const handleCloseImageModalFromFooter = useCallback((modalId: string) => {
    const targetModal = openImageModalsRef.current.find((modal) => modal.modalId === modalId);
    if (!targetModal) {
      return;
    }

    // Detached sessions are closed by pruning them from state: the reconciliation
    // pass then closes the OS window. Firing the IPC and waiting for the `closed`
    // event instead would strand the footer entry whenever the window is not
    // registered yet (or already gone without the event reaching us).
    handleCloseImageModal(targetModal.modalId, targetModal.imageId);
  }, [handleCloseImageModal, openImageModals]);

  const handleSlideshowStartAcknowledged = useCallback((modalId: string) => {
    setOpenImageModals((current) =>
      current.map((modal) =>
        modal.modalId === modalId ? { ...modal, startSlideshow: false } : modal
      )
    );
  }, []);

  const handleImageModalNavigate = useCallback((
    modalId: string,
    target: 'next' | 'previous' | 'random' | number,
    options?: { wrap?: boolean }
  ) => {
    const targetModal = openImageModalsRef.current.find((modal) => modal.modalId === modalId);
    if (!targetModal) {
      return;
    }

    const availableImageIds = resolveModalNavigationImageIds(targetModal);
    const currentIndex = resolveModalNavigationIndex(targetModal, availableImageIds);

    if (currentIndex === -1) {
      return;
    }

    const resolveNextIndex = () => {
      const total = availableImageIds.length;

      if (typeof target === 'number') {
        return Number.isInteger(target) ? target : -1;
      }

      if (target === 'random') {
        if (total <= 1) {
          return -1;
        }

        // Draw from the other entries only, so shuffle never replays the current item.
        const offset = 1 + Math.floor(Math.random() * (total - 1));
        return (currentIndex + offset) % total;
      }

      const step = target === 'next' ? 1 : -1;
      const rawIndex = currentIndex + step;

      if (options?.wrap && total > 0) {
        return (rawIndex + total) % total;
      }

      return rawIndex;
    };

    const nextIndex = resolveNextIndex();
    const nextImageId = nextIndex >= 0 ? availableImageIds[nextIndex] : undefined;

    if (!nextImageId) {
      return;
    }

    openImageModalsRef.current = openImageModalsRef.current.map((modal) =>
      modal.modalId === modalId ? { ...modal, imageId: nextImageId } : modal);
    setOpenImageModals((current) =>
      current.map((modal) =>
        modal.modalId === modalId ? { ...modal, imageId: nextImageId } : modal
      )
    );

    activeImageModalIdRef.current = modalId;
    setActiveImageModalId(modalId);
    synchronizeViewerImage(nextImageId);
  }, [resolveModalNavigationImageIds, resolveModalNavigationIndex, synchronizeViewerImage]);

  const handleOpenImageModalInBackground = useCallback((
    image: IndexedImage,
    navigationImageOverride?: IndexedImage[],
    navigationSourceOverride?: OpenImageModalState['navigationSource']
  ) => {
    const hasNavigationOverride = Boolean(navigationImageOverride?.length);
    const navigationSource = hasNavigationOverride
      ? navigationImageOverride!
      : safeClusterNavigationContext.length > 0
        ? safeClusterNavigationContext
        : visibleScopeNavigationImages ?? visibleLibraryNavigationImages;
    const navigationImageIds = navigationSource.map((entry) => entry.id);
    const navigationSourceType: OpenImageModalState['navigationSource'] =
      navigationSourceOverride ?? (
        safeClusterNavigationContext.length > 0
          ? 'cluster'
          : safeActiveImageScope
            ? 'scope'
            : 'filtered'
      );

    if (reuseImageViewer({ imageId: image.id, navigationImageIds, navigationSource: navigationSourceType, isMinimized: true })) return;

    setOpenImageModals((current) => {
      const highestZIndex = current.length > 0 ? Math.max(...current.map((modal) => modal.zIndex)) : 59;
      const nextZIndex = highestZIndex + 1;
      const existingModal = current.find((modal) => modal.imageId === image.id);

      if (existingModal) {
        return current.map((modal) => {
          if (modal.modalId !== existingModal.modalId) {
            return modal;
          }

          return {
            ...modal,
            navigationImageIds,
            navigationSource: navigationSourceType,
            zIndex: nextZIndex,
            isMinimized: true,
          };
        });
      }

      const modalId = `image-modal-${Date.now()}-${image.id}`;
      const host = resolveViewerHost();
      return [
        ...current,
        {
          sessionId: modalId,
          modalId,
          imageId: image.id,
          navigationImageIds,
          navigationSource: navigationSourceType,
          host,
          nativeStatus: host === 'detached' ? 'minimized' : undefined,
          zIndex: nextZIndex,
          initialWindowOffset: current.length * 28,
          isMinimized: true,
          diagnosticsFlowId: beginModalOpenFlow(image.id, 'background'),
        },
      ];
    });
  }, [beginModalOpenFlow, resolveViewerHost, reuseImageViewer, safeActiveImageScope, safeClusterNavigationContext, visibleLibraryNavigationImages, visibleScopeNavigationImages]);

  const handleOpenImageModalFromGeneratedOutput = useCallback((imageId: string) => {
    const image = getImageByIdFromStore(imageId);
    if (!image) {
      return;
    }

    const navigationSource = visibleScopeNavigationImages ?? visibleLibraryNavigationImages;
    const navigationImageIds = navigationSource.map((entry) => entry.id);
    if (reuseImageViewer({ imageId: image.id, navigationImageIds, navigationSource: safeActiveImageScope ? 'scope' : 'filtered' })) {
      setGeneratedOutputPreview(null);
      return;
    }
    const modalId = `image-modal-${Date.now()}-${image.id}`;
    const existingModalForImage = openImageModals.find((modal) => modal.imageId === image.id);
    const activeModalId = existingModalForImage?.modalId ?? modalId;

    setOpenImageModals((current) => {
      const highestZIndex = current.length > 0 ? Math.max(...current.map((modal) => modal.zIndex)) : 59;
      const nextZIndex = highestZIndex + 1;
      const existingModal = current.find((modal) => modal.imageId === image.id);

      if (existingModal) {
        return current.map((modal) =>
          modal.modalId === existingModal.modalId
            ? {
                ...modal,
                navigationImageIds,
                navigationSource: safeActiveImageScope ? 'scope' : 'filtered',
                zIndex: nextZIndex,
                isMinimized: false,
              }
            : modal
        );
      }

      return [
        ...current,
        {
          sessionId: modalId,
          modalId,
          imageId: image.id,
          navigationImageIds,
          navigationSource: safeActiveImageScope ? 'scope' : 'filtered',
          host: resolveViewerHost(),
          nativeStatus: resolveViewerHost() === 'detached' ? 'pending' : undefined,
          zIndex: nextZIndex,
          initialWindowOffset: current.length * 28,
          isMinimized: false,
          diagnosticsFlowId: beginModalOpenFlow(image.id, 'generated-output'),
        },
      ];
    });

    setActiveImageModalId(activeModalId);
    setSelectedImage(image);
    const openingHost = existingModalForImage?.host ?? resolveViewerHost();
    if (libraryView === 'comfyui' && openingHost === 'inline') {
      setLibraryView('library');
    }
    setGeneratedOutputPreview(null);
  }, [beginModalOpenFlow, getImageByIdFromStore, libraryView, openImageModals, resolveViewerHost, reuseImageViewer, safeActiveImageScope, setSelectedImage, visibleLibraryNavigationImages, visibleScopeNavigationImages]);

  const resolveGeneratedOutputImageId = useCallback((output: GeneratedQueueOutput): string | undefined => {
    if (output.imageId && getImageByIdFromStore(output.imageId)) {
      return output.imageId;
    }

    if (!output.relativePath) {
      return undefined;
    }

    const normalizeRelativePath = (value: string) => value.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
    const targetRelativePath = normalizeRelativePath(output.relativePath);
    const matchedIds = new Set<string>();

    for (const candidate of [...images, ...filteredImages]) {
      const candidateRelativePath = normalizeRelativePath(candidate.id.split('::').slice(1).join('::') || candidate.name);
      if (candidateRelativePath === targetRelativePath) {
        matchedIds.add(candidate.id);
      }
    }

    return matchedIds.size === 1 ? Array.from(matchedIds)[0] : undefined;
  }, [filteredImages, getImageByIdFromStore, images]);

  const enrichGeneratedOutputs = useCallback((outputs: GeneratedQueueOutput[]): GeneratedQueueOutput[] =>
    outputs.map((output) => ({
      ...output,
      imageId: resolveGeneratedOutputImageId(output),
    })),
  [resolveGeneratedOutputImageId]);

  const handleGridImageClick = useCallback((image: IndexedImage, event: React.MouseEvent, imagesInView?: IndexedImage[]) => {
    if (event.button === 1) {
      event.preventDefault();
      handleOpenImageModalInBackground(image);
      return;
    }

    const existing = openImageModals.find((modal) => modal.imageId === image.id);
    if (existing && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      handleActivateImageModal(existing.modalId);
      return;
    }
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && resolveViewerHost() === 'detached') {
      beginViewerOpening(image.id);
    }
    handleImageSelection(image, event, imagesInView);
  }, [beginViewerOpening, handleActivateImageModal, handleImageSelection, handleOpenImageModalInBackground, openImageModals, resolveViewerHost]);

  useEffect(() => {
    setModelImageOpener((imageId) => {
      const image = useImageStore.getState().images.find((entry) => entry.id === imageId);
      if (!image) return;
      const existing = openImageModals.find((modal) => modal.imageId === imageId);
      if (existing) handleActivateImageModal(existing.modalId);
      else {
        const modalId = `model-example-${Date.now()}-${imageId}`;
        const host = resolveViewerHost();
        if (host === 'detached') beginViewerOpening(imageId);
        setOpenImageModals((current) => [...current, {
          sessionId: modalId, modalId, imageId, navigationImageIds: [imageId], navigationSource: 'filtered',
          host, nativeStatus: host === 'detached' ? 'pending' : undefined,
          zIndex: Math.max(59, ...current.map((modal) => modal.zIndex)) + 1,
          initialWindowOffset: current.length * 28, isMinimized: false,
          diagnosticsFlowId: beginModalOpenFlow(imageId, 'model-example'),
        }]);
        setActiveImageModalId(modalId);
        setSelectedImage(image);
      }
    });
  }, [openImageModals, handleActivateImageModal, resolveViewerHost, beginViewerOpening, beginModalOpenFlow, setSelectedImage]);

  const openBatchExportModal = useCallback((request: BatchExportRequestState | null = null) => {
    const isSingleImageExportRequest = (request?.imageIds?.length ?? 0) === 1;

    if (!isSingleImageExportRequest && !canUseBatchExport) {
      showProModal('batch_export');
      return;
    }

    setBatchExportRequest(request);
    setIsBatchExportModalOpen(true);
  }, [canUseBatchExport, showProModal]);

  const handleOpenBatchExport = useCallback(() => {
    openBatchExportModal();
  }, [openBatchExportModal]);

  const handleOpenComfyUIWorkspace = useCallback((image?: IndexedImage | null) => {
    setComfyUIWorkspaceWorkflowLoadRequest(null);
    if (image) setComfyUIWorkspaceImageId(image.id);
    setLibraryView('comfyui');
  }, []);

  const handleOpenImageEditor = useCallback((image: IndexedImage, navigationImages?: IndexedImage[]) => {
    if (!canEditRasterFile(image.name)) return;
    if (!canUseImageEditor) {
      showProModal('image_editor');
      return;
    }

    const navigationImageIds = navigationImages && navigationImages.length > 0
      ? navigationImages.map((item) => item.id)
      : [image.id];
    setEditorImageId(image.id);
    setEditorNavigationImageIds(navigationImageIds);
    suppressSelectedImageModalOpenRef.current = image.id;
    setSelectedImage(image);
    setLibraryView('editor');
  }, [canUseImageEditor, setSelectedImage, showProModal]);

  const handleOpenImageEditorFromImageModal = useCallback((
    modalId: string,
    image: IndexedImage,
    navigationImages?: IndexedImage[],
  ) => {
    handleOpenImageEditor(image, navigationImages);
    setOpenImageModals((current) => current.filter((modal) => modal.modalId !== modalId));
    setActiveImageModalId((current) => (current === modalId ? null : current));
  }, [handleOpenImageEditor]);

  const openComfyUIWorkflowInWorkspace = useCallback((image: IndexedImage) => {
    setComfyUIWorkspaceImageId(image.id);
    setComfyUIWorkspaceWorkflowLoadRequest({
      id: Date.now(),
      imageId: image.id,
      title: image.name,
      preferNewTab: true,
    });
    setLibraryView('comfyui');
  }, []);

  const handleOpenComfyUIWorkflowFromImageModal = useCallback((
    modalId: string,
    image: IndexedImage,
  ) => {
    openComfyUIWorkflowInWorkspace(image);
    suppressSelectedImageModalOpenRef.current = image.id;
    setSelectedImage(image);
    setOpenImageModals((current) => current.filter((modal) => modal.modalId !== modalId));
    setActiveImageModalId((current) => (current === modalId ? null : current));
  }, [openComfyUIWorkflowInWorkspace, setSelectedImage]);

  useEffect(() => {
    if (libraryView !== 'comfyui') {
      return;
    }

    setOpenImageModals((current) => {
      let changed = false;
      const next = current.map((modal) => {
        // Detached viewers are independent OS windows: they do not overlap the
        // workspace, so switching views must leave them alone.
        if (modal.isMinimized || modal.host === 'detached') {
          return modal;
        }

        changed = true;
        return { ...modal, isMinimized: true };
      });

      return changed ? next : current;
    });
  }, [libraryView]);

  useEffect(() => {
    if (libraryView !== 'editor') {
      return;
    }

    setOpenImageModals((current) => {
      let changed = false;
      const next = current.map((modal) => {
        // See the ComfyUI branch above: detached viewers are not part of the
        // workspace layout and must keep their OS window state.
        if (modal.isMinimized || modal.host === 'detached') {
          return modal;
        }
        changed = true;
        return { ...modal, isMinimized: true };
      });
      return changed ? next : current;
    });
  }, [libraryView]);

  const handleCloseBatchExport = useCallback(() => {
    setIsBatchExportModalOpen(false);
    setBatchExportRequest(null);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleOpenBatchExportEvent = (event: Event) => {
      const customEvent = event as CustomEvent<BatchExportRequestState | undefined>;
      openBatchExportModal(customEvent.detail ?? null);
    };

    window.addEventListener(OPEN_BATCH_EXPORT_EVENT, handleOpenBatchExportEvent as EventListener);

    return () => {
      window.removeEventListener(OPEN_BATCH_EXPORT_EVENT, handleOpenBatchExportEvent as EventListener);
    };
  }, [openBatchExportModal]);

  const activeCollection = useMemo(
    () => safeCollections.find((collection) => collection.id === activeCollectionId) ?? null,
    [activeCollectionId, safeCollections],
  );

  const collectionTotalImages = useMemo(() => {
    if (!activeCollection) {
      return [];
    }

    return getResolvedCollectionImages(activeCollection.id);
  }, [activeCollection, getResolvedCollectionImages, safeImages]);

  const collectionFilteredImages = useMemo(() => {
    if (!activeCollection) {
      return [];
    }

    return getResolvedFilteredCollectionImages(activeCollection.id);
  }, [activeCollection, getResolvedFilteredCollectionImages, safeFilteredImages]);

  // Optimization: use memoized Set directly over for loop rather than map().filter()
  // Impact: Avoids multiple O(N) allocations for arrays during directory count calculation on each collection view render
  const collectionFilteredDirectoryCount = useMemo(() => {
    const dirSet = new Set<string>();
    for (let i = 0; i < collectionFilteredImages.length; i++) {
      const dirId = collectionFilteredImages[i].directoryId;
      if (dirId) {
        dirSet.add(dirId);
      }
    }
    return dirSet.size;
  }, [collectionFilteredImages]);

  const findSimilarIdSet = useMemo(
    () => (findSimilarGridFilter ? new Set(findSimilarGridFilter.imageIds) : null),
    [findSimilarGridFilter],
  );

  // ComfyUI workflow-node filter (OR), applied as a post-filter on the filtered library.
  const nodeFilteredImages = useMemo(
    () => (selectedNodes.length > 0 ? filterImagesByWorkflowNodes(safeFilteredImages, selectedNodes) : safeFilteredImages),
    [safeFilteredImages, selectedNodes],
  );

  // Deferred: buildWorkflowNodeCatalog scans every image's workflowNodes and is
  // only used to populate the node-filter dropdown, not the displayed grid, so
  // it's safe to lag a render or two behind rapid library changes (auto-watch
  // adds, bulk deletes) instead of recomputing synchronously on every one.
  const deferredSafeImages = useDeferredValue(safeImages);
  const availableNodeCatalog = useMemo(() => buildWorkflowNodeCatalog(deferredSafeImages), [deferredSafeImages]);
  const availableNodes = useMemo(() => availableNodeCatalog.map((node) => node.name), [availableNodeCatalog]);
  const nodeFacetCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const node of availableNodeCatalog) {
      map.set(node.name, node.count);
    }
    return map;
  }, [availableNodeCatalog]);

  // Resolve the active scope (model/cluster/collection) to the set of image IDs it targets.
  const scopedImageIds = useMemo(() => {
    const resolved = resolveScopeImageIds(activeImageScope, { images: safeImages, clusters, collections });
    return resolved ? resolved.ids : null;
  }, [activeImageScope, safeImages, clusters, collections]);

  // Displayed base: node filter, then scope. Find Similar layers on top so it always applies
  // within an active scope instead of replacing it. Filters remain cumulative.
  const scopedBaseImages = useMemo(
    () => (activeImageScope && scopedImageIds
      ? nodeFilteredImages.filter((image) => scopedImageIds.has(image.id))
      : nodeFilteredImages),
    [activeImageScope, scopedImageIds, nodeFilteredImages],
  );

  // Memoized so the grid (and paginatedImages / libraryGridSignature / currentImageGroups) get a
  // stable array identity and don't re-render on every unrelated App render while a scope is active.
  const baseDisplayImages = useMemo(
    () =>
      // Collections still owns its in-view display during coexistence (removed in a later phase).
      libraryView === 'collections'
        ? collectionFilteredImages
        : libraryView === 'library' && findSimilarIdSet
        ? scopedBaseImages.filter((image) => findSimilarIdSet.has(image.id))
        : scopedBaseImages,
    [libraryView, collectionFilteredImages, findSimilarIdSet, scopedBaseImages],
  );
  const browseImages = useMemo(
    () => excludeHiddenTextureMaps(baseDisplayImages),
    [baseDisplayImages, excludeHiddenTextureMaps],
  );
  const displayImages = useMemo(() => {
    if (!relatedImages) return browseImages;
    return safeImages.filter((image) => relatedImages.imageIds.has(image.id))
      .sort((a, b) => b.lastModified - a.lastModified);
  }, [browseImages, relatedImages, safeImages]);
  const textureFilteredSelectionScope = !relatedImages && browseImages !== baseDisplayImages ? browseImages : undefined;
  textureFilteredSelectionScopeRef.current = textureFilteredSelectionScope;
  const relatedTotalPages = itemsPerPage === -1 ? 1 : Math.ceil(displayImages.length / itemsPerPage);
  const galleryPage = relatedImages ? Math.min(relatedPage, Math.max(1, relatedTotalPages)) : currentPage;
  const comfyUIWorkspaceSourceImages = comfyUIWorkspaceApplyLibraryFilters ? displayImages : safeImages;

  const libraryGridSignature = useMemo(() => {
    // Reset for navigation/filter changes, not for background image arrivals.
    return [
      safeDirectories.map((directory) => `${directory.id}:${directory.visible !== false}`).join('\u001f'),
      Array.from(selectedFolders).sort().join('\u001f'),
      Array.from(excludedFolders).sort().join('\u001f'),
      includeSubfolders,
      JSON.stringify(activeImageScope),
      selectedNodes.join('\u001f'),
      findSimilarGridFilter?.imageIds.join('\u001f') ?? '',
      semanticResultGeneration,
      searchQuery,
      selectedModels.join('\u001f'),
      excludedModels.join('\u001f'),
      selectedLoras.join('\u001f'),
      excludedLoras.join('\u001f'),
      selectedSamplers.join('\u001f'),
      excludedSamplers.join('\u001f'),
      selectedSchedulers.join('\u001f'),
      excludedSchedulers.join('\u001f'),
      selectedGenerators.join('\u001f'),
      excludedGenerators.join('\u001f'),
      selectedGpuDevices.join('\u001f'),
      excludedGpuDevices.join('\u001f'),
      selectedTags.join('\u001f'),
      excludedTags.join('\u001f'),
      selectedTagsMatchMode,
      selectedAutoTags.join('\u001f'),
      excludedAutoTags.join('\u001f'),
      favoriteFilterMode,
      selectedRatings.join('\u001f'),
      JSON.stringify(advancedFilters),
      sortOrder,
      randomSeed,
      groupBy,
    ].join('\u001e');
  }, [
    activeImageScope,
    advancedFilters,
    excludedFolders,
    excludedAutoTags,
    excludedGenerators,
    excludedGpuDevices,
    excludedLoras,
    excludedModels,
    excludedSamplers,
    excludedSchedulers,
    excludedTags,
    favoriteFilterMode,
    findSimilarGridFilter,
    groupBy,
    includeSubfolders,
    randomSeed,
    safeDirectories,
    searchQuery,
    semanticResultGeneration,
    selectedFolders,
    selectedNodes,
    selectedAutoTags,
    selectedGenerators,
    selectedGpuDevices,
    selectedLoras,
    selectedModels,
    selectedRatings,
    selectedSamplers,
    selectedSchedulers,
    selectedTags,
    selectedTagsMatchMode,
    sortOrder,
  ]);

  const collectionsGridSignature = useMemo(() => {
    const firstImageId = collectionFilteredImages[0]?.id ?? '';
    const lastImageId = collectionFilteredImages[collectionFilteredImages.length - 1]?.id ?? '';

    return [
      activeCollectionId ?? '',
      collectionFilteredImages.length,
      firstImageId,
      lastImageId,
      searchQuery,
      selectedModels.join('\u001f'),
      excludedModels.join('\u001f'),
      selectedLoras.join('\u001f'),
      excludedLoras.join('\u001f'),
      selectedSamplers.join('\u001f'),
      excludedSamplers.join('\u001f'),
      selectedSchedulers.join('\u001f'),
      excludedSchedulers.join('\u001f'),
      selectedGenerators.join('\u001f'),
      excludedGenerators.join('\u001f'),
      selectedGpuDevices.join('\u001f'),
      excludedGpuDevices.join('\u001f'),
      selectedTags.join('\u001f'),
      excludedTags.join('\u001f'),
      selectedTagsMatchMode,
      selectedAutoTags.join('\u001f'),
      excludedAutoTags.join('\u001f'),
      favoriteFilterMode,
      selectedRatings.join('\u001f'),
      JSON.stringify(advancedFilters),
      sortOrder,
      randomSeed,
      groupBy,
    ].join('\u001e');
  }, [
    activeCollectionId,
    advancedFilters,
    collectionFilteredImages,
    excludedAutoTags,
    excludedGenerators,
    excludedGpuDevices,
    excludedLoras,
    excludedModels,
    excludedSamplers,
    excludedSchedulers,
    excludedTags,
    favoriteFilterMode,
    groupBy,
    randomSeed,
    searchQuery,
    selectedAutoTags,
    selectedGenerators,
    selectedGpuDevices,
    selectedLoras,
    selectedModels,
    selectedRatings,
    selectedSamplers,
    selectedSchedulers,
    selectedTags,
    selectedTagsMatchMode,
    sortOrder,
  ]);

  useEffect(() => {
    if (previousLibraryGridSignatureRef.current === null) {
      previousLibraryGridSignatureRef.current = libraryGridSignature;
      return;
    }

    if (previousLibraryGridSignatureRef.current !== libraryGridSignature) {
      resetLibraryGridScrollPosition();
      previousLibraryGridSignatureRef.current = libraryGridSignature;
    }
  }, [libraryGridSignature, resetLibraryGridScrollPosition]);

  useEffect(() => {
    if (previousCollectionsGridSignatureRef.current === null) {
      previousCollectionsGridSignatureRef.current = collectionsGridSignature;
      return;
    }

    if (previousCollectionsGridSignatureRef.current !== collectionsGridSignature) {
      resetCollectionsGridScrollPosition();
      previousCollectionsGridSignatureRef.current = collectionsGridSignature;
    }
  }, [collectionsGridSignature, resetCollectionsGridScrollPosition]);

  useEffect(() => {
    if (libraryView !== 'comfyui') {
      return;
    }

    setComfyUIWorkspaceImageId(current => {
      if (current && imageLookup.has(current)) return current;
      const preferredImage =
        (previewImage && imageLookup.get(previewImage.id)) ||
        (selectedImage && imageLookup.get(selectedImage.id)) ||
        comfyUIWorkspaceSourceImages[0];
      return preferredImage?.id ?? null;
    });
  }, [comfyUIWorkspaceSourceImages, imageLookup, libraryView, previewImage, selectedImage]);

  const editorImage = editorImageId ? imageLookup.get(editorImageId) ?? null : null;
  const editorNavigationImages = useMemo(() => {
    if (editorNavigationImageIds && editorNavigationImageIds.length > 0) {
      return editorNavigationImageIds
        .map((imageId) => imageLookup.get(imageId))
        .filter((image): image is IndexedImage => Boolean(image));
    }
    return editorImage ? [editorImage] : [];
  }, [editorImage, editorNavigationImageIds, imageLookup]);
  const editorDirectoryPath = editorImage
    ? directoryPathById.get(editorImage.directoryId || '') ?? undefined
    : undefined;
  const editorOpenCandidate = useMemo(() => {
    if (previewImage) {
      return previewImage;
    }
    if (selectedImage) {
      return selectedImage;
    }
    const firstSelectedId = Array.from(safeSelectedImages)[0];
    return firstSelectedId ? imageLookup.get(firstSelectedId) ?? null : null;
  }, [imageLookup, previewImage, safeSelectedImages, selectedImage]);

  const openFindSimilar = useCallback((
    sourceImage: IndexedImage,
    currentViewImages?: IndexedImage[],
    initialCriteria?: Partial<SimilarSearchCriteria>,
  ) => {
    setFindSimilarState({
      sourceImage,
      currentViewImages: (currentViewImages && currentViewImages.length > 0 ? currentViewImages : safeFilteredImages)
        .filter((image) => Boolean(image)),
      initialCriteria,
    });
  }, [safeFilteredImages]);

  const closeFindSimilar = useCallback(() => {
    setFindSimilarState(null);
  }, []);

  const handleApplyFindSimilarGridFilter = useCallback((images: IndexedImage[]) => {
    const sourceImage = findSimilarState?.sourceImage;
    const imageIds = Array.from(new Set(images.map((image) => image.id).filter(Boolean)));
    setFindSimilarGridFilter({
      sourceImageName: sourceImage?.name ?? 'similar image',
      imageIds,
    });
    setLibraryView('library');
    resetLibraryGridScrollPosition();
    setCurrentPage(1);
    setFindSimilarState(null);
  }, [findSimilarState?.sourceImage, resetLibraryGridScrollPosition]);

  const handleOpenFindSimilarCompare = useCallback((images: IndexedImage[]) => {
    setComparisonImages(images);
    openComparisonModal();
    setFindSimilarState(null);
  }, [openComparisonModal, setComparisonImages]);

  const handleOpenImageInResultSet = useCallback((image: IndexedImage, navigationImages: IndexedImage[], navigationSource: 'find-similar' | 'canvas' | 'related-images' = 'find-similar') => {
    const navigationImageIds = navigationImages.length > 0
      ? navigationImages.map((entry) => entry.id)
      : [image.id];
    if (reuseImageViewer({ imageId: image.id, navigationImageIds, navigationSource })) return;
    const existingModalForImage = openImageModals.find((modal) => modal.imageId === image.id);
    const modalId = existingModalForImage?.modalId ?? `image-modal-${Date.now()}-${image.id}`;

    setOpenImageModals((current) => {
      const highestZIndex = current.length > 0 ? Math.max(...current.map((modal) => modal.zIndex)) : 59;
      const nextZIndex = Math.max(highestZIndex + 1, FIND_SIMILAR_IMAGE_MODAL_MIN_Z_INDEX);
      const existingModal = current.find((modal) => modal.imageId === image.id);

      if (existingModal) {
        return current.map((modal) =>
          modal.modalId === existingModal.modalId
            ? {
                ...modal,
                navigationImageIds,
                navigationSource,
                zIndex: nextZIndex,
                isMinimized: false,
              }
            : modal
        );
      }

      return [
        ...current,
        {
          sessionId: modalId,
          modalId,
          imageId: image.id,
          navigationImageIds,
          navigationSource,
          host: resolveViewerHost(),
          nativeStatus: resolveViewerHost() === 'detached' ? 'pending' : undefined,
          zIndex: nextZIndex,
          initialWindowOffset: current.length * 28,
          isMinimized: false,
          diagnosticsFlowId: beginModalOpenFlow(image.id, navigationSource),
        },
      ];
    });

    setActiveImageModalId(modalId);
    suppressSelectedImageModalOpenRef.current = image.id;
    setSelectedImage(image);
  }, [beginModalOpenFlow, openImageModals, resolveViewerHost, reuseImageViewer, setSelectedImage]);

  const openTextureMap = useCallback((modelId: string, image: IndexedImage) => {
    const maps = getModelTextureMapIndex(useImageStore.getState().images).byModelId.get(modelId) ?? [];
    if (!maps.some((map) => map.image.id === image.id)) return;
    handleOpenImageInResultSet(image, maps.map((map) => map.image), 'related-images');
  }, [handleOpenImageInResultSet]);

  const openLineageImage = useCallback((originId: string, target: IndexedImage) => {
    const state = useImageStore.getState();
    const sourceId = state.getResolvedLineage(originId)?.sourceImageId;
    const derivedImages = state.getDerivedImages(originId, 4);
    if (target.id !== sourceId && !derivedImages.some((image) => image.id === target.id)) {
      return false;
    }

    const origin = getImageByIdFromStore(originId);
    const source = sourceId ? getImageByIdFromStore(sourceId) : undefined;
    const navigationImages = [source, origin, ...derivedImages]
      .filter((image): image is IndexedImage => Boolean(image));
    handleOpenImageInResultSet(target, navigationImages, 'related-images');
    return true;
  }, [getImageByIdFromStore, handleOpenImageInResultSet]);

  const handleGalleryImageClick = useCallback((image: IndexedImage, event: React.MouseEvent) => {
    if (!relatedImages) {
      handleGridImageClick(image, event, textureFilteredSelectionScope);
    } else if (event.button === 1) {
      event.preventDefault();
      handleOpenImageModalInBackground(image, displayImages, 'related-images');
    } else if (event.ctrlKey || event.metaKey || event.shiftKey) {
      handleImageSelection(image, event, displayImages, (target) => {
        handleOpenImageInResultSet(target, displayImages, 'related-images');
      });
    } else {
      handleOpenImageInResultSet(image, displayImages, 'related-images');
    }
  }, [displayImages, handleGridImageClick, handleImageSelection, handleOpenImageInResultSet, handleOpenImageModalInBackground, relatedImages, textureFilteredSelectionScope]);

  const handleOpenBoardImage = useCallback((image: IndexedImage, navigationImages: IndexedImage[]) => {
    handleOpenImageInResultSet(image, navigationImages, 'canvas');
  }, [handleOpenImageInResultSet]);
  const openModelPromptPicker = useCallback((modelName: string) => {
    setModelPromptPickerState({
      modelName,
      groups: getModelPromptOverlapGroups(modelName, safeImages),
    });
  }, [safeImages]);

  const closeModelPromptPicker = useCallback(() => {
    setModelPromptPickerState(null);
  }, []);

  const handleSelectModelPromptGroup = useCallback((group: ModelPromptOverlapGroup) => {
    setModelPromptPickerState(null);
    openFindSimilar(group.sourceImage, safeImages);
  }, [openFindSimilar, safeImages]);

  const canSaveCurrentFilteredAsCollection = displayImages.length > 0;
  const comfyUIWorkspaceImage = useMemo(() => {
    if (comfyUIWorkspaceImageId) {
      return imageLookup.get(comfyUIWorkspaceImageId) ?? null;
    }

    if (!comfyUIWorkspaceAutoOpenSelectedImage) {
      return null;
    }

    return previewImage || selectedImage || null;
  }, [
    comfyUIWorkspaceAutoOpenSelectedImage,
    comfyUIWorkspaceImageId,
    imageLookup,
    previewImage,
    selectedImage,
  ]);
  const comfyUIWorkspaceNavigationImages = useMemo(
    () => libraryView === 'comfyui' ? sortImagesNewestFirst(safeImages) : [],
    [libraryView, safeImages],
  );
  const comfyUIWorkspaceFilteredImages = useMemo(
    () => libraryView === 'comfyui' ? sortImagesNewestFirst(displayImages) : [],
    [libraryView, displayImages],
  );
  const handleComfyUIWorkspaceApplyLibraryFiltersChange = useCallback((applyFilters: boolean) => {
    setComfyUIWorkspaceApplyLibraryFilters(applyFilters);
    window.localStorage.setItem(COMFYUI_WORKSPACE_APPLY_FILTERS_STORAGE_KEY, String(applyFilters));
  }, []);
  const handleComfyUIWorkspaceViewFullMetadata = useCallback((image: IndexedImage, panelImages: IndexedImage[]) => {
    setComfyUIWorkspaceImageId(image.id);
    const navigationImageIds = panelImages.length ? panelImages.map(candidate => candidate.id) : [image.id];
    const reusedModalId = reuseImageViewer({ imageId: image.id, navigationImageIds, navigationSource: 'comfyui' });
    if (reusedModalId) return;
    const existing = openImageModals.find((modal) => modal.imageId === image.id);
    if (existing) {
      setOpenImageModals((current) =>
        current.map((modal) =>
          modal.modalId === existing.modalId
            ? { ...modal, navigationImageIds, navigationSource: 'comfyui' }
            : modal
        )
      );
      handleActivateImageModal(existing.modalId);
      return;
    }

    const modalId = `image-modal-${Date.now()}-${image.id}`;
    setOpenImageModals((current) => {
      const highestZIndex = current.length > 0 ? Math.max(...current.map((modal) => modal.zIndex)) : 59;
      const host = resolveViewerHost();
      return [
        ...current,
        {
          sessionId: modalId,
          modalId,
          imageId: image.id,
          navigationImageIds,
          navigationSource: 'comfyui',
          host,
          nativeStatus: host === 'detached' ? 'pending' : undefined,
          zIndex: highestZIndex + 1,
          initialWindowOffset: current.length * 28,
          isMinimized: false,
          diagnosticsFlowId: beginModalOpenFlow(image.id, 'comfyui-workspace'),
        },
      ];
    });

    setActiveImageModalId(modalId);
    suppressSelectedImageModalOpenRef.current = image.id;
    setSelectedImage(image);
  }, [beginModalOpenFlow, handleActivateImageModal, openImageModals, resolveViewerHost, reuseImageViewer, setSelectedImage]);
  const comfyUIWorkspaceDirectoryPathByImageId = useMemo(() => {
    const paths: Record<string, string> = {};

    for (const image of comfyUIWorkspaceNavigationImages) {
      const directoryPath = image.directoryId ? directoryPathById.get(image.directoryId) : undefined;
      if (directoryPath) {
        paths[image.id] = directoryPath;
      }
    }

    return paths;
  }, [comfyUIWorkspaceNavigationImages, directoryPathById]);
  const slideshowPlaylistPreview = useMemo(
    () =>
      buildSlideshowPlaylist({
        scopeImages: displayImages,
        selectedImageIds: safeSelectedImages,
        allImages: safeImages,
      }),
    [displayImages, safeImages, safeSelectedImages]
  );
  const slideshowImageCount = slideshowPlaylistPreview.images.length;
  const slideshowSourceLabel = slideshowPlaylistPreview.source === 'selection' ? t('libraryGallery.selectedFiles') : t('libraryGallery.currentView');

  const handleStartSlideshow = useCallback(() => {
    const playlist = slideshowPlaylistPreview.images;
    if (playlist.length === 0) {
      setError('No image or video files are available for a slideshow.');
      return;
    }

    const firstImage = playlist[0];
    const navigationImageIds = playlist.map((image) => image.id);
    const existingModalForFirstImage = openImageModals.find((modal) => modal.imageId === firstImage.id);
    const slideshowModalId = existingModalForFirstImage?.modalId ?? `image-modal-${Date.now()}-${firstImage.id}`;

    setActiveImageModalId(slideshowModalId);
    suppressSelectedImageModalOpenRef.current = firstImage.id;
    setSelectedImage(firstImage);
    setOpenImageModals((current) => {
      const highestZIndex = current.length > 0 ? Math.max(...current.map((modal) => modal.zIndex)) : 59;
      const existingModal = current.find((modal) => modal.imageId === firstImage.id);

      if (existingModal) {
        const nextZIndex = current.length > 1 ? highestZIndex + 1 : existingModal.zIndex;
        return current.map((modal) =>
          modal.modalId === existingModal.modalId
            ? {
                ...modal,
                imageId: firstImage.id,
                navigationImageIds,
                navigationSource: 'slideshow',
                zIndex: nextZIndex,
                isMinimized: false,
                startSlideshow: true,
                closeOnSlideshowExit: false,
              }
            : modal
        );
      }

      return [
        ...current,
        {
          sessionId: slideshowModalId,
          modalId: slideshowModalId,
          imageId: firstImage.id,
          navigationImageIds,
          navigationSource: 'slideshow',
          host: resolveViewerHost(),
          nativeStatus: resolveViewerHost() === 'detached' ? 'pending' : undefined,
          zIndex: highestZIndex + 1,
          initialWindowOffset: current.length * 28,
          isMinimized: false,
          diagnosticsFlowId: beginModalOpenFlow(firstImage.id, 'slideshow'),
          startSlideshow: true,
          closeOnSlideshowExit: true,
        },
      ];
    });
  }, [beginModalOpenFlow, openImageModals, resolveViewerHost, setError, setSelectedImage, slideshowPlaylistPreview.images]);

  useEffect(() => {
    const scopedTotalPages = Math.ceil(browseImages.length / itemsPerPage);
    if (currentPage > scopedTotalPages && scopedTotalPages > 0) {
      resetLibraryGridScrollPosition();
      resetCollectionsGridScrollPosition();
      setCurrentPage(1);
    }
  }, [currentPage, browseImages.length, itemsPerPage, resetCollectionsGridScrollPosition, resetLibraryGridScrollPosition]);

  useEffect(() => {
    if (libraryView !== 'collections') {
      return;
    }

    // Selecting a collection sets it as the active scope (a descriptor), which persists as a
    // fixed chip even after leaving the Collections view — the drill-in becomes the scope.
    setActiveImageScope(
      activeCollection ? { type: 'collection', id: activeCollection.id, label: activeCollection.name } : null,
    );
  }, [activeCollection, libraryView, setActiveImageScope]);

  // --- Render Logic ---
  const paginatedImages = useMemo(
    () => {
      if (itemsPerPage === -1) {
        return displayImages;
      }
      return displayImages.slice((galleryPage - 1) * itemsPerPage, galleryPage * itemsPerPage);
    },
    [displayImages, galleryPage, itemsPerPage]
  );
  const canGroupCurrentImages =
    libraryView === 'library' || (libraryView === 'collections' && Boolean(activeCollection));
  const effectiveImageGroupBy = !relatedImages && canGroupCurrentImages && sortOrder !== 'random' && sortOrder !== 'rating-desc'
    ? groupBy
    : 'none';
  const imageGroupingSortOrder = sortOrder as ImageGroupingSortOrder;

  // Group By model/cluster sections over the WHOLE filtered set (not the current page), so
  // sections are never split across pages (D8). Pagination is suspended in that mode.
  const isSectionedByEntity = isEntityGroupBy(effectiveImageGroupBy);
  const imagesForGrid = isSectionedByEntity ? displayImages : paginatedImages;
  viewerDisplayedImagesRef.current = imagesForGrid;

  const clusterByImageId = useMemo(() => {
    if (effectiveImageGroupBy !== 'cluster') {
      return undefined;
    }
    // Respect the free-tier cluster gating (same as Explore): locked-cluster images fall through
    // to "No cluster" instead of exposing the organization the Pro lock hides.
    const accessibleClusters = limitClustersForAccess(clusters, safeImages, canUseFullClustering);
    const map = new Map<string, { id: string; label: string }>();
    for (const cluster of accessibleClusters) {
      const label = cluster.basePrompt || 'Untitled cluster';
      for (const id of cluster.imageIds) {
        if (!map.has(id)) {
          map.set(id, { id: cluster.id, label });
        }
      }
    }
    return map;
  }, [effectiveImageGroupBy, clusters, safeImages, canUseFullClustering]);

  const currentImageGroups = useMemo<ImageGroup[]>(
    () => effectiveImageGroupBy === 'none'
      ? []
      : groupImages(imagesForGrid, effectiveImageGroupBy, { sortOrder: imageGroupingSortOrder, clusterByImageId }).groups,
    [effectiveImageGroupBy, imageGroupingSortOrder, imagesForGrid, clusterByImageId]
  );

  useEffect(() => {
    setPendingJumpGroupRequest(null);
  }, [currentPage, effectiveImageGroupBy, viewMode]);

  const totalPages = isSectionedByEntity || itemsPerPage === -1
    ? 1
    : Math.ceil(displayImages.length / itemsPerPage);
  const openImageModalEntries = useMemo(() => {
    return openImageModals
      .map((modal) => {
        const image = getImageByIdFromStore(modal.imageId);
        if (!image) {
          return null;
        }

        const navigationImageIds = resolveModalNavigationImageIds(modal);
        const currentIndex = resolveModalNavigationIndex(modal, navigationImageIds);
        const directoryPath = directoryPathById.get(image.directoryId);
        if (!directoryPath) {
          return null;
        }

        const resolvePrefetchNeighbor = (index: number) => {
          if (index < 0 || index >= navigationImageIds.length) {
            return null;
          }

          const neighborImage = getImageByIdFromStore(navigationImageIds[index]);
          if (!neighborImage) {
            return null;
          }

          const neighborDirectoryPath = directoryPathById.get(neighborImage.directoryId);
          return neighborDirectoryPath
            ? { image: neighborImage, directoryPath: neighborDirectoryPath }
            : null;
        };
        const prefetchPrevious = currentIndex === -1 ? null : resolvePrefetchNeighbor(currentIndex - 1);
        const prefetchNext = currentIndex === -1 ? null : resolvePrefetchNeighbor(currentIndex + 1);

        return {
          ...modal,
          image,
          directoryPath,
          currentIndex: currentIndex === -1 ? 0 : currentIndex,
          totalImages: navigationImageIds.length,
          prefetchPrevious,
          prefetchNext,
        };
      })
      .filter(Boolean) as Array<OpenImageModalState & {
        image: IndexedImage;
        directoryPath: string;
        currentIndex: number;
        totalImages: number;
        prefetchPrevious: { image: IndexedImage; directoryPath: string } | null;
        prefetchNext: { image: IndexedImage; directoryPath: string } | null;
      }>;
  }, [directoryPathById, getImageByIdFromStore, openImageModals, resolveModalNavigationImageIds, resolveModalNavigationIndex]);

  const detachedViewerRevisionRef = useRef(new Map<string, number>());
  const detachedViewerOpenedRef = useRef(new Set<string>());
  const detachedViewerMinimizedRef = useRef(new Set<string>());

  /**
   * Drop every trace of a detached session. Sessions removed from the tracking set
   * are what the reconciliation pass uses to decide which OS windows to close, so
   * these three refs must always be cleared together.
   */
  const forgetDetachedViewerSession = useCallback((sessionId: string) => {
    detachedViewerOpenedRef.current.delete(sessionId);
    detachedViewerMinimizedRef.current.delete(sessionId);
    detachedViewerRevisionRef.current.delete(sessionId);
  }, []);

  const failDetachedViewerSession = useCallback((sessionId: string) => {
    if (!detachedViewerOpenedRef.current.has(sessionId)
      || !openImageModalsRef.current.some((entry) => entry.sessionId === sessionId && entry.host === 'detached')) return;
    const failedSession = openImageModalsRef.current.find((entry) => entry.sessionId === sessionId);
    if (failedSession) finishViewerOpening(failedSession.imageId);
    forgetDetachedViewerSession(sessionId);
    setOpenImageModals((current) => current.map((entry) => entry.sessionId === sessionId
      ? { ...entry, host: 'inline', nativeStatus: undefined, isMinimized: false } : entry));
    void window.electronAPI?.imageViewerWindowAction({ sessionId, action: 'close' }).catch(() => undefined);
    setError('Could not load the separate viewer window. Opened it inside Image MetaHub instead.');
  }, [finishViewerOpening, forgetDetachedViewerSession, setError]);

  const buildDetachedViewerSnapshot = useCallback((modal: typeof openImageModalEntries[number]): ImageViewerSnapshot => {
    const revision = (detachedViewerRevisionRef.current.get(modal.sessionId) ?? 0) + 1;
    detachedViewerRevisionRef.current.set(modal.sessionId, revision);
    const imageState = useImageStore.getState();
    const resolvedLineage = imageState.lineageResolvedByImageId[modal.image.id];
    const derivedIds = imageState.lineageDerivedIdsBySourceId[modal.image.id]?.slice(0, 4) || [];
    const relatedImageIds = [resolvedLineage?.sourceImageId, ...derivedIds].filter(
      (imageId): imageId is string => Boolean(imageId)
    );
    const lineageImages = relatedImageIds
      .map(getImageByIdFromStore)
      .filter((candidate): candidate is IndexedImage => Boolean(candidate))
      .map(toImageModalImageDTO);
    return {
      sessionId: modal.sessionId,
      revision,
      image: toImageModalImageDTO(modal.image),
      previousImage: modal.prefetchPrevious ? toImageModalImageDTO(modal.prefetchPrevious.image) : null,
      nextImage: modal.prefetchNext ? toImageModalImageDTO(modal.prefetchNext.image) : null,
      previousDirectoryPath: modal.prefetchPrevious?.directoryPath ?? null,
      nextDirectoryPath: modal.prefetchNext?.directoryPath ?? null,
      currentIndex: modal.currentIndex,
      totalImages: modal.totalImages,
      directoryPath: modal.directoryPath,
      isIndexing: Boolean(progress && progress.total > 0 && progress.current < progress.total),
      startSlideshow: Boolean(modal.startSlideshow),
      closeOnSlideshowExit: Boolean(modal.closeOnSlideshowExit),
      recentTags: imageState.recentTags,
      comparisonCount: imageState.comparisonImages.length,
      comparisonImages: imageState.comparisonImages.map(toImageModalImageDTO),
      collections: imageState.collections,
      selectedImageIds: Array.from(selectedImages),
      textureMaps: (textureMapIndex.byModelId.get(modal.image.id) ?? []).map(({ image, role }) => ({
        image: toImageModalImageDTO(image), role,
      })),
      lineage: {
        resolvedByImageId: resolvedLineage ? { [modal.image.id]: resolvedLineage } : {},
        derivedIdsBySourceId: derivedIds.length > 0 ? { [modal.image.id]: derivedIds } : {},
        images: lineageImages,
      },
    };
  }, [getImageByIdFromStore, lineageLastBuiltAt, progress, selectedImages, textureMapIndex, viewerLicenseSyncToken, viewerSettingsSyncToken]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.imageViewerOpen || !api.imageViewerUpdate) return;

    const liveDetachedSessions = new Set<string>();

    for (const modal of openImageModalEntries) {
      if (modal.host !== 'detached') continue;
      liveDetachedSessions.add(modal.sessionId);

      if (!detachedViewerOpenedRef.current.has(modal.sessionId)) {
        // Sessions opened in the background stay dormant until the user activates
        // them; popping an OS window unasked would defeat "open in background".
        if (modal.isMinimized) continue;

        const snapshot = buildDetachedViewerSnapshot(modal);
        detachedViewerOpenedRef.current.add(modal.sessionId);
        void api.imageViewerOpen({ sessionId: modal.sessionId, snapshot }).then((result) => {
          finishViewerOpening(modal.image.id);
          if (result.success) {
            // The session can be closed while the window is still being created,
            // in which case the reconciliation pass ran too early to catch it.
            if (!detachedViewerOpenedRef.current.has(modal.sessionId)) {
              void api.imageViewerWindowAction({ sessionId: modal.sessionId, action: 'close' });
              return;
            }
            setOpenImageModals((current) => current.map((entry) =>
              entry.sessionId === modal.sessionId
                ? { ...entry, nativeStatus: entry.isMinimized ? 'minimized' : 'open' }
                : entry
            ));
            finishViewerSessionOpening(modal.modalId);
            return;
          }
          if (result.cancelled) return;
          failDetachedViewerSession(modal.sessionId);
        }).catch(() => {
          finishViewerOpening(modal.image.id);
          failDetachedViewerSession(modal.sessionId);
        });
        continue;
      }

      if (modal.nativeStatus === 'pending') continue;
      void api.imageViewerUpdate({ sessionId: modal.sessionId, snapshot: buildDetachedViewerSnapshot(modal) })
        .then((result) => { if (!result.success) failDetachedViewerSession(modal.sessionId); })
        .catch(() => failDetachedViewerSession(modal.sessionId));

      // Mirror the logical minimized state onto the OS window, so state changes that
      // do not go through the viewer itself (workspace switches, footer actions)
      // cannot leave a window visible while the app believes it is minimized.
      const wasMinimized = detachedViewerMinimizedRef.current.has(modal.sessionId);
      if (modal.isMinimized && !wasMinimized) {
        detachedViewerMinimizedRef.current.add(modal.sessionId);
        void api.imageViewerWindowAction({ sessionId: modal.sessionId, action: 'minimize' });
      } else if (!modal.isMinimized && wasMinimized) {
        detachedViewerMinimizedRef.current.delete(modal.sessionId);
        void api.imageViewerWindowAction({ sessionId: modal.sessionId, action: 'restore' });
      }
    }

    // Any window whose session was pruned from state (image deleted, directory
    // removed, footer close) has to be closed too, otherwise it lingers with a
    // stale snapshot and every action it sends is rejected as an unknown session.
    for (const sessionId of Array.from(detachedViewerOpenedRef.current)) {
      if (liveDetachedSessions.has(sessionId)) continue;
      forgetDetachedViewerSession(sessionId);
      void api.imageViewerWindowAction({ sessionId, action: 'close' });
    }
  }, [buildDetachedViewerSnapshot, failDetachedViewerSession, finishViewerOpening, finishViewerSessionOpening, forgetDetachedViewerSession, openImageModalEntries]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.onImageViewerEvent) return;
    return api.onImageViewerEvent((event) => {
      const target = openImageModalsRef.current.find((modal) => modal.sessionId === event.sessionId && modal.host === 'detached');
      if (!target) return;
      if (event.type === 'closed') {
        forgetDetachedViewerSession(event.sessionId);
        handleCloseImageModal(target.modalId, target.imageId);
        return;
      }
      if (event.type === 'render-process-gone') {
        forgetDetachedViewerSession(event.sessionId);
        setOpenImageModals((current) => current.filter((modal) => modal.sessionId !== event.sessionId));
        setActiveImageModalId((current) => current === target.modalId ? null : current);
        setError('The detached image viewer stopped unexpectedly. Reopen the image to continue.');
        return;
      }
      if (event.type === 'load-failed') {
        failDetachedViewerSession(event.sessionId);
        return;
      }
      if (event.type === 'focus' || event.type === 'restore') {
        detachedViewerMinimizedRef.current.delete(event.sessionId);
        handleObserveImageModalFocus(target.modalId);
      } else if (event.type === 'minimize') {
        detachedViewerMinimizedRef.current.add(event.sessionId);
        handleMinimizeImageModal(target.modalId);
      }
    });
  }, [failDetachedViewerSession, forgetDetachedViewerSession, handleObserveImageModalFocus, handleCloseImageModal, handleMinimizeImageModal, setError]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.onImageViewerCommand || !api.imageViewerRespond) return;
    return api.onImageViewerCommand(({ sessionId, requestId, command }) => {
      const respond = (response: { success: boolean; error?: string; [key: string]: unknown }) =>
        api.imageViewerRespond({ requestId, response });
      const session = openImageModalsRef.current.find((modal) => modal.sessionId === sessionId && modal.host === 'detached');
      if (!session) {
        respond({ success: false, error: 'Unknown image viewer session.' });
        return;
      }

      void (async () => {
        const state = useImageStore.getState();
        const resolveImage = (imageId: string) => state.images.find((image) => image.id === imageId);
        const requireImage = (imageId: string) => {
          const image = resolveImage(imageId);
          if (!image) throw new Error('Image is no longer available in the library.');
          return image;
        };
        const viewerCommand = command as ImageViewerCommand;
        switch (viewerCommand.type) {
          case 'open-lineage-image': {
            const target = requireImage(viewerCommand.imageId);
            if (!openLineageImage(session.imageId, target)) {
              throw new Error('Image is no longer associated with this lineage.');
            }
            break;
          }
          case 'open-texture-map': {
            const maps = textureMapIndex.byModelId.get(session.imageId) ?? [];
            const target = maps.find(({ image }) => image.id === viewerCommand.imageId);
            if (!target) throw new Error('Texture map is no longer associated with this model.');
            openTextureMap(session.imageId, target.image);
            break;
          }
          case 'start-trial': {
            const activated = await useLicenseStore.getState().activateTrial();
            if (!activated) {
              throw new Error(useLicenseStore.getState().trialMessage || 'The trial could not be started.');
            }
            break;
          }
          case 'navigate':
            handleImageModalNavigate(session.modalId, viewerCommand.direction, { wrap: viewerCommand.wrap });
            break;
          case 'navigate-to-index':
            handleImageModalNavigate(session.modalId, viewerCommand.index);
            break;
          case 'close':
            await api.imageViewerWindowAction({ sessionId, action: 'close' });
            break;
          case 'focus-main':
            await api.imageViewerWindowAction({ sessionId, action: 'focus-main' });
            break;
          case 'find-related': {
            if (viewerCommand.mode !== 'session' && viewerCommand.mode !== 'date') {
              throw new Error('Unsupported related images filter.');
            }
            openRelatedImages(requireImage(viewerCommand.imageId), viewerCommand.mode);
            await api.imageViewerWindowAction({ sessionId, action: 'minimize' });
            await api.imageViewerWindowAction({ sessionId, action: 'focus-main' });
            break;
          }
          case 'find-similar': {
            const image = requireImage(viewerCommand.imageId);
            openFindSimilar(image, resolveModalNavigationImages(session));
            await api.imageViewerWindowAction({ sessionId, action: 'minimize' });
            await api.imageViewerWindowAction({ sessionId, action: 'focus-main' });
            break;
          }
          case 'open-saved-prompt': {
            const hasPrompt = () => useSavedPromptStore.getState().prompts.some(item => item.id === viewerCommand.promptId);
            if (!hasPrompt()) await useSavedPromptStore.getState().loadLibrary();
            if (!hasPrompt()) throw new Error('Saved prompt is unavailable.');
            openSavedPrompt(viewerCommand.promptId);
            await api.imageViewerWindowAction({ sessionId, action: 'focus-main' });
            break;
          }
          case 'open-comfyui': {
            const image = requireImage(viewerCommand.imageId);
            handleOpenComfyUIWorkflowFromImageModal(session.modalId, image);
            await api.imageViewerWindowAction({ sessionId, action: 'close' });
            await api.imageViewerWindowAction({ sessionId, action: 'focus-main' });
            break;
          }
          case 'open-editor': {
            const image = requireImage(viewerCommand.imageId);
            handleOpenImageEditorFromImageModal(session.modalId, image, resolveModalNavigationImages(session));
            await api.imageViewerWindowAction({ sessionId, action: 'close' });
            await api.imageViewerWindowAction({ sessionId, action: 'focus-main' });
            break;
          }
          case 'image-deleted':
            requireImage(viewerCommand.imageId);
            handleImageDeleted(viewerCommand.imageId);
            break;
          case 'image-renamed':
            requireImage(viewerCommand.oldImageId);
            state.renameImageRecord(viewerCommand.oldImageId, viewerCommand.newRelativePath);
            await flushReferenceRemaps().catch(() => {});
            handleImageRenamed(viewerCommand.oldImageId, viewerCommand.newImageId);
            break;
          case 'delete-image': {
            const image = requireImage(viewerCommand.imageId);
            const result = await FileOperations.deleteFile(image);
            if (!result.success) throw new Error(result.error || 'Failed to delete image.');
            handleImageDeleted(image.id);
            respond({ success: true, handledNavigation: true });
            return;
          }
          case 'rename-image': {
            const image = requireImage(viewerCommand.imageId);
            const result = await renameIndexedImage(image, viewerCommand.newName);
            if (!result.success) throw new Error(result.error || 'Failed to rename image.');
            handleImageRenamed(image.id, result.newImageId || image.id);
            respond({
              success: true,
              newImageId: result.newImageId || image.id,
              newRelativePath: result.newRelativePath || image.name,
            });
            return;
          }
          case 'reparse-image':
            await reparseViewerImages([requireImage(viewerCommand.imageId)]);
            break;
          case 'auto-tag-image': {
            const image = requireImage(viewerCommand.imageId);
            if (!image.prompt?.trim()) throw new Error('This image has no prompt to auto-tag.');
            if (state.isAutoTagging) throw new Error('Auto-tagging is already in progress.');
            const success = await state.startAutoTaggingForImage(image.id);
            if (!success) throw new Error(useImageStore.getState().error || 'Could not auto-tag this image.');
            break;
          }
          case 'add-comparison': {
            const image = requireImage(viewerCommand.imageId);
            const beforeCount = state.comparisonImages.length;
            state.addImageToComparison(image);
            if (beforeCount + 1 >= 2) {
              state.openComparisonModal();
              await api.imageViewerWindowAction({ sessionId, action: 'close' });
              await api.imageViewerWindowAction({ sessionId, action: 'focus-main' });
            }
            break;
          }
          case 'add-to-collection': {
            viewerCommand.imageIds.forEach(requireImage);
            const collection = await state.addImagesToCollection(viewerCommand.collectionId, viewerCommand.imageIds);
            respond({ success: true, collection });
            return;
          }
          case 'create-collection': {
            const collection = await state.createCollection(viewerCommand.collection as never);
            respond({ success: true, collection });
            return;
          }
          case 'generate': {
            // Run the real hook here: the queue runner is mounted by App only, so a
            // job enqueued inside the detached window would never be executed.
            const request = viewerCommand.request;
            const image = requireImage(request.imageId);
            // The hooks report validation failures through their own status state,
            // which the detached window cannot see. A job that never reached the
            // queue is the observable signal that the request was rejected.
            // Compare job identities, not the queue length: the queue is capped at
            // MAX_ITEMS and drops its oldest entry, so a full queue keeps its size.
            const queuedIdsBefore = new Set(useGenerationQueueStore.getState().items.map((item) => item.id));
            if (request.provider === 'a1111') {
              await generateWithA1111(image, request.customMetadata, request.numberOfImages);
            } else {
              await generateWithComfyUI(image, {
                customMetadata: request.customMetadata,
                overrides: request.overrides,
                workflowMode: request.workflowMode,
                sourceImagePolicy: request.sourceImagePolicy,
                advancedPromptJson: request.advancedPromptJson,
                advancedWorkflowJson: request.advancedWorkflowJson,
                maskFile: fromImageViewerMaskFileDTO(request.maskFile),
                directoryPath: image.directoryId ? directoryPathById.get(image.directoryId) : undefined,
              });
            }
            const queued = useGenerationQueueStore.getState().items
              .some((item) => !queuedIdsBefore.has(item.id));
            if (!queued) {
              throw new Error(
                `Could not queue the ${request.provider === 'a1111' ? 'A1111' : 'ComfyUI'} job. Check the provider settings and the image metadata in Image MetaHub.`
              );
            }
            break;
          }
          case 'open-batch-export': {
            // The viewer cannot describe the export scope from its three-image
            // slice, so the export runs here against the real library.
            const image = requireImage(viewerCommand.imageId);
            const selection = state.selectedImages;
            openBatchExportModal({
              imageIds: selection.has(image.id) ? Array.from(selection) : [image.id],
              preferredSource: 'selected',
            });
            await api.imageViewerWindowAction({ sessionId, action: 'minimize' });
            await api.imageViewerWindowAction({ sessionId, action: 'focus-main' });
            break;
          }
          case 'image-saved': {
            // The detached window wrote the file; the library store and the folder
            // cache only exist here, so the bookkeeping runs against the real data.
            const request = viewerCommand.request;
            const sourceImage = requireImage(request.sourceImageId);
            const sourceMetadata = request.sourceMetadata ?? undefined;
            const scanSubfolders = useSettingsStore.getState().scanSubfolders;
            const allDirectories = state.directories;

            if (request.mode === 'overwrite') {
              const sourceDirectory = allDirectories.find((directory) => directory.id === sourceImage.directoryId);
              if (!sourceDirectory) throw new Error('The source directory is no longer available.');
              await reindexOverwrittenEditedImage({
                sourceImage,
                sourceDirectory,
                sourceMetadata,
                scanSubfolders,
                mergeImages: state.mergeImages,
                setImageThumbnail: state.setImageThumbnail,
              });
              respond({ success: true });
              return;
            }

            // Platform-aware matching: on a case-sensitive filesystem /library/A and
            // /library/a are different roots, and picking the wrong one makes
            // indexImageFileAtPath reject the path further down.
            const targetDirectory = allDirectories.find((directory) =>
              isFilesystemPathWithinDirectory(request.savedPath, directory.path)
            );
            if (!targetDirectory) {
              // Saved outside every indexed folder: nothing to index, and that is fine.
              respond({ success: true });
              return;
            }

            const savedImage = await indexSavedEditedImageCopy({
              savedPath: request.savedPath,
              targetDirectory,
              sourceImage,
              sourceMetadata,
              scanSubfolders,
              allImages: state.images,
              addImages: state.addImages,
              mergeImages: state.mergeImages,
            });
            if (!savedImage) {
              // Indexing rejected the path, so the image is not in the library:
              // reporting success here would hide that from the viewer.
              throw new Error('The image was saved, but it could not be added to the library.');
            }
            respond({ success: true, savedImageName: savedImage.name });
            return;
          }
          case 'get-tag-suggestions': {
            const query = viewerCommand.query.trim().toLowerCase();
            const limit = useSettingsStore.getState().tagSuggestionLimit;
            const suggestions = state.availableTags
              .filter((tag) => !query || tag.name.toLowerCase().includes(query))
              .slice(0, limit);
            respond({ success: true, suggestions });
            return;
          }
          case 'toggle-favorite': {
            const imageId = requireImage(viewerCommand.imageId).id;
            await state.toggleFavorite(imageId);
            const isFavorite = useImageStore.getState().images.find((image) => image.id === imageId)?.isFavorite === true;
            respond({ success: true, isFavorite });
            return;
          }
          case 'set-rating':
            await state.setImageRating(requireImage(viewerCommand.imageId).id, viewerCommand.rating);
            break;
          case 'add-tag':
            await state.addTagToImage(requireImage(viewerCommand.imageId).id, viewerCommand.tag);
            break;
          case 'remove-tag':
            await state.removeTagFromImage(requireImage(viewerCommand.imageId).id, viewerCommand.tag);
            break;
          case 'remove-auto-tag':
            state.removeAutoTagFromImage(requireImage(viewerCommand.imageId).id, viewerCommand.tag);
            break;
          case 'set-search':
            state.setSearchQuery(viewerCommand.query);
            await api.imageViewerWindowAction({ sessionId, action: 'minimize' });
            await api.imageViewerWindowAction({ sessionId, action: 'focus-main' });
            break;
          case 'slideshow-started':
            handleSlideshowStartAcknowledged(session.modalId);
            break;
          default:
            throw new Error('Unsupported image viewer command.');
        }
        respond({ success: true });
      })().catch((error) => respond({ success: false, error: error instanceof Error ? error.message : 'Viewer command failed.' }));
    });
  }, [openSavedPrompt, directoryPathById, generateWithA1111, generateWithComfyUI, handleImageDeleted, openBatchExportModal, handleImageModalNavigate, handleImageRenamed, handleOpenComfyUIWorkflowFromImageModal, handleOpenImageEditorFromImageModal, handleSlideshowStartAcknowledged, openFindSimilar, openLineageImage, openRelatedImages, openImageModals, openTextureMap, reparseViewerImages, resolveModalNavigationImages, textureMapIndex]);

  const footerWindowItems = useMemo(() => {
    return openImageModals
      .map((modal) => {
        const image = getImageByIdFromStore(modal.imageId);
        if (!image) {
          return null;
        }

        return {
          id: modal.modalId,
          title: image.name,
          image,
          isActive: activeImageModalId === modal.modalId,
          isMinimized: modal.isMinimized,
        };
      })
      .filter(Boolean) as Array<{
        id: string;
        title: string;
        image: IndexedImage;
        isActive: boolean;
        isMinimized: boolean;
      }>;
  }, [activeImageModalId, getImageByIdFromStore, openImageModals]);
  const hasActiveVisibleImageModal = openImageModalEntries.some(
    (modal) => modal.host === 'inline' && !modal.isMinimized && modal.modalId === activeImageModalId
  );
  const hasVisibleInlineImageModal = openImageModalEntries.some(
    (modal) => modal.host === 'inline' && !modal.isMinimized
  );
  const hasBlockingModal = isSettingsModalOpen || isHotkeyHelpOpen || isCommandPaletteOpen
    || isChangelogModalOpen || isTrialExtensionModalOpen || updateModalState.isOpen
    || isAnalyticsOpen || isInlineComparisonOpen || isBatchExportModalOpen
    || isSaveFilteredCollectionModalOpen || isA1111GenerateModalOpen || isComfyUIGenerateModalOpen
    || hasVisibleInlineImageModal || Boolean(generatedOutputPreview) || proModalOpen;
  const libraryOpenForSurvey = libraryView === 'library' && !relatedImages && !canvasUIHidden;
  const onboardingSeen = useSettingsStore(state => state.hasSeenVisualSearchOnboarding);
  const boardSyncWarning = useBoardReferenceSync(state => Boolean(state.error));
  const survey = useSurvey({
    settingsReady: surveySettingsReady,
    licenseReady: surveyLicenseReady,
    libraryOpen: libraryOpenForSurvey && !isStartupHydrating,
    inviteLocation: libraryOpenForSurvey,
    blockingModal: hasBlockingModal || isComparisonModalOpen || Boolean(boardAddImages || libraryCanvas.dialog),
    busy: isStartupHydrating || isLoading || Object.keys(directoryProgress).length > 0
      || indexingState === 'indexing' || indexingState === 'paused' || refreshingDirectories.size > 0
      || Boolean(enrichmentProgress && enrichmentProgress.processed < enrichmentProgress.total)
      || queueCount > 0 || boardSyncWarning
      || openImageModals.some(modal => !modal.isMinimized) || Boolean(previewImage)
      || Boolean(error || success || showGeneratorSetupNotice || newImagesToast || modelManager.notification),
    priorityNotice: isChangelogModalOpen || showTrialExpiredNotice,
    onboardingVisible: libraryOpenForSurvey && safeFilteredImages.length > 0 && !onboardingSeen
      && !(semanticSearchEnabled && semanticModelInstalled),
  });
  const shouldShowEmbeddedComfyUIView = libraryView === 'comfyui' && !hasBlockingModal && !survey.session;
  const libraryContentFocusClass = hasActiveVisibleImageModal
    ? 'blur-[1px] opacity-95'
    : 'blur-0 opacity-100';

  const activeFolderHasProgress = (() => {
    const progressDirectoryIds = Object.keys(directoryProgress);
    if (progressDirectoryIds.length === 0) {
      return false;
    }

    if (selectedFolders.size === 0) {
      return progressDirectoryIds.some((directoryId) =>
        safeDirectories.some((directory) => directory.id === directoryId && (directory.visible ?? true))
      );
    }

    const normalizedSelectedFolders = Array.from(selectedFolders).map(normalizeFolderPath);

    return progressDirectoryIds.some((directoryId) => {
      const directory = safeDirectories.find((entry) => entry.id === directoryId);
      if (!directory || directory.visible === false) {
        return false;
      }

      const normalizedDirectoryPath = normalizeFolderPath(directory.path);
      return normalizedSelectedFolders.some((selectedFolder) =>
        selectedFolder === normalizedDirectoryPath ||
        selectedFolder.startsWith(`${normalizedDirectoryPath}/`) ||
        normalizedDirectoryPath.startsWith(`${selectedFolder}/`)
      );
    });
  })();

  const handleSaveCurrentFilteredAsCollection = useCallback(async (values: CollectionFormValues) => {
    const targetImageIds = displayImages.map((image) => image.id);
    const coverImageId = targetImageIds[0] ?? null;

    const collection = await createCollection({
      kind: 'manual',
      name: values.name,
      description: values.description || undefined,
      sortIndex: safeCollections.length,
      imageIds: targetImageIds,
      snapshotImageIds: [],
      coverImageId,
      autoUpdate: false,
      sourceTag: null,
      thumbnailId: coverImageId ?? undefined,
      type: 'custom',
      query: undefined,
    });

    setIsSaveFilteredCollectionModalOpen(false);
    setLibraryView('collections');
    setSuccess(`Collection "${collection.name}" created.`);
  }, [createCollection, displayImages, safeCollections.length, setSuccess]);

  const handleAddCurrentFilteredToCollection = useCallback(async (collectionId: string) => {
    const targetImageIds = displayImages.map((image) => image.id);
    if (targetImageIds.length === 0) {
      return;
    }

    const collection = await addImagesToCollection(collectionId, targetImageIds);
    if (!collection) {
      return;
    }

    setSuccess(`Added ${targetImageIds.length} image${targetImageIds.length === 1 ? '' : 's'} to "${collection.name}".`);
  }, [addImagesToCollection, displayImages, setSuccess]);

  const excludedSelection = useMemo(() => {
    if (!selectedFolders.size || !excludedFolders.size) return null;
    const blockers = new Set<string>();
    let inherited = false;
    for (const path of selectedFolders) {
      const folder = normalizeLibraryFolderPath(path);
      const ancestor = getExcludedFolderAncestor(folder, excludedFolders);
      if (ancestor === undefined && !excludedFolders.has(folder)) return null;
      inherited ||= ancestor !== undefined;
      blockers.add(ancestor ?? folder);
    }
    const blocker = blockers.size === 1 ? [...blockers][0] : undefined;
    return { blocker, inherited, multiple: selectedFolders.size > 1 };
  }, [excludedFolders, selectedFolders]);
  const excludedFolderName = excludedSelection?.blocker !== undefined
    ? excludedSelection.blocker.split('/').pop() || '/'
    : undefined;
  const shouldShowExcludedSelection = !relatedImages && excludedSelection && displayImages.length === 0;
  const shouldShowLibraryPlaceholder =
    !relatedImages && libraryView === 'library' &&
    safeFilteredImages.length === 0 &&
    (isStartupHydrating || isLoading || activeFolderHasProgress);


  return (
    <React.Profiler id="App" onRender={appProfilerOnRender}>
    <div {...(survey.session ? { inert: '' } : {})}
      className="h-screen flex flex-col overflow-hidden bg-gradient-to-r from-gray-950 to-gray-900 text-gray-200 font-sans">
      {survey.session && survey.info && (
        <SurveyQuiz {...survey.session} info={survey.info} onSuccess={survey.complete} onClose={() => {
          survey.close();
          requestAnimationFrame(() => {
            if (document.activeElement === document.body) surveyFocusFallback.current?.focus();
          });
        }} />
      )}
      <BoardReferenceSyncNotice />
      {libraryCanvas.dialog}
      {boardAddImages && <React.Suspense fallback={null}><AddToBoardDialog images={boardAddImages} onClose={() => setBoardAddImages(null)} onAdded={() => { setBoardAddImages(null); setLibraryView('canvas'); }} /></React.Suspense>}
      {canUseModelManager && <ModelLibraryPicker />}
      {canUseModelManager && <ModelRemovalDialog />}
      {canUseModelManager && modelManager.notification && <div role="status" className="fixed bottom-5 right-5 z-[80] flex max-w-sm items-center gap-3 rounded-lg border border-cyan-500/40 bg-gray-900 p-4 text-sm text-gray-100 shadow-xl"><button className="text-left" onClick={() => { setLibraryView('models'); showModelUpdates(true); dismissModelNotification(); }}>{modelManager.notification} <span className="text-cyan-300">View updates</span></button><button aria-label="Dismiss model notification" onClick={dismissModelNotification}>×</button></div>}

      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        commands={commands}
      />

      <HotkeyHelp
        isOpen={isHotkeyHelpOpen}
        onClose={() => setIsHotkeyHelpOpen(false)}
        onOpenSettings={handleOpenHotkeySettings}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => {
          setIsSettingsModalOpen(false);
          setSettingsSection(null);
        }}
        initialTab={settingsTab}
        focusSection={settingsSection}
      />

      <ComparisonModal
        isOpen={isComparisonModalOpen}
        onClose={closeComparisonModal}
      />

      <BatchExportModal
        isOpen={isBatchExportModalOpen}
        onClose={handleCloseBatchExport}
        selectedImageIds={safeSelectedImages}
        filteredImages={displayImages}
        allImages={safeImages}
        directories={safeDirectories}
        requestedImageIds={batchExportRequest?.imageIds ?? null}
        preferredSource={batchExportRequest?.preferredSource ?? null}
        restrictToRequestedSelection={!canUseBatchExport && (batchExportRequest?.imageIds?.length ?? 0) === 1}
      />

      <div ref={globalHeaderRef} className="shrink-0" hidden={canvasUIHidden && !relatedImages}>
        <BrowserCompatibilityWarning />
        <Header
          surveyFeedback={survey.info && survey.audience ? {
            open: survey.open, discard: survey.discard, hasProgress: survey.hasProgress,
            resumeHint: survey.resumeHint, completed: survey.completed,
          } : undefined}
          workspaceToolbarRef={setComfyUIWorkspaceToolbarHost}
          onOpenSettings={() => handleOpenSettings()}
          onOpenLicense={handleOpenLicenseSettings}
          onOpenTrialExtension={() => setIsTrialExtensionModalOpen(true)}
          onGeneratorSetupNeeded={handleGeneratorSetupNeeded}
          libraryView={relatedImages ? 'library' : libraryView}
          onLibraryViewChange={(view) => { if (view === 'models' && !canUseModelManager) { showProModal('model_manager'); return; } setLibraryView(view); }}
          onNavigateExplore={(dimension) => {
            setExploreDimension(dimension);
            setLibraryView('explore');
          }}
          onOpenDroppedImageInComfyUI={(imageId) => {
            const image = imageLookup.get(imageId);
            if (image) {
              openComfyUIWorkflowInWorkspace(image);
            }
          }}
        />
      </div>

      {hasLeftSidebar && !relatedImages && (
        <Sidebar
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          width={sidebarWidth}
          isResizing={isLeftSidebarResizing}
          onResizeStart={handleSidebarResizeStart}
          searchQuery={searchInputValue}
          onSearchChange={handleSearchChange}
          availableModels={availableModels}
          availableLoras={availableLoras}
          availableSamplers={availableSamplers}
          availableSchedulers={availableSchedulers}
          availableNodes={availableNodes}
          nodeFacetCounts={nodeFacetCounts}
          selectedModels={selectedModels}
          selectedLoras={selectedLoras}
          selectedSamplers={selectedSamplers}
          selectedSchedulers={selectedSchedulers}
          selectedNodes={selectedNodes}
          onModelChange={(models) => setSelectedFilters({ models })}
          onLoraChange={(loras) => setSelectedFilters({ loras })}
          onSamplerChange={(samplers) => setSelectedFilters({ samplers })}
          onSchedulerChange={(schedulers) => setSelectedFilters({ schedulers })}
          onNodeChange={setSelectedNodes}
          onClearAllFilters={handleClearAllFilters}
          advancedFilters={advancedFilters}
          onAdvancedFiltersChange={setAdvancedFilters}
          onClearAdvancedFilters={() => {
            setAdvancedFilters({});
            setSelectedRatings([]);
          }}
          availableDimensions={availableDimensions}
          selectedRatings={selectedRatings}
          onSelectedRatingsChange={setSelectedRatings}
          onAddFolder={handleSelectFolder}
          isIndexing={indexingState === 'indexing' || indexingState === 'completed'}
          scanSubfolders={scanSubfolders}
          excludedFolders={excludedFolders}
          onExcludeFolder={addExcludedFolder}
          onIncludeFolder={removeExcludedFolder}
        >
          <DirectoryList
            directories={safeDirectories}
            onRemoveDirectory={handleRemoveDirectory}
            onUpdateDirectory={handleUpdateFolder}
            refreshingDirectories={refreshingDirectories}
            directoryProgress={directoryProgress}
            onToggleFolderSelection={toggleFolderSelection}
            folderToReveal={folderToReveal}
            onFolderRevealHandled={clearFolderReveal}
            onClearFolderSelection={clearFolderSelection}
            isFolderSelected={isFolderSelected}
            selectedFolders={selectedFolders}
            includeSubfolders={includeSubfolders}
            onToggleIncludeSubfolders={toggleIncludeSubfolders}
            isIndexing={indexingState === 'indexing' || indexingState === 'paused' || indexingState === 'completed'}
            scanSubfolders={scanSubfolders}
          />
        </Sidebar>
      )}
      
      {isQueueOpen && !canvasUIHidden ? (
        <GenerationQueueSidebar
          onClose={() => setIsQueueOpen(false)}
          width={rightSidebarWidth}
          isResizing={isRightSidebarResizing}
          onResizeStart={handleRightSidebarResizeStart}
          onOpenGeneratedOutputs={(item) => {
            const outputs = enrichGeneratedOutputs(item.generatedOutputs || []);
            setGeneratedOutputPreview({
              itemId: item.id,
              outputs,
              initialIndex: 0,
              jobName: item.imageName,
            });
          }}
          onOpenGeneratedOutputImage={(item) => {
            const outputs = enrichGeneratedOutputs(item.generatedOutputs || []);
            const [output] = outputs;
            if (output?.imageId) {
              handleOpenImageModalFromGeneratedOutput(output.imageId);
              return;
            }
            setGeneratedOutputPreview({
              itemId: item.id,
              outputs,
              initialIndex: 0,
              jobName: item.imageName,
            });
          }}
        />
      ) : hasRightSidebar ? (
        <ImagePreviewSidebar
          onOpenSavedPrompt={openSavedPrompt}
          width={rightSidebarWidth}
          isResizing={isRightSidebarResizing}
          onResizeStart={handleRightSidebarResizeStart}
          onOpenTextureMap={openTextureMap}
        />
      ) : null}

      {generatedOutputPreview && (
        <GeneratedOutputModal
          outputs={generatedOutputPreview.outputs}
          initialIndex={generatedOutputPreview.initialIndex}
          jobName={generatedOutputPreview.jobName}
          onOpenIndexedImage={handleOpenImageModalFromGeneratedOutput}
          onClose={() => setGeneratedOutputPreview(null)}
        />
      )}

      <div
        className="flex min-h-0 flex-1 flex-col"
        style={{ marginLeft: relatedImages ? 0 : mainContentMarginLeft, marginRight: mainContentMarginRight }}
      >
        {!canvasUIHidden && <TrialExpiredBanner />}

        <CollectionFormModal
          isOpen={isSaveFilteredCollectionModalOpen}
          title="Save as Collection"
          submitLabel="Save Collection"
          initialValues={{
            name: '',
            description: '',
            sourceTag: '',
            autoUpdate: false,
            includeTargetImages: false,
          }}
          onClose={() => setIsSaveFilteredCollectionModalOpen(false)}
          onSubmit={handleSaveCurrentFilteredAsCollection}
        />

        <main ref={surveyFocusFallback} tabIndex={-1} className={`flex-1 flex flex-col min-h-0 w-full ${!relatedImages && (libraryView === 'comfyui' || libraryView === 'editor' || libraryView === 'canvas') ? 'p-0' : 'mx-auto p-4'}`}>
          {showGeneratorSetupNotice && !canvasUIHidden && (
            <div className="my-4 flex items-center justify-between gap-3 rounded-lg border border-blue-700/40 bg-blue-900/30 p-3 text-blue-100">
              <div className="flex-1 text-sm">
                <span className="font-medium">Launch Generator isn&apos;t set up yet.</span>{' '}
                Add a launch command in Settings &gt; Integrations.
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleOpenGeneratorIntegrations}
                  className="rounded-md bg-blue-500/20 px-3 py-1.5 text-sm font-medium text-blue-100 transition-colors hover:bg-blue-500/30"
                >
                  Open Integrations
                </button>
                <button
                  onClick={() => setShowGeneratorSetupNotice(false)}
                  className="rounded p-1 transition-colors hover:bg-blue-800/40"
                  title="Dismiss message"
                  aria-label="Dismiss generator setup notice"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          )}

          {isRebuildingLibraryCache && isStartupHydrating && Object.keys(directoryProgress).length === 0 && (
            <div role="status" className="shrink-0 border-b border-blue-500/20 bg-blue-500/10 px-4 py-2 text-sm text-blue-300">
              {t('settings.library.reloadingLibrary')}
            </div>
          )}
          <LibraryActivity directories={safeDirectories} onRetry={retryDirectoryActivity} />
          {migratingLibraryData && (
            <div role="status" className="shrink-0 border-b border-blue-500/20 bg-blue-500/10 px-4 py-2 text-sm text-blue-300">
              {t('libraryFolders.migratingUserData')}
            </div>
          )}
          {(userDataLoadFailed?.annotations || userDataLoadFailed?.collections) && (
            <div role="alert" className="flex items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-200">
              <span>{t('libraryFolders.userDataUnavailable')}</span>
              <button
                type="button"
                className="ui-btn-secondary"
                onClick={() => {
                  if (userDataLoadFailed.annotations) void loadAnnotations();
                  if (userDataLoadFailed.collections) void loadCollections();
                }}
              >
                {t('libraryFolders.retryDataLoad')}
              </button>
            </div>
          )}
          {error && (
            <div className="bg-red-900/50 text-red-300 p-3 rounded-lg my-4 flex items-center justify-between">
              <span>{error}</span>
              <button
                onClick={() => setError(null)}
                className="ml-4 p-1 hover:bg-red-800/50 rounded transition-colors"
                title="Dismiss message"
                aria-label="Dismiss message"
              >
                <X size={16} />
              </button>
            </div>
          )}
          
          {/* Toast Notification */}
          {success && (
            <Toast
              message={success}
              onDismiss={() => setSuccess(null)}
            />
          )}

          {/* New Images Toast */}
          {newImagesToast && (
            <div className="fixed bottom-4 right-4 z-50 animate-slide-in-right">
              <div className="bg-blue-900/90 backdrop-blur-sm text-blue-100 px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 min-w-[300px] max-w-[500px] border border-blue-700/50">
                <div className="flex items-center gap-2 flex-1">
                  <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse"></div>
                  <span className="text-sm">
                    {newImagesToast.message}
                  </span>
                </div>
                <button
                  onClick={() => setNewImagesToast(null)}
                  className="p-1 hover:bg-blue-800/50 rounded transition-colors flex-shrink-0"
                  title="Dismiss"
                  aria-label="Dismiss notification"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          )}

          {survey.showInvite && survey.audience && (
            <SurveyInvite audience={survey.audience} onVisible={survey.markVisible} onDismiss={survey.dismiss}
              onChoose={value => { survey.markVisible(); survey.open(value); }} onAnsweredByEmail={survey.complete} />
          )}

          {!relatedImages && !isStartupHydrating && !isLoading && !hasDirectories && !['prompts', 'models', 'canvas'].includes(libraryView) && <FolderSelector onSelectFolder={handleSelectFolder} />}

          {(relatedImages || hasDirectories || ['prompts', 'models', 'canvas'].includes(libraryView)) && (
            <>
                {!relatedImages && libraryView === 'library' && (
                  <AnalyticsSummaryStrip
                    images={safeFilteredImages}
                    allImages={safeImages}
                    onOpenAnalytics={() => {
                      if (canUseAnalytics) {
                        setIsAnalyticsOpen(true);
                        return;
                      }
                      showProModal('analytics');
                    }}
                  />
                )}
                {!relatedImages && libraryView === 'library' && !survey.showInvite && !survey.session && (
                  <VisualSearchOnboarding hasImages={safeFilteredImages.length > 0} />
                )}
                {!relatedImages && (libraryView === 'library' || (libraryView === 'collections' && Boolean(activeCollection))) && (
                  <GridToolbar
                    leadingControls={
                      libraryView === 'library' ? (
                        <div className="ui-segmented" role="group" aria-label={t('settings.library.library')}>
                          <button
                            type="button"
                            aria-pressed={true}
                            onClick={() => {
                              resetLibraryGridScrollPosition();
                              setLibraryView('library');
                            }}
                            className="ui-segmented-item ui-segmented-item-active text-accent"
                          >
                            {t('libraryGallery.all')}
                          </button>
                          {([
                            ['collections', t('libraryGallery.collections')],
                            ['clusters', t('libraryGallery.clusters')],
                            ['models', t('libraryGallery.models')],
                          ] as const).map(([dim, label]) => (
                            <button
                              key={dim}
                              type="button"
                              aria-pressed={false}
                              onClick={() => {
                                setExploreDimension(dim);
                                setLibraryView('explore');
                              }}
                              className="ui-segmented-item"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      ) : undefined
                    }
                    canvasAction={window.electronAPI && libraryView === 'library' ? libraryCanvas.action : undefined}
                    isLibraryView={libraryView === 'library'}
                    onAddToBoard={window.electronAPI ? handleAddToBoard : undefined}
                    selectedImages={safeSelectedImages}
                    images={imagesForGrid}
                    directories={safeDirectories}
                    onCreateCollectionFromFiltered={
                      canSaveCurrentFilteredAsCollection
                        ? () => setIsSaveFilteredCollectionModalOpen(true)
                        : undefined
                    }
                    onAddCurrentFilteredToCollection={
                      canSaveCurrentFilteredAsCollection
                        ? handleAddCurrentFilteredToCollection
                        : undefined
                    }
                    filteredImageActionCount={displayImages.length}
                    onDeleteSelected={handleDeleteSelectedImages}
                    onGenerateA1111={(image) => {
                      setSelectedImageForGeneration(image);
                      setIsA1111GenerateModalOpen(true);
                    }}
                    onGenerateComfyUI={(image) => {
                      setSelectedImageForGeneration(image);
                      setIsComfyUIGenerateModalOpen(true);
                    }}
                    onOpenImageEditor={(image) => handleOpenImageEditor(image, displayImages)}
                    onOpenComfyUIWorkspace={(image) => handleOpenComfyUIWorkspace(image)}
                    onCompare={(images) => {
                      setComparisonImages(images);
                      openComparisonModal();
                    }}
                    onBatchExport={handleOpenBatchExport}
                    onStartSlideshow={handleStartSlideshow}
                    slideshowImageCount={slideshowImageCount}
                    slideshowSourceLabel={slideshowSourceLabel}
                    groups={currentImageGroups}
                    groupBy={effectiveImageGroupBy}
                    onJumpToGroup={(groupId) => setPendingJumpGroupRequest({ groupId, requestId: Date.now() })}
                    onClearAllFilters={handleClearAllFilters}
                    onExitScope={
                      activeImageScope
                        ? () => {
                            if (activeImageScope.type === 'prompt') {
                              setActiveImageScope(null);
                              resetLibraryGridScrollPosition();
                              setLibraryView('prompts');
                              return;
                            }
                            const dimension: ExploreDimension =
                              activeImageScope.type === 'cluster'
                                ? 'clusters'
                                : activeImageScope.type === 'model' || activeImageScope.type === 'managedModel'
                                ? 'models'
                                : 'collections';
                            setActiveImageScope(null);
                            setExploreDimension(dimension);
                            resetLibraryGridScrollPosition();
                            setLibraryView(activeImageScope.type === 'managedModel' ? 'models' : 'explore');
                          }
                        : undefined
                    }
                    scopeReturnLabel={
                      activeImageScope
                        ? activeImageScope.type === 'prompt'
                          ? t('libraryGallery.promptLibrary')
                          : activeImageScope.type === 'cluster'
                          ? t('libraryGallery.clusters')
                          : activeImageScope.type === 'model' || activeImageScope.type === 'managedModel'
                          ? t('libraryGallery.models')
                          : t('libraryGallery.collections')
                        : undefined
                    }
                    onOpenAnalytics={() => setIsAnalyticsOpen(true)}
                  />
                )}

                {!relatedImages && libraryView === 'library' && activeImageScope?.type === 'managedModel' && (
                  <div className="mx-5 mb-2 flex items-center justify-between gap-3 rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-gray-100">
                    <span>{displayImages.length} of {scopedImageIds?.size ?? 0} matching files{activeImageScope.managedModel?.mode !== 'total' ? ` · ${activeImageScope.managedModel?.mode}` : ''}</span>
                    <button className="ui-btn-sm" onClick={handleClearOtherModelFilters}>Clear other filters</button>
                  </div>
                )}
                {!relatedImages && libraryView === 'library' && findSimilarGridFilter && (
                  <div className="mx-5 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-gray-100">
                    <div className="min-w-0">
                      <span className="font-medium">Find Similar filter</span>
                      <span className="text-cyan-200/80"> from </span>
                      <span className="inline-block max-w-[320px] truncate align-bottom" title={findSimilarGridFilter.sourceImageName}>
                        {findSimilarGridFilter.sourceImageName}
                      </span>
                      <span className="text-cyan-200/80"> · {displayImages.length} match{displayImages.length === 1 ? '' : 'es'} in current filters</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFindSimilarGridFilter(null);
                        resetLibraryGridScrollPosition();
                        setCurrentPage(1);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-cyan-400/40 px-2 py-1 text-xs font-medium text-cyan-100 transition-colors hover:bg-cyan-500/20"
                    >
                      <X className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  </div>
                )}

                {!relatedImages && libraryView === 'library' && semanticSimilarSourceName && (
                  <div className="mx-5 mb-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-sm text-indigo-100">
                    <div className="min-w-0">
                      <span className="font-medium">Visually similar</span>
                      <span className="text-indigo-200/80"> to </span>
                      <span className="inline-block max-w-[320px] truncate align-bottom" title={semanticSimilarSourceName}>
                        {semanticSimilarSourceName}
                      </span>
                      <span className="text-indigo-200/80">
                        {semanticQueryRunning
                          ? ' · searching…'
                          : ` · ${semanticResultCount} match${semanticResultCount === 1 ? '' : 'es'}`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        clearSemanticQuery();
                        resetLibraryGridScrollPosition();
                        setCurrentPage(1);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-indigo-400/40 px-2 py-1 text-xs font-medium text-indigo-100 transition-colors hover:bg-indigo-500/20"
                    >
                      <X className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  </div>
                )}

              {relatedImages && (
                <div className="mb-3 flex flex-wrap items-center gap-3" role="status">
                  <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 py-1 pl-3 pr-1 text-sm text-cyan-100">
                    <span>{relatedImages.mode === 'session' ? 'Session' : 'Date'} · {relatedImages.label}</span>
                    <button
                      type="button"
                      className="rounded-full p-1 hover:bg-cyan-500/20 focus-visible:outline focus-visible:outline-cyan-400"
                      onClick={closeRelatedImages}
                      aria-label="Remove related images filter and return"
                      title="Return to previous view"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <span className="text-sm text-gray-400">{displayImages.length} {displayImages.length === 1 ? 'image' : 'images'}</span>
                </div>
              )}

              <div className={`flex-1 min-h-0 transition-[filter,opacity] duration-150 ease-out ${libraryContentFocusClass}`}>
                {!relatedImages && libraryView === 'models' ? (
                  canUseModelManager && <ModelsWorkspace />
                ) : relatedImages || libraryView === 'library' ? (
                  shouldShowExcludedSelection ? (
                    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                      <div className="mb-4 rounded-full bg-gray-800 p-6 text-gray-500">
                        <EyeOff size={48} strokeWidth={1.5} />
                      </div>
                      <h3 className="text-xl font-semibold text-gray-200">
                        {excludedSelection.multiple ? t('libraryFolders.excludedFoldersEmpty') : t('libraryFolders.excludedFolderEmpty')}
                      </h3>
                      {excludedSelection.inherited && excludedFolderName && (
                        <p className="mt-2 max-w-sm text-sm text-gray-400">
                          {t('libraryFolders.excludedByFolder', { folder: excludedFolderName })}
                        </p>
                      )}
                      {excludedSelection.blocker !== undefined && (
                        <button
                          type="button"
                          className="mt-6 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 hover:text-gray-950 focus:outline-none focus:ring-4 focus:ring-blue-800"
                          onClick={() => {
                            const path = excludedSelection.blocker;
                            if (path === undefined) return;
                            if (excludedSelection.inherited) {
                              setIsSidebarCollapsed(false);
                              setFolderToReveal({ path });
                            } else {
                              removeExcludedFolder(path);
                            }
                          }}
                        >
                          {excludedSelection.inherited
                            ? t('libraryFolders.goToFolder', { folder: excludedFolderName ?? excludedSelection.blocker })
                            : t('libraryFolders.includeFolderMenu')}
                        </button>
                      )}
                    </div>
                  ) : shouldShowLibraryPlaceholder ? (
                    <div className="flex h-full items-center justify-center text-sm text-gray-500">
                      Loading folder...
                    </div>
                  ) : displayImages.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                      <div className="mb-4 rounded-full bg-gray-800 p-6 text-gray-500">
                        <Search size={48} strokeWidth={1.5} />
                      </div>
                      <h3 className="mb-2 text-xl font-semibold text-gray-200">{relatedImages ? t('librarySearch.noRelatedImagesRemainInTheLibrary') : t('librarySearch.noImagesMatchYourFilters')}</h3>
                      {!relatedImages && (
                        <>
                          <p className="mb-6 max-w-sm text-sm text-gray-400">
                            {t('librarySearch.adjustSearchHelp')}
                          </p>
                          <button
                            onClick={handleClearAllFilters}
                            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 hover:text-gray-950 focus:outline-none focus:ring-4 focus:ring-blue-800"
                          >
                            {t('librarySearch.clearAllFilters')}
                          </button>
                        </>
                      )}
                    </div>
                  ) : viewMode === 'grid' ? (
                        <ImageGrid
                          key={relatedImages ? `related-${relatedImages.mode}-${relatedImages.label}` : 'library'}
                          images={imagesForGrid}
                          onImageClick={handleGalleryImageClick}
                          selectedImages={safeSelectedImages}
                          currentPage={galleryPage}
                          totalPages={totalPages}
                          onPageChange={setGalleryPage}
                          onBatchExport={handleOpenBatchExport}
                          onDeleteSelected={handleDeleteSelectedImages}
                          onImageRenamed={handleImageRenamed} onAddToBoard={window.electronAPI ? handleAddToBoard : undefined}
                          onFindRelated={openRelatedImages}
                          onFindSimilar={(image) => openFindSimilar(image, displayImages, { checkpointMode: 'ignore' })}
                          onFindVisuallySimilar={runVisualSimilar}
                          canFindVisuallySimilar={canFindVisuallySimilar}
                          onOpenImageEditor={(image) => handleOpenImageEditor(image, displayImages)}
                          onOpenComfyUIWorkspace={(image) => openComfyUIWorkflowInWorkspace(image)}
                          groupBy={effectiveImageGroupBy}
                          groupSortOrder={imageGroupingSortOrder}
                          clusterByImageId={clusterByImageId}
                          jumpToGroupRequest={pendingJumpGroupRequest}
                          layout={libraryGridLayout}
                          initialScrollTop={relatedImages ? 0 : libraryGridLayout === 'masonry' ? libraryMasonryScrollTopRef.current : libraryGridScrollTopRef.current}
                          onScrollPositionChange={relatedImages ? undefined : handleLibraryGridScrollPositionChange}
                          scrollResetKey={libraryGridSignature}
                          hasRightSidebar={hasRightSidebar}
                        />
                      ) : (
                        <ImageTable
                          key={relatedImages ? `related-${relatedImages.mode}-${relatedImages.label}` : 'library'}
                          images={imagesForGrid}
                          onImageClick={handleGalleryImageClick}
                          selectedImages={safeSelectedImages}
                          initialScrollTop={relatedImages ? 0 : libraryTableScrollTopRef.current}
                          onScrollPositionChange={relatedImages ? undefined : handleLibraryTableScroll}
                          onBatchExport={handleOpenBatchExport}
                          onImageRenamed={handleImageRenamed} onAddToBoard={window.electronAPI ? handleAddToBoard : undefined}
                          onFindRelated={openRelatedImages}
                          onFindSimilar={(image) => openFindSimilar(image, displayImages, { checkpointMode: 'ignore' })}
                          onFindVisuallySimilar={runVisualSimilar}
                          canFindVisuallySimilar={canFindVisuallySimilar}
                          onOpenImageEditor={(image) => handleOpenImageEditor(image, displayImages)}
                          onOpenComfyUIWorkspace={(image) => handleOpenComfyUIWorkspace(image)}
                          groupBy={effectiveImageGroupBy}
                          groupSortOrder={imageGroupingSortOrder}
                          clusterByImageId={clusterByImageId}
                          jumpToGroupRequest={pendingJumpGroupRequest}
                        />
                  )
                ) : libraryView === 'prompts' ? (
                  <PromptLibrary sourcePromptId={sourcePromptId} onSourcePromptHandled={() => setSourcePromptId(null)} onOpenCanvas={() => setLibraryView('canvas')} onViewSource={handleOpenFileFromDeepLink} onFindImages={prompt => {
                    const query = prompt.trim();
                    handleClearAllFilters();
                    useImageStore.getState().clearFolderSelection();
                    useSemanticStore.getState().clearQuery();
                    useImageStore.getState().clearImageSelection();
                    useImageStore.getState().setPreviewImage(null);
                    setActiveImageScope({ type: 'prompt', id: query, label: query });
                    setCurrentPage(1);
                    resetLibraryGridScrollPosition();
                    setLibraryView('library');
                  }} />
                ) : libraryView === 'explore' ? (
                  <ExploreWorkspace
                    embedded
                    leadingControls={
                      <div className="ui-segmented" role="group" aria-label={t('settings.library.library')}>
                        <button
                          type="button"
                          aria-pressed={false}
                          onClick={() => {
                            resetLibraryGridScrollPosition();
                            setLibraryView('library');
                          }}
                          className="ui-segmented-item"
                        >
                          {t('libraryGallery.all')}
                        </button>
                        {([
                          ['collections', t('libraryGallery.collections')],
                          ['clusters', t('libraryGallery.clusters')],
                          ['models', t('libraryGallery.models')],
                        ] as const).map(([dim, label]) => {
                          const active = exploreDimension === dim;
                          return (
                            <button
                              key={dim}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setExploreDimension(dim)}
                              className={`ui-segmented-item ${active ? 'ui-segmented-item-active text-accent' : ''}`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    }
                    onNavigateToLibrary={() => {
                      resetLibraryGridScrollPosition();
                      setLibraryView('library');
                    }}
                    onFindMatchingPrompts={openModelPromptPicker}
                  />
                ) : libraryView === 'collections' ? (
                  <CollectionsWorkspace
                    filteredImages={collectionFilteredImages}
                    totalImages={collectionTotalImages}
                  >
                    {viewMode === 'grid' ? (
                      <ImageGrid
                        images={imagesForGrid}
                        onImageClick={handleGridImageClick}
                        selectedImages={safeSelectedImages}
                        currentPage={currentPage}
                        totalPages={totalPages}
                        onPageChange={setCurrentPage}
                        onBatchExport={handleOpenBatchExport}
                        onDeleteSelected={handleDeleteSelectedImages}
                        activeCollection={activeCollection}
                        isCollectionsView
                        onImageRenamed={handleImageRenamed} onAddToBoard={window.electronAPI ? handleAddToBoard : undefined}
                        onFindRelated={openRelatedImages}
                        onFindSimilar={(image) => openFindSimilar(image, displayImages, { checkpointMode: 'ignore' })}
                        onFindVisuallySimilar={runVisualSimilar}
                        canFindVisuallySimilar={canFindVisuallySimilar}
                        onOpenImageEditor={(image) => handleOpenImageEditor(image, displayImages)}
                        onOpenComfyUIWorkspace={(image) => handleOpenComfyUIWorkspace(image)}
                        groupBy={effectiveImageGroupBy}
                        groupSortOrder={imageGroupingSortOrder}
                        clusterByImageId={clusterByImageId}
                        jumpToGroupRequest={pendingJumpGroupRequest}
                        initialScrollTop={collectionsGridScrollTopRef.current}
                        onScrollPositionChange={handleCollectionsGridScrollPositionChange}
                        scrollResetKey={collectionsGridSignature}
                        hasRightSidebar={hasRightSidebar}
                      />
                    ) : (
                      <ImageTable
                        images={imagesForGrid}
                        onImageClick={handleGridImageClick}
                        selectedImages={safeSelectedImages}
                        initialScrollTop={collectionsTableScrollTopRef.current}
                        onScrollPositionChange={handleCollectionsTableScroll}
                        onBatchExport={handleOpenBatchExport}
                        activeCollection={activeCollection}
                        isCollectionsView
                        onImageRenamed={handleImageRenamed} onAddToBoard={window.electronAPI ? handleAddToBoard : undefined}
                        onFindRelated={openRelatedImages}
                        onFindSimilar={(image) => openFindSimilar(image, displayImages, { checkpointMode: 'ignore' })}
                        onFindVisuallySimilar={runVisualSimilar}
                        canFindVisuallySimilar={canFindVisuallySimilar}
                        onOpenImageEditor={(image) => handleOpenImageEditor(image, displayImages)}
                        onOpenComfyUIWorkspace={(image) => handleOpenComfyUIWorkspace(image)}
                        groupBy={effectiveImageGroupBy}
                        groupSortOrder={imageGroupingSortOrder}
                        clusterByImageId={clusterByImageId}
                        jumpToGroupRequest={pendingJumpGroupRequest}
                      />
                    )}
                  </CollectionsWorkspace>
                ) : libraryView === 'comfyui' ? (
                  <ComfyUIWorkspace
                    toolbarHost={comfyUIWorkspaceToolbarHost}
                    queueCount={queueCount}
                    image={comfyUIWorkspaceImage}
                    directoryPath={comfyUIWorkspaceImage?.directoryId ? directoryPathById.get(comfyUIWorkspaceImage.directoryId) : undefined}
                    navigationImages={comfyUIWorkspaceNavigationImages}
                    filteredImages={comfyUIWorkspaceFilteredImages}
                    directoryPathByImageId={comfyUIWorkspaceDirectoryPathByImageId}
                    isActive={shouldShowEmbeddedComfyUIView}
                    suspendBrowser={isGeneratingComfyUI}
                    onOpenQueue={() => setIsQueueOpen(true)}
                    onOpenPromptLibrary={() => setLibraryView('prompts')}
                    onViewPromptSource={handleOpenFileFromDeepLink}
                    onOpenSettings={handleOpenGeneratorIntegrations}
                    directories={safeDirectories}
                    applyLibraryFilters={comfyUIWorkspaceApplyLibraryFilters}
                    onApplyLibraryFiltersChange={handleComfyUIWorkspaceApplyLibraryFiltersChange}
                    onInspectImage={(image) => setComfyUIWorkspaceImageId(image.id)}
                    onViewFullMetadata={handleComfyUIWorkspaceViewFullMetadata}
                    onOpenCompare={handleOpenFindSimilarCompare}
                    workflowLoadRequest={comfyUIWorkspaceWorkflowLoadRequest}
                    onWorkflowLoadRequestHandled={(requestId) => {
                      setComfyUIWorkspaceWorkflowLoadRequest((current) =>
                        current?.id === requestId ? null : current
                      );
                    }}
                  />
                ) : libraryView === 'canvas' ? (
                  <React.Suspense fallback={<div className="p-6">Loading Canvas…</div>}><CanvasWorkspace onOpenPromptLibrary={id => { setSourcePromptId(id); setLibraryView('prompts'); }} loading={isStartupHydrating || isLoading} onOpenImage={handleOpenBoardImage} onCompareImages={handleOpenFindSimilarCompare} /></React.Suspense>
                ) : libraryView === 'editor' ? (
                  editorImage ? (
                    <ImageEditorWorkspace
                      image={editorImage}
                      navigationImages={editorNavigationImages}
                      directoryPath={editorDirectoryPath}
                      onBack={() => setLibraryView('library')}
                      onOpenComfyUIWorkflow={(image) => openComfyUIWorkflowInWorkspace(image)}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-gray-950 p-8 text-gray-300">
                      <div className="max-w-md rounded-lg border border-gray-800 bg-gray-900/70 p-6 text-center shadow-xl shadow-black/20">
                        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-accent/30 bg-accent/10 text-accent">
                          <ImageIcon className="h-6 w-6" />
                        </div>
                        <h2 className="text-lg font-semibold text-gray-100">Image Editor</h2>
                        <p className="mt-2 text-sm text-gray-400">
                          Open an image from the library context menu, or start with the current selected image.
                        </p>
                        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
                          <button
                            type="button"
                            onClick={() => editorOpenCandidate && handleOpenImageEditor(editorOpenCandidate, displayImages)}
                            disabled={!editorOpenCandidate}
                            className="inline-flex items-center justify-center rounded-md bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-500 disabled:bg-gray-800 disabled:text-gray-500"
                          >
                            Open Selected Image
                          </button>
                          <button
                            type="button"
                            onClick={() => setLibraryView('library')}
                            className="inline-flex items-center justify-center rounded-md border border-gray-700 px-4 py-2 text-sm font-semibold text-gray-200 hover:bg-gray-800"
                          >
                            Go to Library
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                ) : null}
              </div>

              {(relatedImages || !canvasUIHidden) && (relatedImages || libraryView === 'library' || libraryView === 'comfyui' || libraryView === 'editor' || libraryView === 'canvas' || (libraryView === 'collections' && Boolean(activeCollection))) && (
                <Footer
                  windowsOnly={!relatedImages && (libraryView === 'comfyui' || libraryView === 'canvas')}
                  currentPage={galleryPage}
                  totalPages={totalPages}
                  onPageChange={setGalleryPage}
                  itemsPerPage={itemsPerPage}
                  onItemsPerPageChange={setItemsPerPage}
                  viewMode={viewMode}
                  onViewModeChange={toggleViewMode}
                  libraryGridLayout={libraryGridLayout}
                  onLibraryGridLayoutChange={libraryView === 'library' ? setLibraryGridLayout : undefined}
                  filteredCount={displayImages.length}
                  totalCount={relatedImages ? displayImages.length : libraryView === 'collections' ? collectionTotalImages.length : selectionTotalImages}
                  directoryCount={
                    libraryView === 'collections'
                      ? collectionFilteredDirectoryCount
                      : selectionDirectoryCount
                  }
                  enrichmentProgress={enrichmentProgress}
                  metadataMigrations={metadataMigrations}
                  a1111Progress={a1111Progress}
                  transferProgress={transferProgress}
                  queueCount={queueCount}
                  isQueueOpen={isQueueOpen}
                  onToggleQueue={() => setIsQueueOpen((prev) => !prev)}
                  customText={relatedImages ? undefined : libraryView === 'comfyui' ? 'ComfyUI Workspace' : libraryView === 'editor' ? 'Image Editor' : libraryView === 'canvas' ? 'Canvas' : undefined}
                  windowItems={footerWindowItems}
                  onWindowSelect={(modalId) => {
                    const targetModal = openImageModals.find((modal) => modal.modalId === modalId);
                    if (targetModal?.host === 'inline' && (libraryView === 'comfyui' || libraryView === 'editor')) {
                      setLibraryView('library');
                    }
                    handleActivateImageModal(modalId);
                  }}
                  onWindowClose={handleCloseImageModalFromFooter}
                  showSortControls={!relatedImages && canGroupCurrentImages}
                  sortOrder={sortOrder}
                  onSortOrderChange={imageStoreSetSortOrder}
                  onReshuffle={reshuffle}
                  groupBy={sortOrder === 'relevance' ? 'none' : effectiveImageGroupBy}
                  onGroupByChange={setGroupBy}
                  hidePageSize={isSectionedByEntity}
                />
              )}
            </>
          )}
        </main>

        {openImageModalEntries.filter((modal) => modal.host === 'inline').map((modal) => (
          <ImageModal
            key={modal.modalId}
            modalId={modal.modalId}
            image={modal.image}
            prefetchPrevious={modal.prefetchPrevious}
            prefetchNext={modal.prefetchNext}
            onClose={() => handleCloseImageModal(modal.modalId, modal.image.id)}
            onOpenSavedPrompt={id => {
              handleCloseImageModal(modal.modalId, modal.image.id);
              openSavedPrompt(id);
            }}
            onImageDeleted={handleImageDeleted}
            onImageRenamed={handleImageRenamed}
            currentIndex={modal.currentIndex}
            totalImages={modal.totalImages}
            onNavigateNext={() => handleImageModalNavigate(modal.modalId, 'next')}
            onNavigatePrevious={() => handleImageModalNavigate(modal.modalId, 'previous')}
            onNavigateToIndex={(index) => handleImageModalNavigate(modal.modalId, index)}
            onNavigateNextWrapping={() => handleImageModalNavigate(modal.modalId, 'next', { wrap: true })}
            onNavigateRandom={() => handleImageModalNavigate(modal.modalId, 'random')}
            directoryPath={modal.directoryPath}
            isIndexing={progress && progress.total > 0 && progress.current < progress.total}
            zIndex={modal.zIndex}
            isActive={activeImageModalId === modal.modalId && !modal.isMinimized}
            onActivate={() => handleActivateImageModal(modal.modalId)}
            initialWindowOffset={modal.initialWindowOffset}
            initialWindowState={modal.windowState}
            onWindowStateChange={(windowState) => handleImageModalWindowStateChange(modal.modalId, windowState)}
            isMinimized={modal.isMinimized}
            onMinimize={() => handleMinimizeImageModal(modal.modalId)}
            startSlideshow={modal.startSlideshow}
            closeOnSlideshowExit={modal.closeOnSlideshowExit}
            diagnosticsFlowId={modal.diagnosticsFlowId}
            onSlideshowStartAcknowledged={() => handleSlideshowStartAcknowledged(modal.modalId)}
            onFindRelated={(image, mode) => {
              openRelatedImages(image, mode);
              handleMinimizeImageModal(modal.modalId);
            }}
            onFindSimilar={(image) => openFindSimilar(image, resolveModalNavigationImages(modal))}
            onOpenComfyUIWorkflow={(image) => handleOpenComfyUIWorkflowFromImageModal(modal.modalId, image)}
            onOpenImageEditor={(image) => handleOpenImageEditorFromImageModal(modal.modalId, image, resolveModalNavigationImages(modal))}
            onOpenTextureMap={(image) => openTextureMap(modal.image.id, image)}
            onOpenLineageImage={(image) => openLineageImage(modal.image.id, image)}
          />
        ))}

        {hasActiveVisibleImageModal && (
          <div
            className="fixed inset-0 z-[54] bg-transparent"
            onClick={handleDeactivateImageModal}
            aria-hidden="true"
          />
        )}

        <ChangelogModal
          isOpen={isChangelogModalOpen}
          onClose={handleCloseChangelog}
          currentVersion={currentVersion}
        />

        <TrialExtensionModal
          isOpen={isTrialExtensionModalOpen}
          onClose={() => setIsTrialExtensionModalOpen(false)}
        />

        <UpdateNotificationModal
          isOpen={updateModalState.isOpen}
          status={updateModalState.status}
          update={updateModalState.update}
          progress={updateModalState.progress}
          error={updateModalState.error}
          onClose={handleCloseUpdateModal}
          onDownload={handleDownloadUpdate}
          onSkip={handleSkipUpdate}
          onInstallNow={handleInstallUpdateNow}
        />

        <Analytics
          isOpen={isAnalyticsOpen}
          onClose={() => setIsAnalyticsOpen(false)}
        />

        <ProOnlyModal
          isOpen={proModalOpen}
          onClose={closeProModal}
          feature={proModalFeature}
          isTrialActive={isTrialActive}
          daysRemaining={trialDaysRemaining}
          canStartTrial={canStartTrial}
          onStartTrial={startTrial}
          isExpired={isExpired}
          isPro={isPro}
        />

        <ModelPromptPickerModal
          isOpen={modelPromptPickerState !== null}
          modelName={modelPromptPickerState?.modelName ?? null}
          groups={modelPromptPickerState?.groups ?? []}
          onClose={closeModelPromptPicker}
          onSelect={handleSelectModelPromptGroup}
        />

        <FindSimilarModal
          isOpen={findSimilarState !== null}
          sourceImage={findSimilarState?.sourceImage ?? null}
          allImages={safeImages}
          currentViewImages={findSimilarState?.currentViewImages}
          initialCriteria={findSimilarState?.initialCriteria}
          onClose={closeFindSimilar}
          onOpenImage={handleOpenImageInResultSet}
          onApplyGridFilter={handleApplyFindSimilarGridFilter}
        />

        {/* Generate Modals */}
        {isA1111GenerateModalOpen && (
          <A1111GenerateModal
            isOpen={isA1111GenerateModalOpen}
            onClose={() => {
              setIsA1111GenerateModalOpen(false);
              setSelectedImageForGeneration(null);
            }}
            image={selectedImageForGeneration || createDummyImage()}
            onGenerate={async (params: A1111GenerationParams) => {
              const imageToUse = selectedImageForGeneration || createDummyImage();
              const customMetadata: Partial<BaseMetadata> = {
                prompt: params.prompt,
                negativePrompt: params.negativePrompt,
                cfg_scale: params.cfgScale,
                steps: params.steps,
                seed: params.randomSeed ? -1 : params.seed,
                width: params.width,
                height: params.height,
                model: params.model || imageToUse.metadata?.normalizedMetadata?.model,
                ...(params.sampler ? { sampler: params.sampler } : {}),
              };
              await generateWithA1111(imageToUse, customMetadata, params.numberOfImages);
              setIsA1111GenerateModalOpen(false);
              setSelectedImageForGeneration(null);
            }}
            isGenerating={isGeneratingA1111}
          />
        )}

        {isComfyUIGenerateModalOpen && (
          <ComfyUIGenerateModal
            isOpen={isComfyUIGenerateModalOpen}
            onClose={() => {
              setIsComfyUIGenerateModalOpen(false);
              setSelectedImageForGeneration(null);
            }}
            image={selectedImageForGeneration || createDummyImage()}
            onGenerate={async (params: ComfyUIGenerationParams) => {
              const imageToUse = selectedImageForGeneration || createDummyImage();
              const customMetadata: Partial<BaseMetadata> = {
                prompt: params.prompt,
                negativePrompt: params.negativePrompt,
                cfg_scale: params.cfgScale,
                steps: params.steps,
                seed: params.randomSeed ? -1 : params.seed,
                width: params.width,
                height: params.height,
                batch_size: params.numberOfImages,
                model: params.model?.name || imageToUse.metadata?.normalizedMetadata?.model,
                ...(params.sampler ? { sampler: params.sampler } : {}),
                ...(params.scheduler ? { scheduler: params.scheduler } : {}),
              };
              await generateWithComfyUI(imageToUse, {
                customMetadata,
                overrides: {
                  model: params.model || undefined,
                  loras: params.loras,
                },
                workflowMode: params.workflowMode,
                sourceImagePolicy: params.sourceImagePolicy,
                advancedPromptJson: params.advancedPromptJson,
                advancedWorkflowJson: params.advancedWorkflowJson,
                maskFile: params.maskFile,
              });
              setIsComfyUIGenerateModalOpen(false);
              setSelectedImageForGeneration(null);
            }}
            isGenerating={isGeneratingComfyUI}
          />
        )}
      </div>
    </div>
    </React.Profiler>
  );
}
