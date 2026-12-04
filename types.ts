import type {
  ImageMetadata as SharedImageMetadata,
  InvokeAIMetadata as SharedInvokeAIMetadata,
  Automatic1111Metadata as SharedAutomatic1111Metadata,
  ComfyUINode as SharedComfyUINode,
  ComfyUIWorkflow as SharedComfyUIWorkflow,
  ComfyUIPrompt as SharedComfyUIPrompt,
  ComfyUIMetadata as SharedComfyUIMetadata,
  SwarmUIMetadata as SharedSwarmUIMetadata,
  EasyDiffusionMetadata as SharedEasyDiffusionMetadata,
  EasyDiffusionJson as SharedEasyDiffusionJson,
  MidjourneyMetadata as SharedMidjourneyMetadata,
  NijiMetadata as SharedNijiMetadata,
  ForgeMetadata as SharedForgeMetadata,
  DalleMetadata as SharedDalleMetadata,
  DreamStudioMetadata as SharedDreamStudioMetadata,
  FireflyMetadata as SharedFireflyMetadata,
  DrawThingsMetadata as SharedDrawThingsMetadata,
  FooocusMetadata as SharedFooocusMetadata,
  SDNextMetadata as SharedSDNextMetadata,
  LoRAInfo as SharedLoRAInfo,
  BaseMetadata as SharedBaseMetadata,
  ThumbnailStatus as SharedThumbnailStatus,
  ImageRating as SharedImageRating,
} from './packages/metadata-engine/src/core/types';

import * as sharedCoreTypes from './packages/metadata-engine/src/core/types';

export interface ExportBatchProgress {
  exportId: string | null;
  mode: 'folder' | 'zip';
  total: number;
  processed: number;
  exportedCount: number;
  failedCount: number;
  stage: 'copying' | 'finalizing' | 'done' | 'canceled';
}

export type MetadataExportPolicy = 'preserve' | 'strip' | 'metahub_standard';
export type ExportScope = 'single' | 'selected' | 'filtered' | 'folder';
export type ExportTargetFormat = 'original' | 'png';

export interface ComfyUIViewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ComfyUIViewState {
  url: string;
  title: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  visible: boolean;
  lastLoadFailed?: boolean;
}

export interface ComfyUIViewResult {
  success: boolean;
  state?: ComfyUIViewState;
  error?: string;
}

export interface ComfyUITextTarget {
  hasSelection?: boolean;
  token: string;
  nodeId: string;
  nodeTitle: string;
  field: string;
  preview: string;
}
export interface ComfyUITextResult {
  success: boolean;
  code?: 'unavailable' | 'unsupported' | 'selection' | 'conflict' | 'invalid';
  message?: string;
  targets: ComfyUITextTarget[];
}

export interface ComfyUIViewWorkflowLoadResult extends ComfyUIViewResult {
  loadedInNewTab?: boolean;
  fallbackUsed?: boolean;
  message?: string;
}

export interface ComfyUIViewLoadFailure {
  errorCode: number;
  errorDescription: string;
  url: string;
}

// Read-only ComfyUI WebSocket event observed inside the embedded view and relayed
// to the renderer. 'json' carries a parsed ComfyUI message (progress/executing/…);
// 'binary' carries a preview-image frame as raw bytes.
export type ComfyEmbeddedWsMessage =
  | { kind: 'json'; payload: { type?: string; data?: Record<string, unknown> } }
  | { kind: 'binary'; buffer: ArrayBuffer | Uint8Array };

export interface ExportFileDescriptor {
  imageId?: string;
  directoryPath: string;
  relativePath: string;
  effectiveMetadata?: BaseMetadata | null;
}

export interface ExportBatchRequest {
  files: ExportFileDescriptor[];
  exportId?: string;
  overwriteConfirmed?: boolean;
  metadataPolicy?: MetadataExportPolicy;
  applyShadowEdits?: boolean;
  scope?: ExportScope;
  targetFormat?: ExportTargetFormat;
}

export interface ImageAdjustments {
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
}

export type ImageEditRotation = 0 | 90 | 180 | 270;
export type ImageEditCropAspect = 'free' | 'original' | '1:1' | '4:3' | '3:2' | '16:9' | '9:16';

export interface ImageEditTransform {
  rotation: ImageEditRotation;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

export interface ImageEditCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageEditCrop {
  enabled: boolean;
  aspect: ImageEditCropAspect;
  rect: ImageEditCropRect | null;
}

export interface ImageEditResize {
  enabled: boolean;
  width: number;
  height: number;
  lockAspectRatio: boolean;
}

export interface ImageEditEffects {
  sharpen: number;
  blur: number;
}

export interface ImageEditRecipe {
  adjustments: ImageAdjustments;
  transform: ImageEditTransform;
  crop: ImageEditCrop;
  resize: ImageEditResize;
  effects: ImageEditEffects;
}

export type ImageEditorTool =
  | 'select'
  | 'color-picker'
  | 'crop'
  | 'rectangle'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'freehand'
  | 'text'
  | 'step'
  | 'highlight'
  | 'blur'
  | 'pixelate'
  | 'spotlight'
  | 'magnify';

export type ImageEditorObjectType =
  | 'rectangle'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'freehand'
  | 'text'
  | 'step'
  | 'highlight'
  | 'blur'
  | 'pixelate'
  | 'spotlight'
  | 'magnify';

export type ImageEditorBackgroundKind = 'transparent' | 'color' | 'gradient';

export interface ImageEditorBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImageEditorPoint {
  x: number;
  y: number;
}

export interface ImageEditorObjectStyle {
  strokeColor: string;
  fillColor: string;
  textColor: string;
  strokeWidth: number;
  fontSize: number;
  fontFamily: string;
  opacity: number;
}

export interface ImageEditorObject {
  id: string;
  type: ImageEditorObjectType;
  bounds: ImageEditorBounds;
  points?: ImageEditorPoint[];
  text?: string;
  stepNumber?: number;
  zIndex: number;
  style: ImageEditorObjectStyle;
}

export interface ImageEditorBackground {
  kind: ImageEditorBackgroundKind;
  color: string;
  gradientFrom: string;
  gradientTo: string;
  margin: number;
  padding: number;
  smartPadding: boolean;
  roundedCorner: number;
  shadowRadius: number;
}

export interface ImageEditorDocument {
  sourceImageId: string;
  sourceName: string;
  sourceDimensions: { width: number; height: number };
  canvasDimensions: { width: number; height: number };
  recipe: ImageEditRecipe;
  background: ImageEditorBackground;
  objects: ImageEditorObject[];
  selectedObjectIds: string[];
}

export interface ImageEditorHistoryEntry {
  id: string;
  label: string;
  document: ImageEditorDocument;
}

export interface ImageEditorExportOptions {
  flatten: boolean;
  includeMetadata: boolean;
}

export type ImageEditSaveMode = 'save_as' | 'overwrite';

export interface ImageEditSaveResult {
  success: boolean;
  mode: ImageEditSaveMode;
  path?: string;
  image?: IndexedImage;
  error?: string;
}

export type WatchedFile = {
  name: string;
  path: string;
  lastModified: number;
  contentModifiedMs?: number;
  size: number;
  type: string;
  forceReindex?: boolean;
  initialScan?: boolean;
  provenanceBytesChanged?: boolean;
  sidecarChanged?: boolean;
  /** Native watcher detected a replacement or a revision not reflected in size/mtime. */
  forceReindexUnchanged?: boolean;
};

export type IndexedImageTransferMode = 'copy' | 'move';

export interface IndexedImageTransferProgress {
  transferId: string | null;
  mode: IndexedImageTransferMode;
  total: number;
  processed: number;
  transferredCount: number;
  failedCount: number;
  stage: 'copying' | 'finalizing' | 'done';
  statusText?: string;
}

export interface IndexedImageTransferResultItem {
  sourceDirectoryPath: string;
  sourceRelativePath: string;
  destinationDirectoryPath: string;
  destinationRelativePath: string;
  destinationAbsolutePath: string;
  fileName: string;
  size?: number;
  lastModified?: number;
  birthtimeMs?: number;
  type?: string;
  provenance?: {
    enabled: boolean;
    available?: boolean;
    pending?: boolean;
    error?: string;
    operation?: {
      operationId: string;
      kind: IndexedImageTransferMode;
      state: string;
      result?: {
        mapping?: {
          assetId: string;
          revisionId: string;
          locationId: string;
          rootId: string;
          relativePath: string;
        } | null;
      } | null;
    };
  };
}

export interface UpdateReleaseNote {
  version?: string;
  note: string;
}

export interface UpdateNotificationPayload {
  version: string;
  manualDownload?: boolean;
  releaseName?: string;
  releaseNotes?: string | UpdateReleaseNote[];
  releaseDate?: string;
  changelogUrl?: string;
}

export interface UpdateDownloadProgress {
  percent: number;
  transferred?: number;
  total?: number;
  bytesPerSecond?: number;
}

export interface PerformanceTraceEvent {
  id: string;
  name: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  detail?: Record<string, unknown>;
}

export interface PerformanceSummaryEntry {
  name: string;
  count: number;
  lastMs: number;
  minMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

export interface PerformanceDiagnosticsApi {
  isEnabled: () => boolean;
  getEvents: (limit?: number) => PerformanceTraceEvent[];
  getSummary: () => PerformanceSummaryEntry[];
  printSummary: () => void;
  clear: () => void;
  setConsoleLogging: (enabled: boolean) => void;
}

export interface WatchedFileRemovalPayload {
  directoryId: string;
  files: Array<{ path: string; name: string; relativePath?: string }>;
  folders: Array<{ path: string; name: string; relativePath?: string }>;
}

export interface ElectronReadFilesBatchArgs {
  filePaths: string[];
  maxFileBytes?: number;
  maxTotalBytes?: number;
  reason?: string;
}

export interface ElectronReadFilesBatchItem {
  success: boolean;
  data?: Buffer;
  path: string;
  error?: string;
  errorType?: string;
  errorCode?: string;
}

export interface ThumbnailCacheCandidate {
  requestId: string;
  thumbnailId: string;
  legacyThumbnailId?: string;
  imageId?: string;
  originalRelativePath?: string;
  lastModified?: number;
  contentModifiedMs?: number;
  fileSize?: number;
  algorithmVersion?: string;
}

export interface ThumbnailCacheResolveResult {
  hit: boolean;
  url?: string;
  thumbnailId?: string;
  extension?: string;
  source?: 'manifest' | 'filesystem';
  legacy?: boolean;
}

export interface ThumbnailCacheBatchStats {
  requested: number;
  hits: number;
  misses: number;
  durationMs: number;
}

export interface ThumbnailGenerateToCacheRequest extends ThumbnailCacheCandidate {
  filePath: string;
  maxEdge?: number;
  quality?: number;
}

export type CivitaiLookupResult =
  | { status: 'found'; modelId: number; versionId: number }
  | { status: 'notFound' }
  | { status: 'unavailable' };

export interface CivitaiLookupQuery {
  hash?: string;
  versionId?: number;
}

export type ModelLibraryCivitaiFetchResult =
  | { status: 'found'; metadata: import('./services/modelLibrary/types').CivitaiModelMetadata }
  | { status: 'notFound' }
  | { status: 'unavailable' };

export interface DesktopRuntimeInfo {
  isPortable: boolean;
  userDataPath: string;
  autoUpdateSupported: boolean;
}

export type LicensePlan = 'lifetime' | 'monthly' | 'annual';

export type LicenseTier = 'pro' | 'teams';

export interface LicenseClientStatus {
  authorized: boolean;
  licenseStatus: 'free' | 'pro' | 'lifetime';
  plan: LicensePlan | null;
  tier?: LicenseTier | null;
  orgName?: string | null;
  seatLimit?: number | null;
  licenseEmail: string | null;
  expiresAt: string | null;
  refreshAfter: string | null;
  migrationRequired: boolean;
  message: string | null;
}

export interface LicenseActivationResult {
  activated: boolean;
  status: LicenseClientStatus;
}

export interface TrialActivationResult {
  success: boolean;
  activated: boolean;
  trialStartDate: number | null;
  error?: string;
}

export interface TrialExtensionActivationResult {
  success: boolean;
  trialExtensionStartDate: number | null;
  error?: string;
}

export type LibraryView = 'library' | 'prompts' | 'explore' | 'models' | 'collections' | 'comfyui' | 'editor' | 'canvas';

export interface ElectronAPI {
  comparison?: import('./services/comparisonContracts').ComparisonBridge;
  team?: {
    detectWorkspace: (rootPath: string) => Promise<{ success: boolean; data?: { manifest: import('./services/team/teamWorkspaceTypes').TeamWorkspaceManifest; rootPath: string } | null; code?: string; error?: string }>;
    initWorkspace: (args: { rootPath: string; name?: string; profile?: Partial<import('./services/team/teamWorkspaceTypes').TeamMemberProfile> }) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamWorkspaceSummary; code?: string; error?: string }>;
    openWorkspace: (args: { rootPath: string; profile?: Partial<import('./services/team/teamWorkspaceTypes').TeamMemberProfile> }) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamWorkspaceSummary; code?: string; error?: string }>;
    closeWorkspace: (workspaceId: string) => Promise<{ success: boolean; data?: null; code?: string; error?: string }>;
    listWorkspaces: () => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamWorkspaceSummary[]; code?: string; error?: string }>;
    getProfile: () => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamMemberProfile; code?: string; error?: string }>;
    updateProfile: (profile: Partial<Pick<import('./services/team/teamWorkspaceTypes').TeamMemberProfile, 'displayName' | 'initials' | 'color'>>) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamMemberProfile; code?: string; error?: string }>;
    queueOp: (args: { workspaceId: string; op: import('./services/team/teamWorkspaceTypes').TeamOpInput; flushNow?: boolean }) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamOpEvent; code?: string; error?: string }>;
    flushOps: (workspaceId: string) => Promise<{ success: boolean; data?: { filename: string; batchId: string; opCount: number } | null; code?: string; error?: string }>;
    syncNow: (workspaceId?: string) => Promise<{ success: boolean; data?: unknown; code?: string; error?: string }>;
    listOps: (workspaceId: string) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamOpEvent[]; code?: string; error?: string }>;
    listAssetIdentities: (workspaceId: string) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').WorkspaceAssetIdentity[]; code?: string; error?: string }>;
    upsertAssetIdentities: (args: { workspaceId: string; identities: import('./services/team/teamWorkspaceTypes').WorkspaceAssetIdentity[] }) => Promise<{ success: boolean; data?: null; code?: string; error?: string }>;
    listPrompts: (workspaceId: string) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamSharedPrompt[]; code?: string; error?: string }>;
    savePrompt: (args: { workspaceId: string; prompt: import('./services/team/teamWorkspaceTypes').TeamSharedPromptInput }) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamSharedPrompt; code?: string; error?: string }>;
    deletePrompt: (args: { workspaceId: string; promptId: string }) => Promise<{ success: boolean; data?: { id: string; deleted: boolean }; code?: string; error?: string }>;
    listBoards: (workspaceId: string) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamBoardSummary[]; code?: string; error?: string }>;
    loadBoard: (args: { workspaceId: string; boardId: string }) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamBoardEnvelope | null; code?: string; error?: string }>;
    saveBoard: (args: { workspaceId: string; boardId?: string; name: string; document: Record<string, unknown>; expectedRevision?: number; expectedHash?: string | null; forceOverwrite?: boolean }) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamBoardSaveResult; code?: string; error?: string }>;
    deleteBoard: (args: { workspaceId: string; boardId: string }) => Promise<{ success: boolean; data?: { boardId: string; deleted: boolean }; code?: string; error?: string }>;
    readModelsManifest: (workspaceId: string) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamModelsManifest | null; code?: string; error?: string }>;
    writeModelsManifest: (args: { workspaceId: string; models: import('./services/team/teamWorkspaceTypes').TeamExpectedModelEntry[] }) => Promise<{ success: boolean; data?: import('./services/team/teamWorkspaceTypes').TeamModelsManifest; code?: string; error?: string }>;
    writeAuditReports: (args: { destDir: string; csvContent?: string; jsonContent?: string; htmlContent?: string }) => Promise<{ success: boolean; data?: { written: string[] }; code?: string; error?: string }>;
    saveTextFile: (args: { title?: string; defaultPath?: string; filters?: Array<{ name: string; extensions: string[] }>; content: string }) => Promise<{ success: boolean; data?: { saved: boolean; filePath: string | null }; code?: string; error?: string }>;
    pickAndReadFeedback: () => Promise<{ success: boolean; data?: { filePath: string; content: string } | null; code?: string; error?: string }>;
    buildThumbnailDataUrl: (args: { filePath: string; maxEdge?: number; quality?: number }) => Promise<{ success: boolean; data?: string; code?: string; error?: string }>;
    onWorkspaceUpdated: (callback: (summary: import('./services/team/teamWorkspaceTypes').TeamWorkspaceSummary) => void) => () => void;
  };
  boardsPickExternalFile?: (input: string | { boardId: string; defaultPath?: string }) => Promise<import('./services/boards/types').BoardApiResult<string | null>>;
  boardsAuthorizeDroppedFile?: (boardId: string, file: File) => Promise<import('./services/boards/types').BoardApiResult<string>>;
  boardsRevokeExternalAccess?: (input: string | { boardId: string; filePath?: string }) => Promise<import('./services/boards/types').BoardApiResult<null>>;
  boardsStatFile?: (input: { boardId: string; filePath: string }) => Promise<import('./services/boards/types').BoardApiResult<{ size: number; mtimeMs: number; birthtimeMs?: number; isDirectory?: boolean }>>;
  boardsReadFile?: (input: { boardId: string; filePath: string }) => Promise<import('./services/boards/types').BoardApiResult<Uint8Array | ArrayBuffer>>;
  boardsResolveMediaUrl?: (input: { boardId: string; filePath: string }) => Promise<import('./services/boards/types').BoardApiResult<string>>;
  boardsReadMediaMetadata?: (input: { boardId: string; filePath: string }) => Promise<import('./services/boards/types').BoardApiResult<{ video?: any; audio?: any }>>;
  boardsReadModel3DMetadata?: (input: { boardId: string; filePath: string }) => Promise<import('./services/boards/types').BoardApiResult<any>>;
  boardsGenerateThumbnail?: (input: { boardId: string; filePath: string; maxEdge?: number; quality?: number }) => Promise<import('./services/boards/types').BoardApiResult<{ data: Uint8Array | ArrayBuffer; mimeType: string }>>;
  boardsExrInspect?: (input: { boardId: string; filePath: string }) => Promise<import('./services/boards/types').BoardApiResult<import('./services/exr/contracts').ExrAssetInfo>>;
  boardsExrPreview?: (input: { boardId: string; request: import('./services/exr/contracts').ExrPreviewRequest }) => Promise<import('./services/boards/types').BoardApiResult<import('./services/exr/contracts').ExrPreviewResult>>;
  boardsLinkPreview?: (url: string) => Promise<import('./services/boards/types').BoardApiResult<{ title: string; imageData?: string }>>;
  boardsFonts?: () => Promise<import('./services/boards/types').BoardApiResult<string[]>>;
  boardsList?: () => Promise<import('./services/boards/types').BoardApiResult<import('./services/boards/types').BoardSummary[]>>;
  boardsReferenceBaseline?: () => Promise<import('./services/boards/types').BoardApiResult<string[]>>;
  boardsLoad?: (id: string) => Promise<import('./services/boards/types').BoardApiResult<import('./services/boards/types').BoardDocument>>;
  boardsSave?: (input: { document: import('./services/boards/types').BoardDocument; expectedRevision: number }) => Promise<import('./services/boards/types').BoardApiResult<import('./services/boards/types').BoardDocument>>;
  boardsRemove?: (input: { id: string; expectedRevision: number }) => Promise<import('./services/boards/types').BoardApiResult<null>>;
  boardsRemapReferences?: (remaps: import('./services/boards/types').BoardReferenceRemap[]) => Promise<import('./services/boards/types').BoardApiResult<null>>;
  boardsFlush?: () => Promise<import('./services/boards/types').BoardApiResult<null>>;
  boardsSetDirty?: (dirty: boolean) => void;
  boardsFlushAcknowledged?: (requestId: string, result: { success: boolean; error?: string }) => void;
  onBoardsFlushRequested?: (callback: (requestId: string) => void) => () => void;
  onBoardsCloseCancelled?: (callback: () => void) => () => void;
  boardsImport?: () => Promise<import('./services/boards/types').BoardApiResult<import('./services/boards/types').BoardDocument | null>>;
  boardsExport?: (document: import('./services/boards/types').BoardDocument) => Promise<import('./services/boards/types').BoardApiResult<{ exported: true } | null>>;
  boardsExportPng?: (input: { html: string; width: number; height: number; scale: number; name: string }) => Promise<import('./services/boards/types').BoardApiResult<{ exported: true } | null>>;
  boardsReadClipboard?: () => Promise<import('./services/boards/types').BoardApiResult<string>>;
  exr: import('./services/exr/contracts').ExrAPI;
  enrichmentMemoryDiagnosticsEnabled?: boolean;
  reportEnrichmentMemory?: (sample: {
    event: 'start' | 'checkpoint' | 'complete' | 'cancelled';
    processed: number;
    total: number;
    chunks?: number;
    heapUsedBytes?: number;
  }) => void;
  trashFile: (filename: string, userDataContext?: StableUserDataOperationContext) => Promise<{
    success: boolean;
    error?: string;
    permanentDeleteToken?: string;
    primaryDeleted?: boolean;
    remainingFileCount?: number;
  }>;
  confirmPermanentDelete: (args: { tokens: string[] }) => Promise<{
    success: boolean;
    cancelled: boolean;
    deletedTokens: string[];
    failedTokens: string[];
    error?: string;
  }>;
  renameFile: (
    oldName: string,
    newName: string,
    userDataContext?: StableUserDataOperationContext,
  ) => Promise<{ success: boolean; error?: string }>;
  setCurrentDirectory: (dirPath: string) => Promise<{ success: boolean; error?: string }>;
  updateAllowedPaths: (paths: string[]) => Promise<{ success: boolean; error?: string }>;
  showDirectoryDialog: () => Promise<{ success: boolean; path?: string; name?: string; canceled?: boolean; error?: string }>;
  modelLibrarySetRoots: (roots: string[]) => Promise<{ success: boolean; error?: string }>;
  modelStorageOverview: () => Promise<{ success: boolean; data?: import('./services/modelLibrary/types').ModelStorageOverview; error?: string }>;
  prepareModelRemoval: (args: { locationIds: string[] }) => Promise<{ success: boolean; plan?: import('./services/modelLibrary/types').ModelRemovalPlan; error?: string }>;
  executeModelRemoval: (args: { planId: string }) => Promise<{ success: boolean; result?: import('./services/modelLibrary/types').ModelRemovalResult; error?: string }>;
  modelManagerPublish: (state: import('./services/modelLibrary/types').ModelManagerSnapshot) => Promise<{ success: boolean; error?: string }>;
  modelManagerLoadPreferences: () => Promise<(Pick<import('./services/modelLibrary/types').ModelManagerSnapshot, 'sources' | 'localMetadata' | 'watches' | 'hfWatches' | 'intervalHours'> & { identities?: import('./services/modelLibrary/types').ModelCatalog }) | null>;
  modelManagerGetState: () => Promise<import('./services/modelLibrary/types').ModelManagerSnapshot | null>;
  modelManagerCommand: (command: import('./services/modelLibrary/types').ModelManagerCommand) => Promise<import('./services/modelLibrary/types').ModelCommandResult>;
  modelManagerCommandResult: (requestId: string, result: import('./services/modelLibrary/types').ModelCommandResult) => Promise<void>;
  modelManagerHuggingFace: (args: { repoId: string; revision: string; filePath?: string; requestId: string }) => Promise<import('./services/modelLibrary/types').ModelCommandResult & { cancelled?: boolean; retryAfterMs?: number }>;
  modelManagerHuggingFaceWatch: (args: { repoId: string; revision: string; watchedDirectory: string; recursive: boolean; linkedPaths: string[]; requestId: string }) => Promise<{ success: boolean; snapshot?: import('./services/modelLibrary/types').HuggingFaceRemoteSnapshot; error?: string; cancelled?: boolean; retryAfterMs?: number }>;
  onModelManagerState: (callback: (state: import('./services/modelLibrary/types').ModelManagerSnapshot) => void) => () => void;
  onModelManagerCommand: (callback: (payload: { requestId: string; command: import('./services/modelLibrary/types').ModelManagerCommand }) => void) => () => void;
  modelManagerRemote: (args: { kind: 'model' | 'version' | 'examples' | 'hash' | 'cover'; id: number | string; requestId: string }) => Promise<{ success: boolean; error?: string; cancelled?: boolean; notFound?: boolean; retryAfterMs?: number; modelName?: string; versions?: import('./services/modelLibrary/types').RemoteModelVersion[]; metadata?: import('./services/modelLibrary/types').CivitaiModelMetadata; examples?: import('./services/modelLibrary/types').ModelExample[] }>;
  modelManagerCancelRemote: (requestId: string) => Promise<void>;
  modelManagerStoreMedia: (value: string) => Promise<{ success: boolean; reference?: string; error?: string }>;
  modelManagerSetEnabled: (enabled: boolean) => Promise<{ success: boolean }>;
  modelManagerImportMedia: () => Promise<{ success: boolean; cancelled?: boolean; error?: string; preview?: string; name?: string }>;
  modelLibraryScan: (sources: Array<{ id: string; path: string; recursive?: boolean }>) => Promise<{ success: boolean; results?: Array<{ sourceId: string; locations: Array<{ sourceId: string; relativePath: string; absolutePath: string; fileName: string; size: number; createdAt: number | null; modifiedAt: number | null }>; error?: string }>; error?: string }>;
  modelLibraryReadMetadata: (filePath: string) => Promise<{ success: boolean; metadata?: import('./services/modelLibrary/types').ModelFileMetadata; error?: string }>;
  modelLibraryHash: (args: { filePath: string; requestId: string }) => Promise<{ success: boolean; sha256?: string; size?: number; modifiedAt?: number | null; cancelled?: boolean; error?: string }>;
  modelLibraryCancelHash: (requestId: string) => Promise<{ success: boolean; error?: string }>;
  onModelLibraryHashProgress: (callback: (progress: { requestId: string; bytesProcessed: number; totalBytes: number }) => void) => () => void;
  modelLibraryRevealLocation: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  modelInspectorOpen: (payload: { items: import('./services/modelLibrary/types').ModelInspectorItem[]; selectedId: string | null }) => Promise<{ success: boolean; existing?: boolean; error?: string }>;
  modelInspectorSyncCollection: (payload: { items: import('./services/modelLibrary/types').ModelInspectorItem[] }) => Promise<{ success: boolean; error?: string }>;
  modelInspectorSyncSelection: (selectedId: string | null) => Promise<{ success: boolean; ignored?: boolean; error?: string }>;
  modelInspectorReady: () => Promise<{ success: boolean; error?: string }>;
  modelInspectorWindowAction: (action: 'focus' | 'close' | 'toggle-always-on-top') => Promise<{ success: boolean; isAlwaysOnTop?: boolean; error?: string }>;
  modelInspectorNavigate: (direction: 'previous' | 'next') => Promise<{ success: boolean; error?: string }>;
  modelInspectorSelect: (selectedId: string) => Promise<{ success: boolean; error?: string }>;
  modelInspectorSetFollowSelection: (followSelection: boolean) => Promise<{ success: boolean; error?: string }>;
  modelInspectorUpdateItem: (payload: { locationId: string; item: import('./services/modelLibrary/types').ModelInspectorItem }) => Promise<{ success: boolean; error?: string }>;
  onModelInspectorSnapshot: (callback: (snapshot: import('./services/modelLibrary/types').ModelInspectorSnapshot) => void) => () => void;
  onModelInspectorItemUpdated: (callback: (item: import('./services/modelLibrary/types').ModelInspectorItem) => void) => () => void;
  showSaveDialog: (options: { title?: string; defaultPath?: string; filters?: { name: string; extensions: string[] }[] }) => Promise<{ success: boolean; path?: string; canceled?: boolean; error?: string }>;
  showItemInFolder: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  openCacheLocation: () => Promise<{ success: boolean; error?: string }>;
  listSubfolders: (folderPath: string) => Promise<{ success: boolean; subfolders?: { name: string; path: string; realPath?: string }[]; error?: string }>;
  createSubfolder: (parentPath: string, folderName: string) => Promise<{ success: boolean; folder?: { name: string; path: string; realPath?: string }; error?: string }>;
  listDirectoryFiles: (args: { dirPath: string; recursive?: boolean; provenanceRootPath?: string }) => Promise<{
    success: boolean;
    files?: { name: string; lastModified: number; size: number; type: string; birthtimeMs?: number; contentModifiedMs?: number }[];
    error?: string;
  }>;
  provenanceBackfillControl: (action: 'pause' | 'resume') => Promise<{ success: boolean; enabled: boolean; paused?: boolean; error?: string }>;
  onProvenanceIdentitiesAssigned: (callback: (payload: {
    rootId: string;
    rootPath: string;
    mappings: Array<{
      relativePath: string;
      relativePathKey: string;
      assetId: string;
      revisionId: string;
      locationId: string;
      observationVersion?: number;
    }>;
  }) => void) => () => void;
  stableUserDataStatus: () => Promise<StableUserDataStatus>;
  stableUserDataSync: (args: { entries: StableUserDataSyncEntry[] }) => Promise<StableUserDataIpcResult<StableUserDataSyncResult[]>>;
  stableUserDataMutate: (input: StableUserDataMutationInput) => Promise<StableUserDataIpcResult<StableUserDataRecord>>;
  stableUserDataReserveLegacyMutation: (input: {
    mutationId: string;
    domain: StableUserDataDomain;
    legacyImageId: string;
    patch: UserDataSemanticPatch;
  }) => Promise<StableUserDataIpcResult<{ mutationId: string; sequence: number; state: string }>>;
  stableUserDataFinalizeLegacyMutation: (input: {
    mutationId: string;
    sourceVersion: number;
    payload: Record<string, unknown> | null;
    tombstone: boolean;
  }) => Promise<StableUserDataIpcResult<{ mutationId: string; sequence: number; state: string; record?: StableUserDataRecord | null }>>;
  stableUserDataCompleteLegacyScan: () => Promise<StableUserDataIpcResult<StableUserDataStatus>>;
  stableUserDataGlobalTagMutation: (input: {
    action: 'rename' | 'remove';
    sourceTag: string;
    targetTag?: string;
    updatedAt: number;
  }) => Promise<StableUserDataIpcResult<StableUserDataRecord[]>>;
  stableUserDataTagCounts: () => Promise<StableUserDataIpcResult<TagInfo[]>>;
  onStableUserDataChanged: (callback: (payload: { records: StableUserDataRecord[] }) => void) => () => void;
  savedPromptsList: () => Promise<SavedPromptIpcResult<SavedPrompt[]>>;
  promptLibraryList: () => Promise<SavedPromptIpcResult<PromptLibrarySnapshot>>;
  promptLibraryMutate: (input: PromptLibraryMutation) => Promise<SavedPromptIpcResult<PromptLibrarySnapshot & { selectedId?: string }>>;
  onComfyUISaveSelection?: (callback: (payload: { kind: 'prompt' | 'block'; text: string }) => void) => () => void;
  promptLibraryChoosePreview: () => Promise<SavedPromptIpcResult<SavedPromptSource | null>>;
  promptLibraryResolvePreview: (kind: 'prompt' | 'block', id: string) => Promise<SavedPromptIpcResult<SavedPromptSourceResolution>>;
  savedPromptsSave: (input: SavePromptInput) => Promise<SavedPromptIpcResult<SavedPromptSaveResult>>;
  savedPromptsRemove: (id: string) => Promise<SavedPromptIpcResult<{ id: string; removed: boolean }>>;
  savedPromptsResolveSource: (id: string) => Promise<SavedPromptIpcResult<SavedPromptSourceResolution>>;
  onSavedPromptsChanged: (callback: () => void) => () => void;
  readFile: (filePath: string) => Promise<{ success: boolean; data?: Buffer; error?: string; errorType?: string; errorCode?: string }>;
  hashFileSha256: (filePath: string, requestId: string) => Promise<{ success: boolean; sha256?: string; error?: string; errorType?: string; errorCode?: string }>;
  cancelFileSha256: (requestId: string) => void;
  readFilesBatch: (args: string[] | ElectronReadFilesBatchArgs) => Promise<{ success: boolean; files?: ElectronReadFilesBatchItem[]; error?: string }>;
  readMediaMetadata: (args: { filePath: string }) => Promise<{ success: boolean; comment?: string; description?: string; title?: string; video?: VideoInfo | null; audio?: AudioInfo | null; error?: string }>;
  readModel3DMetadata: (args: { filePath: string }) => Promise<{ success: boolean; metadata?: Record<string, unknown> | null; source?: 'sidecar' | 'embedded' | 'none'; error?: string }>;
  readVideoMetadata: (args: { filePath: string }) => Promise<{ success: boolean; comment?: string; description?: string; title?: string; video?: VideoInfo | null; audio?: AudioInfo | null; error?: string }>;
  getFileStats: (filePath: string) => Promise<{ success: boolean; stats?: any; error?: string }>;
  writeFile: (
    filePath: string,
    data: any,
    provenanceContext?: {
      kind: 'save_as' | 'overwrite';
      sourcePath?: string;
      userDataContext?: StableUserDataOperationContext;
    },
  ) => Promise<{ success: boolean; error?: string; provenance?: { enabled: boolean; available?: boolean; pending?: boolean; error?: string } }>;
  writeModel3DExport: (args: { filePath: string; modelData: Uint8Array; sidecarData?: Uint8Array }) => Promise<{ success: boolean; error?: string }>;
  exportBatchToFolder: (args: ExportBatchRequest & ({ destDir: string; destFilePath?: never } | { destFilePath: string; destDir?: never })) => Promise<{ success: boolean; exportedCount: number; failedCount: number; error?: string }>;
  exportBatchToZip: (args: ExportBatchRequest & { destZipPath: string }) => Promise<{ success: boolean; exportedCount: number; failedCount: number; error?: string }>;
  cancelBatchExport: (args: { exportId: string }) => Promise<{ success: boolean; error?: string }>;
  transferIndexedImages: (args: {
    files: {
      directoryPath: string;
      relativePath: string;
      legacyImageId?: string;
      stableReference?: StableUserDataReference;
    }[];
    destDir: string;
    mode: IndexedImageTransferMode;
    transferId?: string;
  }) => Promise<{
    success: boolean;
    transferred: IndexedImageTransferResultItem[];
    failedCount: number;
    error?: string;
  }>;
  deleteFile: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  ensureDirectory: (dirPath: string) => Promise<{ success: boolean; error?: string }>;
  getUserDataPath: () => Promise<string>;
  getRuntimeInfo: () => Promise<DesktopRuntimeInfo>;
  getSettings: () => Promise<any>;
  saveSettings: (settings: any, options?: { languageOnly: true } | { themeOnly: true }) => Promise<{ success: boolean; error?: string }>;
  activateTrial: () => Promise<TrialActivationResult>;
  activateTrialExtension: () => Promise<TrialExtensionActivationResult>;
  dismissReleaseTrialExtensionNotice: () => Promise<{ success: boolean; error?: string }>;
  getLicenseStatus: () => Promise<LicenseClientStatus>;
  activateLicense: (key: string, email: string) => Promise<LicenseActivationResult>;
  refreshLicense: () => Promise<LicenseClientStatus>;
  deactivateLicense: () => Promise<LicenseClientStatus>;
  markChangelogViewed: (version: string) => Promise<{ success: boolean; error?: string }>;
  downloadUpdate: () => Promise<{ success: boolean; openedExternal?: boolean; error?: string; errorCode?: string }>;
  installUpdate: () => Promise<{ success: boolean; error?: string; errorCode?: string }>;
  skipUpdateVersion: (version: string) => Promise<{ success: boolean; error?: string }>;
  launchGenerator: (payload: { command: string; workingDirectory?: string }) => Promise<{ success: boolean; error?: string; scriptPath?: string }>;
  openExternalUrl: (url: string) => Promise<{ success: boolean; error?: string }>;
  civitaiLookup: (query: CivitaiLookupQuery) => Promise<CivitaiLookupResult>;
  modelLibraryFetchCivitai: (hash: string) => Promise<ModelLibraryCivitaiFetchResult>;
  openPath: (filePath: string) => Promise<{ success: boolean; error?: string; errorType?: string }>;
  comfyUIViewOpen: (payload: { url: string; bounds?: ComfyUIViewBounds }) => Promise<ComfyUIViewResult>;
  comfyUIViewShow: (payload?: { bounds?: ComfyUIViewBounds }) => Promise<ComfyUIViewResult>;
  comfyUIViewHide: () => Promise<ComfyUIViewResult>;
  comfyUIViewSuspend: () => Promise<ComfyUIViewResult>;
  comfyUIViewSetBounds: (payload: { bounds: ComfyUIViewBounds }) => Promise<ComfyUIViewResult>;
  comfyUIViewReload: (payload?: { url?: string; bounds?: ComfyUIViewBounds }) => Promise<ComfyUIViewResult>;
  comfyUIViewGoBack: () => Promise<ComfyUIViewResult>;
  comfyUIViewGoForward: () => Promise<ComfyUIViewResult>;
  comfyUIViewGetState: () => Promise<ComfyUIViewResult>;
  comfyUIViewTextTargets: () => Promise<ComfyUITextResult>;
  comfyUIViewApplyText: (payload: { token: string; text: string; mode: 'append' | 'replace' | 'replaceSelection'; separator: ', ' | ' ' | '\n' }) => Promise<ComfyUITextResult>;
  comfyUIViewLoadWorkflow: (payload: {
    url: string;
    bounds?: ComfyUIViewBounds;
    workflow: string;
    title?: string;
    preferNewTab?: boolean;
  }) => Promise<ComfyUIViewWorkflowLoadResult>;
  comfyUIViewRunWorkflow: () => Promise<{ success: boolean; error?: string }>;
  onComfyUIViewStateChanged: (callback: (state: ComfyUIViewState) => void) => () => void;
  onComfyUIViewLoadFailed: (callback: (failure: ComfyUIViewLoadFailure) => void) => () => void;
  onComfyEmbeddedProgress: (callback: (message: ComfyEmbeddedWsMessage) => void) => () => void;
  getDefaultCachePath: () => Promise<{ success: boolean; path?: string; error?: string }>;
  getAppVersion: () => Promise<string>;
  joinPaths: (...paths: string[]) => Promise<{ success: boolean; path?: string; error?: string }>;
  joinPathsBatch: (args: { basePath: string; fileNames: string[] }) => Promise<{ success: boolean; paths?: string[]; error?: string }>;
  dirname: (filePath: string) => Promise<{ success: boolean; path?: string; error?: string }>;
  resolveMediaUrl: (filePath: string) => Promise<{ success: boolean; url?: string; error?: string; errorType?: string; errorCode?: string }>;
  startFileDrag: (args: { directoryPath: string; relativePath: string; imageId?: string; source?: 'gallery' }) => void;
  onNativeFileDragStarted: (callback: (args: { directoryPath: string; relativePath: string; imageId?: string }) => void) => () => void;
  copyImageToClipboard: (filePath: string) => Promise<{ success: boolean; error?: string }>;
  copyTextToClipboard: (text: string) => Promise<{ success: boolean; error?: string }>;
  
  // --- Caching ---
  getCachedData: (cacheId: string) => Promise<{ success: boolean; data?: any; error?: string }>;
  getJsonCacheData: (cacheId: string) => Promise<{ success: boolean; data?: any; error?: string }>;
  getCacheChunk: (args: { cacheId: string; chunkIndex: number }) => Promise<{ success: boolean; data?: any; error?: string }>;
  getCacheSummary: (cacheId: string) => Promise<{ success: boolean; data?: any; error?: string }>;
  cacheData: (args: { cacheId: string; data: any }) => Promise<{ success: boolean; error?: string }>;
  writeJsonCacheData: (args: { cacheId: string; data: any }) => Promise<{ success: boolean; error?: string }>;
  prepareCacheWrite: (args: { cacheId: string }) => Promise<{ success: boolean; error?: string }>;
  writeCacheChunk: (args: { cacheId: string; chunkIndex: number; data: any }) => Promise<{ success: boolean; error?: string }>;
  finalizeCacheWrite: (args: {
    cacheId: string;
    record: any;
    sourceCacheId?: string;
    // undefined = full rewrite, drop the removed-ids sidecar; 'preserve' = keep
    // it as is; an object replaces it. See the electron.mjs handler.
    tombstones?: 'preserve' | { chunkCount: number; ids: string[] };
  }) => Promise<{ success: boolean; error?: string }>;
  clearCacheData: (cacheId: string) => Promise<{ success: boolean; error?: string }>;
  writeCacheIndex: (args: { cacheId: string; data: { lastScan?: number; chunkCount: number; ids: Record<string, number> } }) => Promise<{ success: boolean; error?: string }>;
  readCacheIndex: (args: { cacheId: string }) => Promise<{ success: boolean; data?: { lastScan?: number; chunkCount: number; ids: Record<string, number> } | null; error?: string }>;
  readCacheTombstones: (args: { cacheId: string }) => Promise<{ success: boolean; data?: { chunkCount: number; ids: string[] } | null; error?: string }>;
  // Visual-search vector sidecars. `fileName` must match the whitelist in the
  // main-process handler; build it with the helpers in embeddingFormat.ts.
  getEmbeddingCacheIdentity: () => Promise<{ success: boolean; identity?: string; error?: string }>;
  readEmbeddingFile: (args: { fileName: string; binary?: boolean; cacheRootIdentity: string }) => Promise<{ success: boolean; data?: any; error?: string }>;
  writeEmbeddingFile: (args: { fileName: string; data: any; binary?: boolean; cacheRootIdentity: string }) => Promise<{ success: boolean; error?: string }>;
  appendEmbeddingSegment: (args: { fileName: string; data: ArrayBuffer; expectedOffset: number; cacheRootIdentity: string }) => Promise<{ success: boolean; byteLength?: number; error?: string }>;
  statEmbeddingIndex: (args: { cacheId: string; cacheRootIdentity: string }) => Promise<{ success: boolean; totalBytes?: number; fileCount?: number; error?: string }>;
  deleteEmbeddingIndex: (args: { cacheId: string; cacheRootIdentity: string }) => Promise<{ success: boolean; removed?: number; error?: string }>;
  getEmbeddingModelStatus: (args: { modelId: string; files: string[] }) => Promise<{
    success: boolean;
    installed?: boolean;
    modelDir?: string;
    missing?: string[];
    totalBytes?: number;
    error?: string;
  }>;
  downloadEmbeddingModel: (args: { modelId: string; revision: string; files: string[]; baseUrl?: string }) => Promise<{
    success: boolean;
    modelDir?: string;
    cancelled?: boolean;
    error?: string;
  }>;
  cancelEmbeddingModelDownload: () => Promise<{ success: boolean; running?: boolean }>;
  deleteEmbeddingModel: (args: { modelId: string }) => Promise<{ success: boolean; error?: string }>;
  onEmbeddingModelProgress: (callback: (payload: EmbeddingModelProgress) => void) => () => void;
  resolveThumbnailCacheBatch: (args: {
    candidates: ThumbnailCacheCandidate[];
  }) => Promise<{
    success: boolean;
    results?: Record<string, ThumbnailCacheResolveResult>;
    stats?: ThumbnailCacheBatchStats;
    error?: string;
  }>;
  getThumbnail: (thumbnailId: string) => Promise<{ success: boolean; data?: Buffer; error?: string }>;
  cacheThumbnail: (args: { thumbnailId: string; data: Uint8Array }) => Promise<{ success: boolean; error?: string; errorCode?: string }>;
  generateThumbnailFromPath: (args: { filePath: string; maxEdge?: number; quality?: number }) => Promise<{ success: boolean; data?: Buffer; mimeType?: string; error?: string }>;
  generateThumbnailToCache: (args: ThumbnailGenerateToCacheRequest) => Promise<{ success: boolean; url?: string; thumbnailId?: string; extension?: string; error?: string }>;
  clearMetadataCache: () => Promise<{ success: boolean; error?: string }>;
  clearThumbnailCache: () => Promise<{ success: boolean; error?: string }>;
  clearLibraryCache: () => Promise<{ success: boolean; error?: string }>;
  readSmartLibraryCache: (args: { cacheId: string; kind: 'clusters' | 'autotags' }) => Promise<{ success: boolean; data?: string; error?: string; errorCode?: string }>;
  writeSmartLibraryCache: (args: { cacheId: string; kind: 'clusters' | 'autotags'; data: any }) => Promise<{ success: boolean; error?: string; errorCode?: string }>;
  deleteSmartLibraryCache: (args: { cacheId: string; kind: 'clusters' | 'autotags' }) => Promise<{ success: boolean; error?: string; errorCode?: string }>;
  deleteCacheFolder: (options?: { preserveLicense?: boolean }) => Promise<{ success: boolean; needsRestart?: boolean; error?: string }>;
  restartApp: () => Promise<{ success: boolean; error?: string }>;

  onLoadDirectoryFromCLI: (callback: (dirPath: string) => void) => () => void;
  onOpenFileFromDeepLink: (callback: (filePath: string) => void) => () => void;
  onMenuAddFolder: (callback: () => void) => () => void;
  onMenuOpenSettings: (callback: () => void) => () => void;
  onMenuToggleView: (callback: () => void) => () => void;
  onMenuShowChangelog: (callback: () => void) => () => void;
  onUpdateAvailable: (callback: (update: UpdateNotificationPayload) => void) => () => void;
  onUpdateProgress: (callback: (progress: UpdateDownloadProgress) => void) => () => void;
  onUpdateDownloaded: (callback: (update: UpdateNotificationPayload) => void) => () => void;
  onUpdateError: (callback: (error: { message: string }) => void) => () => void;
  testUpdateDialog?: () => Promise<{ success: boolean; response?: number; error?: string }>;
  testRendererRecovery?: () => Promise<{ success: boolean; simulated?: boolean; error?: string }>;
  consumeRendererRecovery?: () => Promise<boolean>;
  getTheme: () => Promise<{ shouldUseDarkColors: boolean }>;
  getZoomFactor: () => Promise<number>;
  onThemeUpdated: (callback: (theme: { shouldUseDarkColors: boolean }) => void) => () => void;
  toggleFullscreen: () => Promise<{ success: boolean; isFullscreen?: boolean; error?: string }>;
  getFullscreenState: () => Promise<{ success: boolean; isFullscreen?: boolean; error?: string }>;
  setFullscreen: (isFullscreen: boolean) => Promise<{ success: boolean; isFullscreen?: boolean; error?: string }>;
  imageViewerOpen: (payload: { sessionId: string; snapshot: import('./services/imageViewerContracts').ImageViewerSnapshot }) => Promise<{ success: boolean; existing?: boolean; cancelled?: boolean; error?: string }>;
  imageViewerUpdate: (payload: { sessionId: string; snapshot: import('./services/imageViewerContracts').ImageViewerSnapshot }) => Promise<{ success: boolean; ignored?: boolean; error?: string }>;
  imageViewerReady: (sessionId: string, appliedRevision?: number) => Promise<{ success: boolean; error?: string }>;
  imageViewerWindowAction: (payload: { sessionId: string; action: 'focus' | 'restore' | 'minimize' | 'close' | 'focus-main' | 'toggle-always-on-top' }) => Promise<{ success: boolean; isAlwaysOnTop?: boolean; error?: string }>;
  imageViewerCommand: (payload: { sessionId: string; command: import('./services/imageViewerContracts').ImageViewerCommand }) => Promise<{ success: boolean; error?: string; [key: string]: unknown }>;
  imageViewerRespond: (payload: { requestId: string; response: { success: boolean; error?: string; [key: string]: unknown } }) => void;
  getPathForFile: (file: File) => string;
  onSettingsUpdated: (callback: () => void) => () => void;
  onLicenseStatusChanged: (callback: (status: LicenseClientStatus) => void) => () => void;
  onImageViewerSnapshot: (callback: (snapshot: import('./services/imageViewerContracts').ImageViewerSnapshot | null) => void) => () => void;
  onImageViewerEvent: (callback: (event: { sessionId: string; type: string; reason?: string }) => void) => () => void;
  onImageViewerCommand: (callback: (payload: { sessionId: string; requestId: string; command: import('./services/imageViewerContracts').ImageViewerCommand }) => void) => () => void;
  onFullscreenChanged: (callback: (state: { isFullscreen: boolean }) => void) => () => void;
  onFullscreenStateCheck: (callback: (state: { isFullscreen: boolean }) => void) => () => void;
  onZoomFactorChanged: (callback: (zoomFactor: number) => void) => () => void;
  onExportBatchProgress: (callback: (progress: ExportBatchProgress) => void) => () => void;
  onTransferIndexedImagesProgress: (callback: (progress: IndexedImageTransferProgress) => void) => () => void;

  // File watching
  startWatchingDirectory: (args: { directoryId: string; dirPath: string }) => Promise<{ success: boolean; error?: string }>;
  stopWatchingDirectory: (args: { directoryId: string }) => Promise<{ success: boolean }>;
  getWatcherStatus: (args: { directoryId: string }) => Promise<{ success: boolean; active: boolean }>;
  logMediaPlaybackEvent: (payload: {
    mediaKind: 'audio' | 'video';
    surface: string;
    eventName: string;
    fileName: string;
    srcScheme: string | null;
    currentTime: number | null;
    readyState: number | null;
    networkState: number | null;
    errorCode: number | null;
    errorMessage: string | null;
  }) => void;
  onNewImagesDetected: (callback: (data: { directoryId: string; files: WatchedFile[] }) => void) => () => void;
  onWatchedFilesRemoved: (callback: (data: WatchedFileRemovalPayload) => void) => () => void;
  onWatcherDebug: (callback: (data: { message: string }) => void) => () => void;
}

export interface SourcePathSnapshot {
  directoryPath: string;
  relativePath: string;
  fileSize: number | null;
  contentModifiedMs: number | null;
}

export type SavedPromptSource =
  | {
      kind: 'stable';
      reference: {
        assetId: string;
        revisionId: string;
        locationId: string;
        rootId: string;
      };
      pathAtSave: SourcePathSnapshot;
    }
  | {
      kind: 'path';
      pathAtSave: SourcePathSnapshot;
    };

export interface SavedPrompt {
  id: string;
  createdAt: number;
  sourceCreatedAt: number | null;
  positivePrompt: string;
  negativePrompt: string;
  textBasis: 'effective' | 'original' | 'authored';
  source: SavedPromptSource | null;
  editor?: PromptEditorData;
  updatedAt?: number;
  revision?: number;
}

export interface PromptVariable {
  name: string;
  label: string;
  /** Legacy discriminator retained for saved-data compatibility; options are suggestions for either type. */
  type: 'text' | 'select';
  defaultValue: string;
  required: boolean;
  options: string[];
}
export interface PromptPart {
  id: string;
  kind: 'text' | 'block';
  text: string;
  enabled: boolean;
  blockId?: string;
  blockRevision?: number;
  title?: string;
  variables?: PromptVariable[];
}
export interface PromptDocument {
  version: 1;
  mode: 'plain' | 'template';
  positive: PromptPart[];
  negative: PromptPart[];
  positiveSeparator: string;
  negativeSeparator: string;
  variables: PromptVariable[];
}
export interface PromptFolder { id: string; name: string }
export interface PromptEditorData {
  folderId?: string;
  version: 1;
  title: string;
  notes: string;
  tags: string[];
  favorite: boolean;
  category: string;
  metadata: { model: string; generator: string; loras: string[]; sampler: string; scheduler: string };
  preview: SavedPromptSource | 'hidden' | { kind: 'session'; name: string } | null;
  document: PromptDocument | null;
  variables: PromptVariable[];
}
export interface PromptBlock {
  id: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
  text: string;
  editor: PromptEditorData;
}
export type PromptLibraryItem = SavedPrompt | PromptBlock;
export type PromptLibraryMutation =
  | { action: 'create' | 'update'; kind: 'prompt' | 'block'; item: Partial<SavedPrompt & PromptBlock>; expectedRevision?: number }
  | { action: 'duplicate' | 'remove'; kind: 'prompt' | 'block'; id: string }
  | { action: 'bulk'; kind: 'prompt' | 'block'; ids: string[]; addTags?: string[]; removeTags?: string[]; favorite?: boolean; category?: string; folderId?: string }
  | { action: 'folder-create'; name: string }
  | { action: 'folder-rename'; id: string; name: string }
  | { action: 'folder-remove'; id: string }
  | { action: 'import'; folders?: PromptFolder[]; prompts: Partial<SavedPrompt>[]; blocks: Partial<PromptBlock>[]; keepDuplicates: boolean };
export interface PromptLibrarySnapshot { folders?: PromptFolder[]; prompts: SavedPrompt[]; blocks: PromptBlock[] }

export interface SavePromptInput {
  positivePrompt: string;
  negativePrompt: string;
  textBasis: 'effective' | 'original';
  source: SavedPromptSource | null;
  sourceCreatedAt?: number | null;
  editor?: PromptEditorData;
}

export interface SavedPromptSaveResult {
  status: 'saved' | 'already-saved';
  prompt: SavedPrompt;
}

export type SavedPromptSourceResolution =
  | { status: 'available'; absolutePath: string; sourceChanged: boolean }
  | { status: 'unavailable'; reason: string };

export type SavedPromptIpcResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; errorCode?: string };

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
    __IMH_PERF__?: PerformanceDiagnosticsApi;
  }
}

export type InvokeAIMetadata = Omit<SharedInvokeAIMetadata, 'normalizedMetadata'> & {
  normalizedMetadata?: BaseMetadata;
};

export interface ShadowResource {
  id: string; // Unique ID for list management
  type: 'model' | 'lora' | 'embedding';
  name: string;
  weight?: number;
}

export interface EditableMetadataFields {
  prompt?: string;
  negativePrompt?: string;
  model?: string;
  seed?: number;
  steps?: number;
  cfg_scale?: number;
  clip_skip?: number;
  sampler?: string;
  scheduler?: string;
  generator?: string;
  version?: string;
  module?: string;
  width?: number;
  height?: number;
  duration?: number;
  resources?: ShadowResource[];
  tags?: string[];
  notes?: string;
}

export interface ShadowMetadata extends EditableMetadataFields {
  imageId: string; // Key, links to IndexedImage.id
  updatedAt: number;
  assetId?: string;
  persistenceVersion?: number;
}

export type StableUserDataDomain = 'annotation' | 'shadow';

export interface StableUserDataReference {
  assetId: string;
  revisionId: string;
  locationId: string;
}

export interface StableUserDataOperationContext {
  legacyImageId: string;
  stableReference?: StableUserDataReference;
  copyUserData?: boolean;
}

export interface UserDataSemanticPatch {
  set?: Record<string, unknown>;
  remove?: string[];
  deleteRecord?: boolean;
  addTags?: string[];
  removeTags?: string[];
  suppressTags?: string[];
  unsuppressTags?: string[];
  importTags?: string[];
}

export interface StableUserDataRecord {
  assetId: string;
  domain: StableUserDataDomain;
  payload: Record<string, unknown> | null;
  tombstone: boolean;
  version: number;
  authority: 'legacy' | 'sqlite';
  legacySourceVersion: number;
  migratedAt: string | null;
  updatedAt: string;
}

export interface StableUserDataStatus {
  initialized: boolean;
  authority: 'legacy' | 'sqlite';
  available: boolean;
  migrationEnabled: boolean;
  indexingEnabled: boolean;
  legacyScanComplete?: boolean;
  legacyScanCompletedAt?: string | null;
  error?: { code?: string; message?: string } | null;
}

export interface StableUserDataIpcResult<T> {
  success: boolean;
  value?: T;
  error?: string;
  code?: string;
  details?: { current?: StableUserDataRecord } | null;
}

export interface StableUserDataSyncEntry {
  domain: StableUserDataDomain;
  legacyImageId: string;
  reference?: StableUserDataReference;
  payload?: Record<string, unknown> | null;
  tombstone?: boolean;
  sourceVersion?: number;
}

export interface StableUserDataSyncResult {
  domain: StableUserDataDomain;
  legacyImageId: string;
  status: 'bound' | 'pending' | 'unmapped' | 'ambiguous' | 'source_ack_required';
  record: StableUserDataRecord | null;
  pending?: {
    domain: StableUserDataDomain;
    legacyImageId: string;
    payload: Record<string, unknown> | null;
    tombstone: boolean;
    sourceVersion: number;
  } | null;
}

export interface StableUserDataMutationInput {
  domain: StableUserDataDomain;
  legacyImageId: string;
  reference: StableUserDataReference;
  expectedVersion: number;
  patch: UserDataSemanticPatch;
}

export interface MetadataClipboardPayload {
  schemaVersion: 1;
  copiedAt: number;
  sourceImageId?: string | null;
  metadata: EditableMetadataFields;
}

export type Automatic1111Metadata = Omit<SharedAutomatic1111Metadata, 'normalizedMetadata'> & {
  normalizedMetadata?: BaseMetadata;
};

export type ComfyUINode = SharedComfyUINode;

export type ComfyUIWorkflow = SharedComfyUIWorkflow;

export type ComfyUIPrompt = SharedComfyUIPrompt;

export type ComfyUIMetadata = Omit<SharedComfyUIMetadata, 'normalizedMetadata'> & {
  normalizedMetadata?: BaseMetadata;
};

export interface VideoMetadata {
  videometahub_data?: any;
  description?: string;
  comment?: string;
  title?: string;
  normalizedMetadata?: BaseMetadata;
  [key: string]: any;
}

export type SwarmUIMetadata = Omit<SharedSwarmUIMetadata, 'normalizedMetadata'> & {
  normalizedMetadata?: BaseMetadata;
};

export type EasyDiffusionMetadata = SharedEasyDiffusionMetadata;

export type EasyDiffusionJson = SharedEasyDiffusionJson;

export type MidjourneyMetadata = SharedMidjourneyMetadata;

export type NijiMetadata = SharedNijiMetadata;

export type ForgeMetadata = SharedForgeMetadata;

export type DalleMetadata = SharedDalleMetadata;

export type DreamStudioMetadata = SharedDreamStudioMetadata;

export type FireflyMetadata = SharedFireflyMetadata;

export type DrawThingsMetadata = Omit<SharedDrawThingsMetadata, 'normalizedMetadata'> & {
  normalizedMetadata?: BaseMetadata;
};

export type FooocusMetadata = SharedFooocusMetadata;

export type SDNextMetadata = SharedSDNextMetadata;

// Union type for all supported metadata formats
export type ImageMetadata =
  | InvokeAIMetadata
  | Automatic1111Metadata
  | ComfyUIMetadata
  | SwarmUIMetadata
  | EasyDiffusionMetadata
  | EasyDiffusionJson
  | MidjourneyMetadata
  | NijiMetadata
  | ForgeMetadata
  | DalleMetadata
  | DreamStudioMetadata
  | FireflyMetadata
  | DrawThingsMetadata
  | FooocusMetadata
  | SDNextMetadata
  | VideoMetadata;

// LoRA interface for detailed LoRA information
export type LoRAInfo = SharedLoRAInfo;

// Base normalized metadata interface for unified access
export interface VideoInfo {
  frame_rate?: number | null;
  frame_count?: number | null;
  duration_seconds?: number | null;
  width?: number | null;
  height?: number | null;
  format?: string | null;
  codec?: string | null;
}

export interface AudioInfo {
  duration_seconds?: number | null;
  codec?: string | null;
  format?: string | null;
  sample_rate?: number | null;
  channels?: number | null;
  bit_rate?: number | null;
}

export interface MotionModelInfo {
  name?: string | null;
  hash?: string | null;
}

export type GenerationType = 'txt2img' | 'img2img' | 'inpaint' | 'outpaint' | 'image2model3d';

export interface SourceImageReference {
  fileName?: string | null;
  relativePath?: string | null;
  absolutePath?: string | null;
  sha256?: string | null;
  width?: number | null;
  height?: number | null;
  nodeId?: string | null;
  nodeType?: string | null;
}

export interface ImageLineage {
  detection?: 'explicit' | 'inferred';
  sourceImage?: SourceImageReference | null;
  workflowSourceImage?: SourceImageReference | null;
  denoiseStrength?: number | null;
  maskBlur?: number | null;
  maskedContent?: string | null;
  resizeMode?: string | null;
}

export interface MetaHubAttribution {
  schema_version?: number;
  token: string;
  source?: string;
  node_version?: string;
  [key: string]: unknown;
}

export interface BaseMetadata extends SharedBaseMetadata {
  /** Original integer text, preserved before numeric seed conversion. */
  seedExact?: string;
  clip_skip?: number;
  media_type?: 'image' | 'video' | 'audio' | 'model3d';
  model_3d?: Model3DMetadata | null;
  video?: VideoInfo | null;
  audio?: AudioInfo | null;
  motion_model?: MotionModelInfo | null;
  generationType?: GenerationType;
  lineage?: ImageLineage | null;
  tags?: string[];
  notes?: string;
  imh_attribution?: MetaHubAttribution | null;
  analytics?: {
    vram_peak_mb?: number | null;
    gpu_device?: string | null;
    generation_time_ms?: number | null;
    steps_per_second?: number | null;
    comfyui_version?: string | null;
    torch_version?: string | null;
    python_version?: string | null;
    generation_time?: number | null;
  };
}

export interface Model3DBounds {
  min: [number, number, number];
  max: [number, number, number];
}

export interface Model3DMetadata {
  format: string;
  textureMaps?: import('./utils/modelTextureMaps').ModelTextureMap[];
  vertexCount?: number;
  faceCount?: number;
  materialCount?: number;
  hasTextures?: boolean;
  bounds?: Model3DBounds;
  sourceNodeClass?: string;
}

// Type guard functions
export const isInvokeAIMetadata = (metadata: ImageMetadata): metadata is InvokeAIMetadata =>
  sharedCoreTypes.isInvokeAIMetadata(metadata as SharedImageMetadata);

export const isSwarmUIMetadata = (metadata: ImageMetadata): metadata is SwarmUIMetadata =>
  sharedCoreTypes.isSwarmUIMetadata(metadata as SharedImageMetadata);

export const isEasyDiffusionMetadata = (metadata: ImageMetadata): metadata is EasyDiffusionMetadata =>
  sharedCoreTypes.isEasyDiffusionMetadata(metadata as SharedImageMetadata);

export const isEasyDiffusionJson = (metadata: ImageMetadata): metadata is EasyDiffusionJson =>
  sharedCoreTypes.isEasyDiffusionJson(metadata as SharedImageMetadata);

export const isMidjourneyMetadata = (metadata: ImageMetadata): metadata is MidjourneyMetadata =>
  sharedCoreTypes.isMidjourneyMetadata(metadata as SharedImageMetadata);

export const isNijiMetadata = (metadata: ImageMetadata): metadata is NijiMetadata =>
  sharedCoreTypes.isNijiMetadata(metadata as SharedImageMetadata);

export const isForgeMetadata = (metadata: ImageMetadata): metadata is ForgeMetadata =>
  sharedCoreTypes.isForgeMetadata(metadata as SharedImageMetadata);

export const isDalleMetadata = (metadata: ImageMetadata): metadata is DalleMetadata =>
  sharedCoreTypes.isDalleMetadata(metadata as SharedImageMetadata);

export const isFireflyMetadata = (metadata: ImageMetadata): metadata is FireflyMetadata =>
  sharedCoreTypes.isFireflyMetadata(metadata as SharedImageMetadata);

export const isDrawThingsMetadata = (metadata: ImageMetadata): metadata is DrawThingsMetadata =>
  sharedCoreTypes.isDrawThingsMetadata(metadata as SharedImageMetadata);

export const isDreamStudioMetadata = (metadata: ImageMetadata): metadata is DreamStudioMetadata =>
  sharedCoreTypes.isDreamStudioMetadata(metadata as SharedImageMetadata);

export const isAutomatic1111Metadata = (metadata: ImageMetadata): metadata is Automatic1111Metadata =>
  sharedCoreTypes.isAutomatic1111Metadata(metadata as SharedImageMetadata);

export const isComfyUIMetadata = (metadata: ImageMetadata): metadata is ComfyUIMetadata =>
  sharedCoreTypes.isComfyUIMetadata(metadata as SharedImageMetadata);

export const hasUsableComfyGraphMetadata = (metadata: ImageMetadata): boolean =>
  sharedCoreTypes.hasUsableComfyGraphMetadata(metadata as SharedImageMetadata);

export type ThumbnailStatus = SharedThumbnailStatus;
export type ImageRating = SharedImageRating;

export interface NumericRangeFilter {
  min?: number | null;
  max?: number | null;
  maxExclusive?: boolean;
}

export interface DateRangeFilter {
  from?: string;
  to?: string;
}

export interface AdvancedFilters {
  dimension?: string;
  steps?: NumericRangeFilter;
  cfg?: NumericRangeFilter;
  date?: DateRangeFilter;
  generationModes?: Array<'txt2img' | 'img2img'>;
  mediaTypes?: Array<'image' | 'video' | 'audio' | 'model3d'>;
  telemetryState?: 'present' | 'missing';
  hasVerifiedTelemetry?: boolean;
  generationTimeMs?: NumericRangeFilter;
  stepsPerSecond?: NumericRangeFilter;
  vramPeakMb?: NumericRangeFilter;
}

/**
 * `relevance` only exists while a visual search is active: it reads the score
 * map produced by the vector search worker rather than a field on the image.
 */
export type SortOrder = 'asc' | 'desc' | 'date-asc' | 'date-desc' | 'rating-desc' | 'random' | 'relevance';

export interface EmbeddingModelProgress {
  phase: 'downloading' | 'complete' | 'error' | 'cancelled';
  file?: string;
  completedFiles?: number;
  totalFiles?: number;
  receivedBytes?: number;
  totalBytes?: number;
  error?: string | null;
}

export type SemanticIndexPhase =
  | 'disabled'
  | 'idle'
  | 'downloading-model'
  | 'embedding'
  | 'paused'
  | 'error'
  | 'complete';

export interface SemanticIndexProgress {
  phase: SemanticIndexPhase;
  current: number;
  total: number;
  message: string;
  imagesPerSecond?: number;
  etaMs?: number;
  error?: string | null;
}

export interface SemanticIndexCoverage {
  /** Live vectors in the index for the current library. */
  embedded: number;
  /** Images in the current library, embedded or not. */
  total: number;
  /** Free-tier ceiling, or null when unlimited. */
  cap: number | null;
}

export interface SemanticSearchResult {
  /** Bumped per query so replies from a superseded query can be dropped. */
  generation: number;
  query: string;
  scoreById: Map<string, number>;
}

export type SimilarSearchScope = 'current-view' | 'all-images' | 'same-folder';
export type CheckpointMatchMode = 'ignore' | 'same' | 'different';

export interface SimilarSearchCriteria {
  prompt: boolean;
  promptThreshold: number;
  lora: boolean;
  matchLoraWeight: boolean;
  seed: boolean;
  checkpointMode: CheckpointMatchMode;
  scope: SimilarSearchScope;
}

export interface SimilarSearchResult {
  image: IndexedImage;
  matchedFields: Array<'prompt' | 'lora' | 'loraWeight' | 'seed' | 'checkpoint'>;
  preselected: boolean;
  primaryCheckpoint: string | null;
  sharesCheckpoint: boolean;
  promptSimilarity: number | null;
}

export interface SelectedFiltersUpdate {
  models?: string[];
  excludedModels?: string[];
  loras?: string[];
  excludedLoras?: string[];
  samplers?: string[];
  excludedSamplers?: string[];
  schedulers?: string[];
  excludedSchedulers?: string[];
  generators?: string[];
  excludedGenerators?: string[];
  gpuDevices?: string[];
  excludedGpuDevices?: string[];
}

export type AutomationRuleMatchMode = 'all' | 'any';
export type AutomationTextField = 'prompt' | 'negativePrompt' | 'filename' | 'metadata' | 'search';
export type AutomationTextOperator = 'contains' | 'not_contains' | 'equals' | 'not_equals';
export type AutomationConditionField =
  | AutomationTextField
  | 'model'
  | 'lora'
  | 'sampler'
  | 'scheduler'
  | 'generator'
  | 'gpu'
  | 'tag'
  | 'autoTag'
  | 'dimension'
  | 'date'
  | 'generationMode'
  | 'mediaType'
  | 'favorite'
  | 'rating'
  | 'steps'
  | 'cfg'
  | 'generationTimeMs'
  | 'stepsPerSecond'
  | 'vramPeakMb'
  | 'telemetry'
  | 'verifiedTelemetry';
export type AutomationConditionOperator =
  | AutomationTextOperator
  | 'includes'
  | 'not_includes'
  | 'is'
  | 'is_not'
  | 'at_least'
  | 'at_most'
  | 'between';

export interface AutomationTextCondition {
  id: string;
  field: AutomationTextField;
  operator: AutomationTextOperator;
  value: string;
}

export interface AutomationConditionRow {
  id: string;
  field: AutomationConditionField;
  operator: AutomationConditionOperator;
  value: string;
  valueEnd?: string;
  groupMode?: AutomationRuleMatchMode;
}

export interface AutomationRuleFilterCriteria extends SelectedFiltersUpdate {
  searchQuery?: string;
  tags?: string[];
  excludedTags?: string[];
  tagMatchMode?: TagMatchMode;
  autoTags?: string[];
  excludedAutoTags?: string[];
  favoriteFilterMode?: InclusionFilterMode;
  ratings?: ImageRating[];
  advancedFilters?: AdvancedFilters;
}

export interface AutomationRuleCriteria {
  matchMode: AutomationRuleMatchMode;
  textConditions: AutomationTextCondition[];
  conditionRows?: AutomationConditionRow[];
  filters: AutomationRuleFilterCriteria;
}

export interface AutomationRuleAction {
  addTags: string[];
  addToCollectionIds: string[];
}

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  criteria: AutomationRuleCriteria;
  actions: AutomationRuleAction;
  runOnNewImages: boolean;
  createdAt: number;
  updatedAt: number;
  lastAppliedAt?: number | null;
  lastMatchCount?: number;
  lastChangeCount?: number;
}

export interface IndexedImage {
  id: string; // Unique ID, e.g., file path
  name: string;
  handle: FileSystemFileHandle;
  thumbnailHandle?: FileSystemFileHandle; // Handle to .webp thumbnail
  thumbnailUrl?: string; // Blob URL for thumbnail
  thumbnailStatus?: ThumbnailStatus;
  thumbnailError?: string | null;
  metadata: ImageMetadata;
  metadataString: string; // For faster searching
  lastModified: number; // File's last modified date
  contentModifiedMs?: number; // Real file content modification timestamp for cache diffing
  models: string[]; // Extracted models from metadata
  loras: (string | LoRAInfo)[]; // Extracted LoRAs from metadata
  sampler?: string; // Extracted sampler from metadata
  scheduler: string; // Extracted scheduler from metadata
  board?: string; // Extracted board name from metadata
  prompt?: string; // Extracted prompt from metadata
  negativePrompt?: string; // Extracted negative prompt from metadata
  cfgScale?: number; // Extracted CFG scale from metadata
  steps?: number; // Extracted steps from metadata
  seed?: number; // Extracted seed from metadata
  dimensions?: string; // Extracted dimensions (width x height) from metadata
  workflowNodes?: string[]; // Extracted ComfyUI workflow node types
  directoryName?: string; // Name of the selected directory for context
  directoryId?: string; // Unique ID for the parent directory
  enrichmentState?: 'catalog' | 'enriched';
  fileSize?: number;
  fileType?: string;
  assetId?: string;
  revisionId?: string;
  provenanceLocationId?: string;
  provenanceRootId?: string;

  // User Annotations (loaded from ImageAnnotations table)
  isFavorite?: boolean;          // Quick access to favorite status
  tags?: string[];               // Quick access to tags array
  rating?: ImageRating;          // Optional 1-5 user rating

  // Smart Clustering & Auto-Tagging (Phase 1)
  clusterId?: string;            // Cluster this image belongs to
  clusterPosition?: number;      // Position within cluster (0 = cover image)
  autoTags?: string[];           // Auto-generated tags from TF-IDF
  autoTagsGeneratedAt?: number;  // Timestamp of tag generation

  // Internal indexing-pipeline signal only. Set when the embedded metadata was parsed
  // from a partial ("head read") buffer and the PNG chunk walk had to stop before
  // reaching IEND because a chunk extended past the bytes we had in memory. Never
  // persisted to the on-disk cache (see mapIndexedImageToCache) — used only to decide
  // whether Phase B enrichment should fall back to reading the whole file.
  _metadataTruncated?: boolean;
}

/**
 * User annotations for an image (favorites, tags, notes)
 * Stored separately from image metadata in IndexedDB
 */
export interface ImageAnnotations {
  imageId: string;              // Links to IndexedImage.id (unique)
  isFavorite: boolean;           // Star/Favorite flag
  tags: string[];                // User-defined tags (lowercase normalized)
  rating?: ImageRating;          // Optional 1-5 user rating
  addedAt: number;               // Timestamp when first annotated
  updatedAt: number;             // Timestamp of last update
  assetId?: string;
  persistenceVersion?: number;
  suppressedMetadataTags?: string[];
}

/**
 * Tag with usage statistics
 */
export interface TagInfo {
  name: string;                  // Tag name (lowercase)
  count: number;                 // Number of images with this tag
}

export type InclusionFilterMode = 'neutral' | 'include' | 'exclude';
export type TagMatchMode = 'any' | 'all';

export interface Directory {
  id: string; // A unique identifier for the directory (e.g., a UUID or a hash of the path)
  name: string;
  path: string;
  handle: FileSystemDirectoryHandle;
  visible?: boolean; // Whether images from this directory should be shown (default: true)
  autoWatch?: boolean; // Whether to automatically watch this directory for new images (default: false)
  transient?: boolean; // Session-only directory that must not be restored as a full-library scan
}

export interface FilterOptions {
  models: string[];
  loras: string[];
  samplers: string[];
  schedulers: string[];
  generators: string[];
  gpuDevices: string[];
  dimensions: string[];
  selectedModel: string;
  selectedLora: string;
  selectedSampler: string;
  selectedScheduler: string;
}

export interface Keymap {
  version: string;
  [scope: string]: {
    [action: string]: string;
  } | string;
}

// File System Access API - extended Window interface
declare global {
  interface Window {
    showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
  }
}

// Image Comparison Types
export interface ComparisonState {
  images: IndexedImage[];
  isModalOpen: boolean;
}

export interface ZoomState {
  zoom: number;
  x: number;
  y: number;
}

export type ComparisonViewMode =
  | 'side-by-side'
  | 'slider'
  | 'hover'
  | 'difference-map'
  | 'flicker'
  | 'loupe'
  | 'edge-difference';
export type ComparisonLayoutMode = 'strip' | 'grid';
export type ComparisonAdvancedBaseMode = 'left' | 'right' | 'diff';

export interface ComparisonAdvancedSettings {
  threshold: number;
  opacity: number;
  baseMode: ComparisonAdvancedBaseMode;
  flickerSpeedMs: number;
  loupeSize: number;
  loupeZoom: number;
  showLabels: boolean;
}

export interface ComparisonPaneProps {
  externalCamera?: import('./services/model3DCamera').Model3DCameraState;
  onCameraChange?: (state: import('./services/model3DCamera').Model3DCameraState, interacted: boolean) => void;
  onGenerate?: (request: import('./services/comparisonContracts').ComparisonGenerateRequest) => Promise<void>;
  image: IndexedImage;
  directoryPath: string;
  syncEnabled: boolean;
  externalZoom?: ZoomState;
  onZoomChange?: (zoom: number, x: number, y: number, isExternal?: boolean) => void;
  onHoverChange?: (isHovered: boolean) => void;
  onRemove?: () => void;
  className?: string;
  imageLabel?: string;
}

export interface ComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export interface ComparisonMetadataPanelProps {
  promptActions?: React.ReactNode;
  presentation?: 'panel' | 'embedded';
  image: IndexedImage;
  isExpanded: boolean;
  onToggleExpanded: () => void;
  viewMode?: 'standard' | 'diff';
  otherImageMetadata?: BaseMetadata | null;
  className?: string;
  compareLabel?: string;
  isHighlighted?: boolean;
  registerScrollRef?: (element: HTMLDivElement | null) => void;
  onContentScroll?: (scrollTop: number) => void;
}

// ===== Smart Clustering & Auto-Tagging Types =====

/**
 * Image cluster - groups images with similar prompts
 */
export type ImageScopeType = 'model' | 'managedModel' | 'cluster' | 'collection' | 'prompt';

/** The active dimension of the Explore surface (unifies Model View / Smart Library / Collections). */
export type ExploreDimension = 'models' | 'clusters' | 'collections';

/**
 * A navigation scope: a single drill-in target (a model, cluster, or collection)
 * that constrains the Library grid to the images belonging to it. Exclusive
 * (one at a time); cumulative filters continue to apply within the scope.
 */
export interface ImageScope {
  type: ImageScopeType;
  id: string;
  label: string;
  managedModel?: import('./services/modelLibrary/types').ManagedModelDescriptor;
}

export interface ImageCluster {
  id: string;                      // Hash-based cluster ID
  promptHash: string;              // Hash of the base prompt
  basePrompt: string;              // Representative prompt text
  imageIds: string[];              // Array of image IDs in this cluster
  coverImageId: string;            // First image chronologically
  size: number;                    // Number of images in cluster
  similarityThreshold: number;     // Threshold used for clustering (0.85-0.90)
  createdAt: number;               // Timestamp of cluster creation
  updatedAt: number;               // Timestamp of last update
}

/**
 * Auto-generated tag from TF-IDF analysis
 */
export interface AutoTag {
  tag: string;                     // Tag name (e.g., "cyberpunk")
  tfidfScore: number;              // TF-IDF score
  frequency: number;               // Term frequency across corpus
  sourceType: 'prompt' | 'metadata';  // Origin of tag
}

export type LegacySmartCollectionType = 'model' | 'style' | 'subject' | 'custom';

/**
 * Query criteria for legacy smart collections.
 * Kept optional for backward-compatible loading of older records.
 */
export interface SmartCollectionQuery {
  models?: string[];
  autoTags?: string[];
  userTags?: string[];
  clusters?: string[];
  dateRange?: { from: number; to: number };
}

export type CollectionKind = 'manual' | 'tag_rule';

/**
 * Persisted collection record used by the Collections view.
 */
export interface SmartCollection {
  id: string;                      // Unique collection ID
  kind: CollectionKind;            // Manual or tag-driven collection
  name: string;                    // Display name
  description?: string;
  coverImageId?: string | null;    // Explicit cover image
  sortIndex: number;               // Manual ordering in the sidebar
  sourceTag?: string | null;       // Tag source for tag_rule collections
  autoUpdate?: boolean;            // Live tag membership toggle
  imageIds?: string[];             // Explicit membership for manual collections
  snapshotImageIds?: string[];     // Frozen membership for tag_rule collections
  excludedImageIds?: string[];     // User-removed images from live tag_rule collections
  imageCount: number;              // Cached count for list rendering
  thumbnailId?: string;            // Legacy alias for cover image
  createdAt: number;
  updatedAt: number;

  // Legacy fields kept optional for backward-compatible loading.
  type?: LegacySmartCollectionType;
  query?: SmartCollectionQuery;
}

/**
 * User preferences for a specific cluster (stored in IndexedDB)
 */
export interface ClusterPreference {
  clusterId: string;               // Primary key
  bestImageIds: string[];          // User-marked best images
  archivedImageIds: string[];      // Suggested for deletion
  isExpanded: boolean;             // UI state persistence
  notes?: string;                  // User notes about cluster
  updatedAt: number;
}

/**
 * UI state for stack view
 */
export interface StackViewState {
  expandedClusterId: string | null;  // Currently expanded stack
  hoverClusterId: string | null;     // Stack being hovered
  scrubPosition: number;             // 0-1 for hover preview
}

/**
 * TF-IDF model for auto-tagging
 */
export interface TFIDFModel {
  vocabulary: string[];                // All unique terms
  idfScores: Map<string, number>;      // Term → IDF score
  documentCount: number;               // Total documents processed
}

/**
 * Stack of images grouped by similar prompt
 */
export interface ImageStack {
  id: string;                      // Unique stack ID (e.g. "stack-" + coverImage.id)
  coverImage: IndexedImage;        // The representative image (first in group)
  images: IndexedImage[];          // All images in this stack
  count: number;                   // Total number of images in stack
}
