import { assertDistinctExportFile, resolveExportDestination, validateExportExtension } from './electron/exportDestination.mjs';
import { createBoardExternalAccess } from './electron/boardExternalAccess.mjs';
const boardExternalAccess = createBoardExternalAccess();
import { formatMessage, normalizeLanguage } from './i18n/messages.mjs';
import electron from 'electron';
import { runComparisonPackagedSmoke } from './electron/comparisonPackagedSmoke.mjs';
import { broadcastSettingsToWindows } from './electron/settingsBroadcast.mjs';
import { registerComparisonIpc } from './electron/comparisonIpc.mjs';
import { registerExrIpc } from './electron/exrIpc.mjs';
import { registerBoardIpc } from './electron/boardIpc.mjs';
import { createBoardCloseCoordinator } from './electron/boardCloseCoordinator.mjs';
import { runBoardPackagedSmoke } from './electron/boardPackagedSmoke.mjs';
import { createAtomicCacheChunkWriter } from './electron/atomicCacheChunk.mjs';
import { attachMainWindowRecovery } from './electron/mainWindowRecovery.mjs';
import { registerRendererRecoveryTest } from './electron/rendererRecoveryTest.mjs';
import { createRendererRecoveryState } from './electron/rendererRecoveryState.mjs';
import { attachEnrichmentMemoryDiagnostics } from './electron/enrichmentMemoryDiagnostics.mjs';
const writeAtomicCacheChunk = createAtomicCacheChunkWriter();
const enrichmentMemoryDiagnosticsEnabled = process.env.IMH_ENRICHMENT_MEMORY_DIAGNOSTICS === '1';
import { comfyTextRuntime } from './services/comfyTextRuntime.mjs';
import { installComfyTextDrop } from './services/comfyTextDrop.mjs';
const { app, BrowserWindow, shell, dialog, ipcMain, nativeTheme, Menu, nativeImage, screen, protocol, WebContentsView, safeStorage } = electron;
// console.log('📦 Loaded electron module');

import electronUpdater from 'electron-updater';
const { autoUpdater } = electronUpdater;
// console.log('📦 Loaded electron-updater module, autoUpdater available:', !!autoUpdater);

import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs/promises';
import fsSync from 'fs';
import { lookupHuggingFaceModel, snapshotHuggingFaceModels } from './electron/huggingFaceModels.mjs';
import { huggingFaceWatchId } from './services/modelLibrary/huggingFaceWatchIdentity.mjs';
import { packHuggingFaceWatches, unpackHuggingFaceWatches } from './services/modelLibrary/huggingFaceWatchState.mjs';
import crypto from 'crypto';
import { execFile, spawn } from 'child_process';
import { promisify } from 'util';
import * as fileWatcher from './services/fileWatcher.mjs';
import { prepareLargeLibraryWatcherSmoke } from './electron/libraryWatcherPackagedSmoke.mjs';
import { ZipArchive } from 'archiver';
import {
  buildLauncherScriptContent,
  normalizeLauncherCommand,
  normalizeLauncherWorkingDirectory,
  resolveLauncherWorkingDirectory,
} from './utils/generatorLauncher.mjs';
import {
  inferMimeTypeFromName,
  isExternalResourceModel3DFileName,
  isModel3DFileName,
  isSupportedMediaFileName,
} from './utils/mediaTypes.js';
import { normalizeBirthtimeMs, resolveFileSortDate } from './utils/fileTimestamps.js';
import { CACHE_SCHEMA_VERSION, canReadMetadataCache } from './utils/cacheSchemaVersion.js';
import { copyFilePreservingTimestamps } from './utils/fileCopy.mjs';
import { readBasicMp4Metadata } from './utils/mp4Metadata.mjs';
import {
  isComfyUIViewUrlAllowed,
  normalizeComfyUIViewUrl,
} from './utils/comfyUIViewSecurity.mjs';
import { rewriteAvifMetadata, stripAvifMetadata } from './utils/avifMetadata.mjs';
import { applyCacheTombstones, readCacheTombstonesFile } from './utils/cacheTombstones.mjs';
import { buildImageMetaHubAvifExtension } from './utils/imageMetaHubAvifExtension.mjs';
import { createLicenseManager } from './electron/licenseManager.mjs';
import { licenseClientConfig } from './electron/licenseClientConfig.generated.mjs';
import { resolveLicenseRuntimeConfig } from './electron/licenseRuntimeConfig.mjs';
import { resetUserDataContents } from './electron/cacheReset.mjs';
import { ProvenanceRepositoryLifecycle } from './electron/provenanceRepository.mjs';
import { StableIdentityIndexer } from './electron/stableIdentityIndexer.mjs';
import { StableIdentityFileOperationCoordinator } from './electron/stableIdentityFileOperationCoordinator.mjs';
import { StableIdentityUserDataService } from './electron/stableIdentityUserDataService.mjs';
import { runStableIdentityFileOperationsSmoke } from './electron/stableIdentityFileOperationsSmoke.mjs';
import { runSavedPromptPackagedSmoke } from './electron/savedPromptPackagedSmoke.mjs';
import { openAuthorizedCacheDirectory } from './electron/cacheDirectory.mjs';
import { appendEmbeddingSegmentAtOffset } from './electron/embeddingSegmentFile.mjs';
import { hashFileSha256 } from './electron/fileFingerprint.mjs';
import {
  MODEL_INSPECTOR_MIN_HEIGHT,
  MODEL_INSPECTOR_MIN_WIDTH,
  resolveModelInspectorWindowState,
  toggleModelInspectorAlwaysOnTop,
} from './electron/modelInspectorWindowState.mjs';
import { isModelLibraryPathWithinRoots } from './electron/modelLibrarySecurity.mjs';
import { createModelStorageController } from './electron/modelStorage.mjs';
import { isInspectorHuggingFaceLocation, reconcileModelInspectorCatalog } from './electron/modelInspectorCatalog.mjs';
import { MODEL_MEDIA_SCHEME, resolveModelMediaPath, storeModelMedia } from './electron/modelMediaStore.mjs';
import { fetchCivitaiJson, fetchCivitaiImage, normalizeRemoteVersion } from './electron/modelManagerRemote.mjs';
import {
  createPermanentDeleteGrantStore,
  permanentlyDeleteGrantedFiles,
  requestPermanentDeleteConfirmation,
} from './electron/permanentDeletePolicy.mjs';
import { applyReleaseTrialExtension, DAY_MS, TRIAL_DURATION_DAYS, TRIAL_EXTENSION_RELEASE } from './utils/trialPeriod.mjs';
import { resolvePortableRuntime } from './utils/portableRuntime.mjs';
import { buildDetachedViewerLoadTarget, buildDetachedViewerUrl } from './utils/detachedViewerUrl.mjs';
import { getViewerLoadErrorDetails } from './utils/viewerLoadDiagnostics.mjs';
import { createViewerOpenCoordinator, createViewerReadiness, createViewerFocusTracker, presentViewerWindow, openViewerWithRecovery } from './utils/viewerWindowLifecycle.mjs';
import { applyViewerPlacement, createViewerPlacementPersistence, readViewerPlacement, resolveViewerPlacement, sameViewerPlacement } from './utils/viewerWindowPlacement.mjs';
import {
  buildEmbeddingModelDownloadUrl,
  validateEmbeddingModelId,
  validateEmbeddingModelRequest,
} from './electron/embeddingModelPolicy.mjs';
import {
  verifyDownloadedModelFile,
  waitForWritableDrain,
} from './electron/embeddingModelIntegrity.mjs';
import {
  getModel3DSidecarPathIfPresent,
  renameModel3DWithSidecar,
  trashModel3DWithSidecar,
  transferModel3DWithSidecar,
  writeModel3DExportDataWithSidecar,
  writeModel3DExportWithSidecar,
} from './utils/model3DFileOperations.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const desktopRuntime = resolvePortableRuntime();
const LATEST_RELEASE_URL = 'https://github.com/LuqP2/Image-MetaHub/releases/latest';
const PORTABLE_UPDATE_ERROR = 'PORTABLE_UPDATE_UNSUPPORTED';
const permanentDeleteGrants = createPermanentDeleteGrantStore({
  createToken: () => crypto.randomUUID(),
});

// Simple development check
const isDev = !app.isPackaged;
const PACKAGED_DETACHED_VIEWER_SMOKE_SESSION_ID = 'packaged-detached-viewer-smoke';
const packagedDetachedViewerSmokeImagePath = app.isPackaged
  && process.env.GITHUB_ACTIONS === 'true'
  && typeof process.env.IMH_PACKAGED_DETACHED_VIEWER_SMOKE_IMAGE === 'string'
  ? process.env.IMH_PACKAGED_DETACHED_VIEWER_SMOKE_IMAGE.trim()
  : '';
const packagedAutoTagSmokeEnabled = app.isPackaged
  && process.env.GITHUB_ACTIONS === 'true'
  && process.env.IMH_PACKAGED_AUTOTAG_SMOKE === '1';
const gpuMitigationEnabled = process.env.IMH_DISABLE_GPU === '1' || process.env.IMH_DISABLE_GPU === 'true';
const mediaSafeModeEnabled = process.platform === 'darwin' && (process.env.IMH_MEDIA_SAFE_MODE === '1' || process.env.IMH_MEDIA_SAFE_MODE === 'true');
const audioDiagnosticModeEnabled = process.platform === 'darwin' && (process.env.IMH_AUDIO_DIAGNOSTIC_MODE === '1' || process.env.IMH_AUDIO_DIAGNOSTIC_MODE === 'true');
const macOSAudioMitigationOptOut = process.env.IMH_DISABLE_MACOS_AUDIO_MITIGATION === '1'
  || process.env.IMH_DISABLE_MACOS_AUDIO_MITIGATION === 'true'
  || process.env.IMH_ENABLE_OUT_OF_PROCESS_AUDIO === '1'
  || process.env.IMH_ENABLE_OUT_OF_PROCESS_AUDIO === 'true';
const macOSAudioMitigationEnabled = process.platform === 'darwin' && app.isPackaged && !macOSAudioMitigationOptOut;
const provenanceIndexingEnabled = process.env.IMH_ENABLE_PROVENANCE_INDEXING === '1'
  || process.env.IMH_ENABLE_PROVENANCE_INDEXING === 'true';
const packagedProvenanceFileOperationsSmokeEnabled = app.isPackaged
  && process.env.IMH_PACKAGED_PROVENANCE_FILE_OPERATIONS_SMOKE === '1';
const packagedSavedPromptSmokeEnabled = app.isPackaged
  && process.env.IMH_PACKAGED_SAVED_PROMPT_SMOKE === '1';
const packagedCanvasSmokeEnabled = app.isPackaged && process.env.IMH_PACKAGED_CANVAS_SMOKE === '1';
const enabledMediaCommandLineSwitches = [];
const disabledChromiumFeatures = new Set();

if (gpuMitigationEnabled || mediaSafeModeEnabled) {
  app.disableHardwareAcceleration();
  enabledMediaCommandLineSwitches.push('disable-hardware-acceleration');
  console.warn(`[GPU] Hardware acceleration disabled via ${mediaSafeModeEnabled ? 'IMH_MEDIA_SAFE_MODE' : 'IMH_DISABLE_GPU'}.`);
}

if (mediaSafeModeEnabled) {
  app.commandLine.appendSwitch('disable-accelerated-video-decode');
  app.commandLine.appendSwitch('disable-gpu-compositing');
  enabledMediaCommandLineSwitches.push('disable-accelerated-video-decode', 'disable-gpu-compositing');
  disabledChromiumFeatures.add('AudioServiceSandbox');
  console.warn('[Media] macOS media safe mode enabled via IMH_MEDIA_SAFE_MODE.');
}

if (audioDiagnosticModeEnabled) {
  disabledChromiumFeatures.add('AudioServiceSandbox');
  disabledChromiumFeatures.add('AudioServiceOutOfProcess');
  console.warn('[Media] macOS audio diagnostic mode enabled via IMH_AUDIO_DIAGNOSTIC_MODE.');
}

if (macOSAudioMitigationEnabled) {
  // macOS/Electron AudioServiceOutOfProcess appears to crash or fail after a
  // cold system start for at least one user. Silent videos work, while MP3 and
  // MP4 files with audio fail; disabling this path via diagnostics confirmed
  // audio-bearing media playback works.
  disabledChromiumFeatures.add('AudioServiceSandbox');
  disabledChromiumFeatures.add('AudioServiceOutOfProcess');
  console.warn('[Media] macOS packaged audio mitigation enabled. Set IMH_DISABLE_MACOS_AUDIO_MITIGATION=1 to opt out for debugging.');
}

if (disabledChromiumFeatures.size > 0) {
  const disableFeaturesValue = Array.from(disabledChromiumFeatures).join(',');
  app.commandLine.appendSwitch('disable-features', disableFeaturesValue);
  enabledMediaCommandLineSwitches.push(`disable-features=${disableFeaturesValue}`);
}

app.commandLine.appendSwitch('js-flags', '--max-old-space-size=4096');

// WebGPU powers the optional GPU backend for local visual search. Several
// Electron builds keep navigator.gpu behind this switch even when hardware
// acceleration is on, so enable it unless the user disabled the GPU entirely.
if (!gpuMitigationEnabled) {
  app.commandLine.appendSwitch('enable-unsafe-webgpu');
}

const logMainPerf = (event, details = {}) => {
  console.log('[main:perf]', { event, ...details });
};

const elapsedMs = (start) => Number((Date.now() - start).toFixed(2));
const isSlowMainOp = (start, thresholdMs = 500) => Date.now() - start >= thresholdMs;

// Get platform-specific icon
function getIconPath() {
  if (process.platform === 'win32') {
    return path.join(__dirname, 'public', 'icon.ico');
  } else {
    // macOS and Linux prefer PNG
    return path.join(__dirname, 'public', 'branding', 'app-icon.png');
  }
}

const execFileAsync = promisify(execFile);
const DEFAULT_WINDOW_WIDTH = 1400;
const DEFAULT_WINDOW_HEIGHT = 900;
const MIN_WINDOW_WIDTH = 800;
const MIN_WINDOW_HEIGHT = 600;
const FILE_STAT_CONCURRENCY = 64;
const MODEL_3D_METADATA_MAX_BYTES = 16 * 1024 * 1024;
const MEDIA_PROTOCOL_SCHEME = 'imh-media';
const BOARD_MEDIA_PROTOCOL_SCHEME = 'imh-board-media';
const THUMBNAIL_PROTOCOL_SCHEME = 'imh-thumb';
const MODEL_PROTOCOL_SCHEME = 'imh-model';
const THUMBNAIL_CACHE_VERSION = 2;
const THUMBNAIL_MANIFEST_VERSION = 1;
const THUMBNAIL_MANIFEST_FILE = 'thumbnail-manifest-v1.json';
const THUMBNAIL_ALLOWED_EXTENSIONS = new Set(['webp', 'png', 'jpg', 'jpeg']);

const trimJsonChunkPadding = (value) => {
  let end = value.length;
  while (end > 0) {
    const character = value[end - 1];
    if (character.charCodeAt(0) !== 0 && character.trim() !== '') break;
    end -= 1;
  }
  return value.slice(0, end);
};

protocol.registerSchemesAsPrivileged([
  { scheme: 'imh-exr', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
  { scheme: MODEL_MEDIA_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
  {
    scheme: MEDIA_PROTOCOL_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
  {
    scheme: BOARD_MEDIA_PROTOCOL_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
  {
    scheme: THUMBNAIL_PROTOCOL_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
  {
    // Serves the downloaded CLIP weights to the embedding worker. transformers.js
    // fetches model files by URL, and the worker has no preload bridge to read
    // them through, so they need a fetchable origin.
    scheme: MODEL_PROTOCOL_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      corsEnabled: true,
    },
  },
]);

const getMimeTypeFromName = (name) => inferMimeTypeFromName(name);

const parseJsonValue = (value) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    try {
      return JSON.parse(value.replace(/:\s*NaN/g, ': null'));
    } catch {
      return value;
    }
  }
};

const normalizeEmbeddedModel3DExtras = (extras) => {
  if (!extras || typeof extras !== 'object' || Array.isArray(extras)) return null;
  const imageMetaHubData = parseJsonValue(extras.imagemetahub_data);
  if (imageMetaHubData && typeof imageMetaHubData === 'object' && !Array.isArray(imageMetaHubData)) {
    return { imagemetahub_data: imageMetaHubData };
  }

  const workflow = parseJsonValue(extras.workflow);
  const prompt = parseJsonValue(extras.prompt);
  if (workflow && typeof workflow === 'object' || prompt && typeof prompt === 'object') {
    return {
      ...(workflow && typeof workflow === 'object' ? { workflow } : {}),
      ...(prompt && typeof prompt === 'object' ? { prompt } : {}),
    };
  }
  return null;
};

const readModel3DMetadata = async (filePath) => {
  const sidecarPath = `${filePath}.imagemetahub.json`;
  try {
    const sidecarStats = await fs.stat(sidecarPath);
    if (sidecarStats.isFile() && sidecarStats.size <= MODEL_3D_METADATA_MAX_BYTES) {
      const sidecar = JSON.parse(await fs.readFile(sidecarPath, 'utf8'));
      if (sidecar && typeof sidecar === 'object' && !Array.isArray(sidecar)) {
        return { metadata: { imagemetahub_data: sidecar }, source: 'sidecar' };
      }
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      console.warn('[model3d] Could not read metadata sidecar:', error?.message || error);
    }
  }

  const extension = path.extname(filePath).toLowerCase();
  if (extension === '.gltf') {
    const handle = await fs.open(filePath, 'r');
    try {
      const stats = await handle.stat();
      if (!stats.isFile() || stats.size <= 0 || stats.size > MODEL_3D_METADATA_MAX_BYTES) {
        return { metadata: null, source: 'none' };
      }
      const jsonBuffer = Buffer.alloc(stats.size);
      const jsonRead = await handle.read(jsonBuffer, 0, stats.size, 0);
      if (jsonRead.bytesRead !== stats.size) return { metadata: null, source: 'none' };
      const document = JSON.parse(jsonBuffer.toString('utf8'));
      return { metadata: normalizeEmbeddedModel3DExtras(document?.asset?.extras), source: 'embedded' };
    } finally {
      await handle.close();
    }
  }
  if (extension !== '.glb') {
    return { metadata: null, source: 'none' };
  }

  const handle = await fs.open(filePath, 'r');
  try {
    const header = Buffer.alloc(20);
    const headerRead = await handle.read(header, 0, header.length, 0);
    if (headerRead.bytesRead < 20 || header.toString('ascii', 0, 4) !== 'glTF') {
      return { metadata: null, source: 'none' };
    }
    const jsonLength = header.readUInt32LE(12);
    const jsonType = header.readUInt32LE(16);
    if (jsonType !== 0x4e4f534a || jsonLength <= 0 || jsonLength > MODEL_3D_METADATA_MAX_BYTES) {
      return { metadata: null, source: 'none' };
    }
    const jsonBuffer = Buffer.alloc(jsonLength);
    const jsonRead = await handle.read(jsonBuffer, 0, jsonLength, 20);
    if (jsonRead.bytesRead !== jsonLength) return { metadata: null, source: 'none' };
    const document = JSON.parse(trimJsonChunkPadding(jsonBuffer.toString('utf8')));
    return { metadata: normalizeEmbeddedModel3DExtras(document?.asset?.extras), source: 'embedded' };
  } finally {
    await handle.close();
  }
};

const getSafeFileDetails = async (filePath) => {
  const fileName = path.basename(String(filePath || ''));
  const extension = path.extname(fileName).toLowerCase();
  const mimeType = getMimeTypeFromName(fileName) || null;
  let fileSize = null;

  try {
    const stats = await fs.stat(filePath);
    fileSize = stats.isFile() ? stats.size : null;
  } catch {
    fileSize = null;
  }

  return { fileName, extension, mimeType, fileSize };
};

const redactDiagnosticText = (value, maxLength = 500) => {
  if (typeof value !== 'string') return null;

  return value
    .replace(/[a-zA-Z][a-zA-Z\d+.-]*:\/\/\S+/g, '[redacted-url]')
    .replace(/(?:[A-Za-z]:[\\/]|\/)(?:[^\s"'<>|?*]+[\\/])*[^\s"'<>|?*]*/g, '[redacted-path]')
    .slice(0, maxLength);
};

const getMediaProtocolErrorType = (error) => {
  if (!error) return 'UNKNOWN_ERROR';
  if (error.code === 'ENOENT' || error.message?.includes('no such file')) return 'FILE_NOT_FOUND';
  if (error.code === 'EACCES' || error.code === 'EPERM') return 'PERMISSION_ERROR';
  return 'UNKNOWN_ERROR';
};

const buildMediaProtocolUrl = (filePath) => {
  const normalizedFilePath = path.resolve(filePath);
  return `${MEDIA_PROTOCOL_SCHEME}://local/?path=${encodeURIComponent(normalizedFilePath)}`;
};

const buildBoardMediaProtocolUrl = (boardId, filePath) => {
  const normalizedFilePath = path.resolve(filePath);
  const params = new URLSearchParams({
    boardId: String(boardId || ''),
    path: normalizedFilePath,
  });
  return `${BOARD_MEDIA_PROTOCOL_SCHEME}://local/?${params.toString()}`;
};

const normalizeThumbnailExtension = (extension) => {
  const normalized = String(extension || 'webp').replace(/^\./, '').toLowerCase();
  return THUMBNAIL_ALLOWED_EXTENSIONS.has(normalized) ? normalized : 'webp';
};

const getThumbnailSafeId = (thumbnailId) => {
  const id = String(thumbnailId || '');
  const MAX_FILENAME_LENGTH = 160;

  if (id.length > MAX_FILENAME_LENGTH) {
    return crypto.createHash('md5').update(id).digest('hex');
  }

  return id.replace(/[^a-zA-Z0-9-_]/g, '_');
};

const getThumbnailFileName = (thumbnailId, extension = 'webp') => {
  return `${getThumbnailSafeId(thumbnailId)}.${normalizeThumbnailExtension(extension)}`;
};

const buildThumbnailProtocolUrl = (thumbnailId, extension = 'webp') => {
  const params = new URLSearchParams({
    id: String(thumbnailId || ''),
    ext: normalizeThumbnailExtension(extension),
  });
  return `${THUMBNAIL_PROTOCOL_SCHEME}://local/?${params.toString()}`;
};

const registerMediaProtocol = () => {
  protocol.registerFileProtocol(MEDIA_PROTOCOL_SCHEME, async (request, callback) => {
    let safeDetails = { fileName: null, extension: null, mimeType: null, fileSize: null };
    try {
      const requestUrl = new URL(request.url);
      const requestedPath = requestUrl.searchParams.get('path');
      if (!requestedPath) {
        logProcessEvent({
          kind: 'imh-media-protocol',
          status: 'failed',
          errorType: 'MISSING_PATH',
        });
        callback({ error: -6 });
        return;
      }

      const normalizedFilePath = path.resolve(requestedPath);
      if (path.extname(normalizedFilePath).toLowerCase() === '.exr') { callback({ error: -10 }); return; }
      safeDetails = await getSafeFileDetails(normalizedFilePath);
      if (!isReadPathAllowed(normalizedFilePath)) {
        console.error('SECURITY VIOLATION: Attempted to load media outside of allowed directories.');
        console.error('  [imh-media] Requested path:', requestedPath);
        console.error('  [imh-media] Normalized path:', normalizedFilePath);
        console.error('  [imh-media] Allowed directories:', Array.from(allowedDirectoryPaths));
        logProcessEvent({
          kind: 'imh-media-protocol',
          status: 'failed',
          errorType: 'PERMISSION_DENIED',
          ...safeDetails,
        });
        callback({ error: -10 });
        return;
      }

      await fs.access(normalizedFilePath);
      logProcessEvent({
        kind: 'imh-media-protocol',
        status: 'served',
        ...safeDetails,
      });
      callback({ path: normalizedFilePath });
    } catch (error) {
      console.error('Error serving media protocol request:', error);
      logProcessEvent({
        kind: 'imh-media-protocol',
        status: 'failed',
        errorType: getMediaProtocolErrorType(error),
        errorCode: error?.code ?? null,
        errorMessage: redactDiagnosticText(error?.message),
        ...safeDetails,
      });
      callback({ error: -2 });
    }
  });
};

const registerBoardMediaProtocol = () => {
  protocol.registerFileProtocol(BOARD_MEDIA_PROTOCOL_SCHEME, async (request, callback) => {
    try {
      const requestUrl = new URL(request.url);
      const boardId = requestUrl.searchParams.get('boardId');
      const requestedPath = requestUrl.searchParams.get('path');
      if (!boardId || !requestedPath) {
        callback({ error: -6 });
        return;
      }

      const normalizedFilePath = path.resolve(requestedPath);
      if (path.extname(normalizedFilePath).toLowerCase() === '.exr') {
        callback({ error: -10 });
        return;
      }

      if (!boardExternalAccess.allows(boardId, normalizedFilePath)) {
        callback({ error: -10 });
        return;
      }

      await fs.access(normalizedFilePath);
      callback({ path: normalizedFilePath });
    } catch {
      callback({ error: -2 });
    }
  });
};

const registerThumbnailProtocol = () => {
  protocol.registerFileProtocol(THUMBNAIL_PROTOCOL_SCHEME, async (request, callback) => {
    try {
      const requestUrl = new URL(request.url);
      const thumbnailId = requestUrl.searchParams.get('id');
      const extension = normalizeThumbnailExtension(requestUrl.searchParams.get('ext'));

      if (!thumbnailId) {
        callback({ error: -6 });
        return;
      }

      const rootPath = await getCacheRootPath();
      const cacheDir = await getThumbnailCacheDir(rootPath);
      const filePath = path.resolve(cacheDir, getThumbnailFileName(thumbnailId, extension));

      if (!isSameOrChildPath(normalizeAllowedPath(filePath), normalizeAllowedPath(cacheDir))) {
        console.error('SECURITY VIOLATION: Attempted to load thumbnail outside of cache directory.');
        console.error('  [imh-thumb] Requested id:', thumbnailId);
        console.error('  [imh-thumb] Resolved path:', filePath);
        console.error('  [imh-thumb] Cache dir:', cacheDir);
        callback({ error: -10 });
        return;
      }

      await fs.access(filePath);
      callback({ path: filePath });
    } catch (error) {
      console.error('Error serving thumbnail protocol request:', request.url, error);
      callback({ error: -2 });
    }
  });
};

const getEmbeddingModelsRoot = () => path.join(app.getPath('userData'), 'models');

// Models are app-scoped, not library-scoped, so they stay in userData even when
// the user points the cache at another drive. The Hugging Face `org/name`
// layout is preserved on disk so imh-model:// URLs map straight to files.
const getEmbeddingModelDir = (modelId) => {
  const safeModelId = String(modelId || '').replace(/[^a-zA-Z0-9-_./]/g, '_');
  const modelsRoot = getEmbeddingModelsRoot();
  const resolved = path.resolve(modelsRoot, safeModelId);
  if (!isSameOrChildPath(normalizeAllowedPath(resolved), normalizeAllowedPath(modelsRoot))) {
    throw new Error(`Rejected model id: ${modelId}`);
  }
  return resolved;
};

// Individual file entries (`files`) come from the renderer's model descriptor and
// are joined onto modelDir with no validation elsewhere; unlike modelId above and
// every cache-sidecar path in this file, a `file` was never checked for escaping
// its directory. path.resolve neutralizes both `../..` segments and an absolute
// `file`, and isSameOrChildPath is the final gate.
const resolveEmbeddingModelFilePath = (modelDir, file) => {
  if (typeof file !== 'string' || !file) {
    throw new Error(`Rejected model file: ${file}`);
  }
  const resolved = path.resolve(modelDir, file);
  if (!isSameOrChildPath(normalizeAllowedPath(resolved), normalizeAllowedPath(modelDir))) {
    throw new Error(`Rejected model file: ${file}`);
  }
  return resolved;
};

let embeddingModelDownload = null;

const registerModelProtocol = () => {
  protocol.registerFileProtocol(MODEL_PROTOCOL_SCHEME, async (request, callback) => {
    try {
      const requestUrl = new URL(request.url);
      const relativePath = decodeURIComponent(requestUrl.pathname).replace(/^\/+/, '');
      const modelsRoot = getEmbeddingModelsRoot();
      const filePath = path.resolve(modelsRoot, relativePath);

      if (!isSameOrChildPath(normalizeAllowedPath(filePath), normalizeAllowedPath(modelsRoot))) {
        console.error('SECURITY VIOLATION: Attempted to load a model file outside of the models directory.');
        console.error('  [imh-model] Requested path:', relativePath);
        callback({ error: -10 });
        return;
      }

      await fs.access(filePath);
      callback({ path: filePath });
    } catch (error) {
      console.error('Error serving model protocol request:', request.url, error);
      callback({ error: -6 });
    }
  });
};

const parseFrameRate = (value) => {
  if (typeof value !== 'string' || !value.includes('/')) {
    return null;
  }
  const [num, den] = value.split('/').map((part) => Number(part));
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) {
    return null;
  }
  return num / den;
};

const buildVideoInfoFromProbe = (stream, format) => {
  const frameRate = parseFrameRate(stream?.r_frame_rate) ?? parseFrameRate(stream?.avg_frame_rate);
  const frameCount = typeof stream?.nb_frames === 'string' ? Number(stream.nb_frames) : stream?.nb_frames;
  const durationValue = typeof format?.duration === 'string' ? Number(format.duration) : format?.duration;

  return {
    frame_rate: Number.isFinite(frameRate) ? frameRate : null,
    frame_count: Number.isFinite(frameCount) ? frameCount : null,
    duration_seconds: Number.isFinite(durationValue) ? durationValue : null,
    width: typeof stream?.width === 'number' ? stream.width : null,
    height: typeof stream?.height === 'number' ? stream.height : null,
    codec: stream?.codec_name || null,
    format: format?.format_name || null,
  };
};

const normalizeProbeNumber = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const buildAudioInfoFromProbe = (stream, format) => {
  const durationValue = normalizeProbeNumber(stream?.duration) ?? normalizeProbeNumber(format?.duration);

  return {
    duration_seconds: durationValue,
    codec: stream?.codec_name || null,
    format: format?.format_name || null,
    sample_rate: normalizeProbeNumber(stream?.sample_rate),
    channels: normalizeProbeNumber(stream?.channels),
    bit_rate: normalizeProbeNumber(stream?.bit_rate) ?? normalizeProbeNumber(format?.bit_rate),
  };
};

async function readMediaMetadataWithFfprobe(filePath) {
  const ffprobePath = process.env.FFPROBE_PATH || 'ffprobe';
  const { stdout } = await execFileAsync(ffprobePath, [
    '-v', 'quiet',
    '-print_format', 'json',
    '-show_streams',
    '-show_format',
    filePath,
  ], { encoding: 'utf8' });

  const output = typeof stdout === 'string' ? stdout : stdout.toString('utf8');
  const payload = JSON.parse(output);
  const format = payload?.format ?? {};
  const tags = Object.fromEntries(Object.entries(format.tags ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
  const streams = Array.isArray(payload?.streams) ? payload.streams : [];
  const videoStream = streams.find((stream) => stream?.codec_type === 'video') ?? null;
  const audioStream = streams.find((stream) => stream?.codec_type === 'audio') ?? null;

  return {
    comment: tags.comment,
    description: tags.description,
    title: tags.title,
    prompt: tags.prompt,
    workflow: tags.workflow,
    video: videoStream ? buildVideoInfoFromProbe(videoStream, format) : buildVideoInfoFromProbe({}, format),
    audio: audioStream ? buildAudioInfoFromProbe(audioStream, format) : null,
  };
}

let mainWindow;
let appIsQuitting = false;
let boardPersistence = null;
const boardCloseCoordinator = createBoardCloseCoordinator({
  requestFlush: requestId => mainWindow?.webContents.send('boards:flush-requested', requestId),
  flushRepository: () => boardPersistence?.flush() ?? Promise.resolve(),
  confirmFailure: async error => {
    if (!mainWindow || mainWindow.isDestroyed()) return 'cancel';
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'warning', title: 'Canvas changes could not be saved', message: error.message,
      buttons: ['Try again', 'Cancel close', 'Exit and discard unsaved changes'], defaultId: 0, cancelId: 1,
    });
    if (result.response === 1) mainWindow?.webContents.send('boards:close-cancelled');
    return ['retry', 'cancel', 'discard'][result.response];
  },
});
let disposeMainWindowRecovery = null;
let rendererRecoveryState = null;
let licenseManager;
let provenanceRepositoryLifecycle;
let stableIdentityIndexer;
let stableIdentityFileOperationCoordinator;
let stableIdentityUserDataService;
const detachedImageViewerWindows = new Map();
const comparisonSettingsWindows = new Set();
const coordinateViewerOpen = createViewerOpenCoordinator();
const viewerFocusTracker = createViewerFocusTracker();
let viewerDiagnosticSequence = 0;
function traceViewerLifecycle(viewerWindow, stage, code, details = {}) {
  viewerWindow.__viewerDiagnosticId ??= ++viewerDiagnosticSequence;
  console.log('[image-viewer-lifecycle]', viewerWindow.__viewerDiagnosticId, stage, code ?? '', details);
  logProcessEvent({ kind: 'image-viewer-lifecycle', windowId: viewerWindow.__viewerDiagnosticId, stage, ...(code !== undefined ? { code } : {}), ...details });
}
const detachedImageViewerSnapshots = new Map();
const idleMacImageViewerWindows = new Set();
const MAX_IDLE_MAC_IMAGE_VIEWERS = 1;
const detachedImageViewerRequestResolvers = new Map();
let modelInspectorWindow = null;
let modelInspectorSnapshot = null;
let modelInspectorMainSelectedId = null;

async function executeWithStableIdentity(options) {
  if (!stableIdentityFileOperationCoordinator) {
    return { value: await options.perform(), provenance: { enabled: false, available: false } };
  }
  return stableIdentityFileOperationCoordinator.executeKnownOperation(options);
}

async function continuePendingStableIdentityDelete(options) {
  if (!stableIdentityFileOperationCoordinator || !options.operationId) {
    return executeWithStableIdentity({
      kind: 'delete',
      sourcePath: options.sourcePath,
      perform: options.perform,
    });
  }
  return stableIdentityFileOperationCoordinator.continuePendingDelete(options);
}
let packagedDetachedViewerSmokeReadyResolver = null;
let comfyUIView = null;
let comfyUIViewConfiguredUrl = '';
let comfyUIViewState = {
  url: '',
  title: '',
  isLoading: false,
  canGoBack: false,
  canGoForward: false,
  visible: false,
  lastLoadFailed: false,
};
let skippedVersions = new Set();
let isManualUpdateCheck = false;

function buildUpdateNotificationPayload(info = {}) {
  const version = info.version || app.getVersion();
  const releaseNotes = Array.isArray(info.releaseNotes)
    ? info.releaseNotes.map((note) => ({
        version: note.version,
        note: String(note.note || '').trim(),
      })).filter((note) => note.note)
    : typeof info.releaseNotes === 'string'
      ? info.releaseNotes
      : undefined;

  return {
    version,
    releaseName: info.releaseName,
    releaseNotes,
    releaseDate: info.releaseDate,
    manualDownload: process.platform === 'darwin',
    changelogUrl: `https://github.com/LuqP2/Image-MetaHub/releases/tag/v${version}`,
  };
}


// --- Zoom Management ---
const ZOOM_STEP = 0.1;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

function getSafeWebContents() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    return mainWindow.webContents;
  }
  return null;
}

function setZoomFactor(factor) {
  const contents = getSafeWebContents();
  if (!contents) return;

  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, factor));
  contents.setZoomFactor(clamped);
  syncComfyUIViewZoomFactor(clamped);

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('zoom-factor-changed', clamped);
  }
}

function resetZoom() {
  setZoomFactor(1);
}

function adjustZoom(delta) {
  const contents = getSafeWebContents();
  if (!contents) return;

  const currentZoom = contents.getZoomFactor();
  setZoomFactor(currentZoom + delta);
}

const zoomMenuItems = (t) => [
  {
    label: t('settings.native.resetZoom'),
    accelerator: 'CmdOrCtrl+0',
    click: resetZoom
  },
  {
    label: t('settings.native.zoomIn'),
    accelerator: 'CmdOrCtrl+=',
    click: () => adjustZoom(ZOOM_STEP)
  },
  {
    label: t('settings.native.zoomInPlus'),
    accelerator: 'CmdOrCtrl+Plus',
    visible: false,
    click: () => adjustZoom(ZOOM_STEP)
  },
  {
    label: t('settings.native.zoomInNumpad'),
    accelerator: 'CmdOrCtrl+numadd',
    visible: false,
    click: () => adjustZoom(ZOOM_STEP)
  },
  {
    label: t('settings.native.zoomOut'),
    accelerator: 'CmdOrCtrl+-',
    click: () => adjustZoom(-ZOOM_STEP)
  },
  {
    label: t('settings.native.zoomOutNumpad'),
    accelerator: 'CmdOrCtrl+numsub',
    visible: false,
    click: () => adjustZoom(-ZOOM_STEP)
  }
];

// --- Settings Management ---
const settingsPath = path.join(app.getPath('userData'), 'settings.json');
const settingsTempPath = `${settingsPath}.tmp`;
const settingsBackupPath = `${settingsPath}.bak`;
let cachedSettings = null;
let settingsWriteQueue = Promise.resolve();

const SETTINGS_WRITE_RETRY_DELAYS_MS = [0, 50, 150];
const CACHE_CHUNK_REPLACE_RETRY_DELAYS_MS = [0, 75, 200, 500, 1000];

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readSettingsFile(filePath) {
  const data = await fs.readFile(filePath, 'utf-8');
  const parsed = JSON.parse(data);

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid settings payload in ${path.basename(filePath)}`);
  }

  return parsed;
}

async function writeFileAndSync(filePath, data) {
  const handle = await fs.open(filePath, 'w');
  try {
    await handle.writeFile(data, 'utf-8');
    await handle.sync();
  } finally {
    await handle.close();
  }
}

async function replaceFileWithRetry(sourcePath, destinationPath) {
  let lastError = null;

  for (const delayMs of SETTINGS_WRITE_RETRY_DELAYS_MS) {
    if (delayMs > 0) {
      await delay(delayMs);
    }

    try {
      await fs.rename(sourcePath, destinationPath);
      return;
    } catch (error) {
      lastError = error;

      if (error?.code === 'ENOENT') {
        throw error;
      }
    }
  }

  throw lastError;
}

async function unlinkCacheChunkWithRetry(filePath) {
  let lastError = null;

  for (const delayMs of CACHE_CHUNK_REPLACE_RETRY_DELAYS_MS) {
    if (delayMs > 0) {
      await delay(delayMs);
    }

    try {
      await fs.unlink(filePath);
      return;
    } catch (error) {
      if (error?.code === 'ENOENT') {
        return;
      }

      lastError = error;
      if (error?.code !== 'EBUSY' && error?.code !== 'EPERM') {
        throw error;
      }
    }
  }

  throw lastError;
}

async function renameCacheChunkWithRetry(sourcePath, destinationPath) {
  let lastError = null;

  for (const delayMs of CACHE_CHUNK_REPLACE_RETRY_DELAYS_MS) {
    if (delayMs > 0) {
      await delay(delayMs);
    }

    try {
      await fs.rename(sourcePath, destinationPath);
      return;
    } catch (error) {
      lastError = error;
      if (error?.code === 'ENOENT') {
        throw error;
      }
      if (error?.code !== 'EBUSY' && error?.code !== 'EPERM') {
        throw error;
      }
    }
  }

  throw lastError;
}

async function readSettings() {
  // Use cache if available and fresh (optional TTL could be added, but invalidated on save is enough for this app)
  if (cachedSettings) return cachedSettings;

  try {
    cachedSettings = await readSettingsFile(settingsPath);
    return cachedSettings;
  } catch (error) {
    const primaryError = error;

    for (const recoveryPath of [settingsTempPath, settingsBackupPath]) {
      try {
        const recoveredSettings = await readSettingsFile(recoveryPath);
        await replaceFileWithRetry(recoveryPath, settingsPath);
        cachedSettings = recoveredSettings;
        console.warn(`Recovered settings from ${path.basename(recoveryPath)} after primary settings read failed.`);
        return cachedSettings;
      } catch (recoveryError) {
        if (recoveryError?.code !== 'ENOENT') {
          console.warn(`Failed to recover settings from ${path.basename(recoveryPath)}:`, recoveryError);
        }
      }
    }

    if (primaryError?.code !== 'ENOENT') {
      console.warn('Failed to read settings, using defaults:', primaryError);
    }

    // If file doesn't exist or is invalid, return empty object
    return {};
  }
}

async function saveSettings(settings) {
  const serializedSettings = JSON.stringify(settings, null, 2);

  try {
    await fs.mkdir(path.dirname(settingsPath), { recursive: true });

    try {
      await fs.copyFile(settingsPath, settingsBackupPath);
    } catch (backupError) {
      if (backupError?.code !== 'ENOENT') {
        console.warn('Failed to refresh settings backup before save:', backupError);
      }
    }

    await fs.rm(settingsTempPath, { force: true });
    await writeFileAndSync(settingsTempPath, serializedSettings);
    await replaceFileWithRetry(settingsTempPath, settingsPath);

    const verifiedSettings = await readSettingsFile(settingsPath);
    if (JSON.stringify(verifiedSettings) !== JSON.stringify(settings)) {
      throw new Error('Settings verification failed after write.');
    }

    await fs.copyFile(settingsPath, settingsBackupPath);
    cachedSettings = settings; // Update cache
    return { success: true };
  } catch (error) {
    cachedSettings = null;
    console.error('Error saving settings:', error);
    try {
      await fs.rm(settingsTempPath, { force: true });
    } catch (cleanupError) {
      console.warn('Failed to clean up temporary settings file:', cleanupError);
    }
    throw error;
  }
}

function queueSettingsUpdate(updater) {
  const applyUpdate = async () => {
    const currentSettings = await readSettings();
    const nextSettings = await updater(currentSettings ?? {});
    if (nextSettings !== currentSettings) await saveSettings(nextSettings);
    return nextSettings;
  };

  const queuedUpdate = settingsWriteQueue.then(applyUpdate, applyUpdate);
  settingsWriteQueue = queuedUpdate.then(
    () => undefined,
    () => undefined,
  );

  return queuedUpdate;
}

function mergeSettingsUpdate(currentSettings, newSettings) {
  const currentAppVersion = app.getVersion();
  const nextSettings = {
    ...currentSettings,
    ...newSettings,
  };

  if (currentSettings?.detachedImageViewerWindowState) {
    nextSettings.detachedImageViewerWindowState = currentSettings.detachedImageViewerWindowState;
  } else {
    delete nextSettings.detachedImageViewerWindowState;
  }

  // Trial extension records are owned by main and survive stale renderer writes.
  const currentLicense = currentSettings?.license;
  const releaseTrial = currentLicense?.trialRelease023;
  if (releaseTrial?.grantedAt || (newSettings?.license && typeof newSettings.license === 'object')) {
    nextSettings.license = {
      ...currentLicense,
      ...newSettings.license,
      trialExtensionStartDate: currentLicense?.trialExtensionStartDate ?? null,
      trialRelease023: releaseTrial ?? null,
      ...(releaseTrial?.grantedAt ? {
        trialActivated: currentLicense.trialActivated,
        trialStartDate: currentLicense.trialStartDate,
      } : {}),
    };
  }

  if (
    currentSettings?.lastViewedVersion === currentAppVersion &&
    newSettings?.lastViewedVersion !== currentAppVersion
  ) {
    nextSettings.lastViewedVersion = currentAppVersion;
  }

  return nextSettings;
}


async function getCacheRootPath() {
  if (desktopRuntime.isPortable) {
    return app.getPath('userData');
  }

  const settings = await readSettings();
  if (settings && typeof settings.cachePath === 'string' && settings.cachePath.trim().length > 0) {
    return settings.cachePath;
  }
  return app.getPath('userData');
}

async function getThumbnailCacheDir(rootPath = null) {
  const resolvedRoot = rootPath || await getCacheRootPath();
  const cacheDir = path.join(resolvedRoot, 'thumbnails');
  await fs.mkdir(cacheDir, { recursive: true });
  return cacheDir;
}

async function getThumbnailCachePath(thumbnailId, extension = 'webp', rootPath = null) {
  const cacheDir = await getThumbnailCacheDir(rootPath);
  return path.join(cacheDir, getThumbnailFileName(thumbnailId, extension));
}

function getThumbnailManifestPath(rootPath) {
  return path.join(rootPath, 'thumbnails', THUMBNAIL_MANIFEST_FILE);
}

const thumbnailManifestStates = new Map();

function createEmptyThumbnailManifest() {
  return {
    version: THUMBNAIL_MANIFEST_VERSION,
    entries: {},
  };
}

async function loadThumbnailManifest(rootPath) {
  const existing = thumbnailManifestStates.get(rootPath);
  if (existing?.loaded) {
    return existing;
  }

  // Wait for loading if already in progress (race condition prevention)
  if (existing?.loadingPromise) {
    await existing.loadingPromise;
    return existing;
  }

  const state = existing || {
    loaded: false,
    manifest: createEmptyThumbnailManifest(),
    writeTimer: null,
    writePromise: Promise.resolve(),
    loadingPromise: null,
  };

  // Create shared loading promise and store state in Map BEFORE I/O
  state.loadingPromise = (async () => {
    try {
      const manifestPath = getThumbnailManifestPath(rootPath);
      const raw = await fs.readFile(manifestPath, 'utf8');
      const parsed = JSON.parse(raw);
      state.manifest = {
        version: THUMBNAIL_MANIFEST_VERSION,
        entries: parsed && typeof parsed.entries === 'object' && parsed.entries
          ? parsed.entries
          : {},
      };
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.warn('[ThumbnailManifest] Failed to read thumbnail manifest, starting fresh:', error.message);
      }
      state.manifest = createEmptyThumbnailManifest();
    }

    state.loaded = true;
    state.loadingPromise = null;
  })();

  thumbnailManifestStates.set(rootPath, state);
  await state.loadingPromise;
  return state;
}

function scheduleThumbnailManifestWrite(rootPath, state) {
  if (state.writeTimer) {
    clearTimeout(state.writeTimer);
  }

  state.writeTimer = setTimeout(() => {
    state.writeTimer = null;
    state.writePromise = state.writePromise
      .catch(() => undefined)
      .then(async () => {
        try {
          if (thumbnailManifestStates.get(rootPath) !== state) {
            return;
          }
          const cacheDir = await getThumbnailCacheDir(rootPath);
          const manifestPath = path.join(cacheDir, THUMBNAIL_MANIFEST_FILE);
          if (thumbnailManifestStates.get(rootPath) !== state) {
            return;
          }
          await fs.writeFile(manifestPath, JSON.stringify(state.manifest, null, 2), 'utf8');
        } catch (error) {
          console.warn('[ThumbnailManifest] Failed to write thumbnail manifest:', error.message);
        }
      });
  }, 250);
}

function clearThumbnailManifestState(rootPath) {
  const state = thumbnailManifestStates.get(rootPath);
  if (state?.writeTimer) {
    clearTimeout(state.writeTimer);
    state.writeTimer = null;
  }
  thumbnailManifestStates.delete(rootPath);
}

async function upsertThumbnailManifestEntry(rootPath, entry) {
  const state = await loadThumbnailManifest(rootPath);
  state.manifest.entries[entry.thumbnailId] = {
    ...state.manifest.entries[entry.thumbnailId],
    ...entry,
    manifestVersion: THUMBNAIL_MANIFEST_VERSION,
  };
  scheduleThumbnailManifestWrite(rootPath, state);
}

async function removeThumbnailManifestEntry(rootPath, thumbnailId) {
  const state = await loadThumbnailManifest(rootPath);
  if (!state.manifest.entries[thumbnailId]) {
    return;
  }
  delete state.manifest.entries[thumbnailId];
  scheduleThumbnailManifestWrite(rootPath, state);
}

function buildThumbnailManifestEntry(candidate, thumbnailId, extension, filePath, generatedAt = Date.now()) {
  return {
    imageId: candidate.imageId || candidate.id || null,
    originalRelativePath: candidate.originalRelativePath || candidate.name || null,
    lastModified: Number.isFinite(candidate.lastModified) ? candidate.lastModified : null,
    contentModifiedMs: Number.isFinite(candidate.contentModifiedMs) ? candidate.contentModifiedMs : null,
    fileSize: Number.isFinite(candidate.fileSize) ? candidate.fileSize : null,
    thumbnailId,
    thumbnailKey: thumbnailId,
    fileName: path.basename(filePath),
    extension: normalizeThumbnailExtension(extension),
    generatedAt,
    algorithmVersion: candidate.algorithmVersion || `v${THUMBNAIL_CACHE_VERSION}`,
  };
}

function isManifestEntryCompatible(entry, candidate) {
  if (!entry) {
    return false;
  }

  if (
    Number.isFinite(candidate.lastModified) &&
    Number.isFinite(entry.lastModified) &&
    entry.lastModified !== candidate.lastModified
  ) {
    return false;
  }

  if (
    Number.isFinite(candidate.fileSize) &&
    Number.isFinite(entry.fileSize) &&
    entry.fileSize !== candidate.fileSize
  ) {
    return false;
  }

  return true;
}

async function findCachedThumbnail(rootPath, candidate) {
  if (!candidate?.thumbnailId) {
    return null;
  }

  const state = await loadThumbnailManifest(rootPath);
  
  // Check versioned thumbnail ID first
  let manifestEntry = state.manifest.entries[candidate.thumbnailId];
  if (isManifestEntryCompatible(manifestEntry, candidate)) {
    const extension = manifestEntry.extension || 'webp';
    const filePath = await getThumbnailCachePath(manifestEntry.thumbnailId, extension, rootPath);
    try {
      await fs.access(filePath);
      return {
        thumbnailId: manifestEntry.thumbnailId,
        url: buildThumbnailProtocolUrl(manifestEntry.thumbnailId, extension),
        extension,
        source: 'manifest',
        legacy: false,
      };
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
      await removeThumbnailManifestEntry(rootPath, manifestEntry.thumbnailId);
    }
  }

  // Check legacy thumbnail ID in manifest (avoids filesystem scan for users with old cache)
  if (candidate.legacyThumbnailId) {
    manifestEntry = state.manifest.entries[candidate.legacyThumbnailId];
    if (isManifestEntryCompatible(manifestEntry, candidate)) {
      const extension = manifestEntry.extension || 'webp';
      const filePath = await getThumbnailCachePath(manifestEntry.thumbnailId, extension, rootPath);
      try {
        await fs.access(filePath);
        return {
          thumbnailId: manifestEntry.thumbnailId,
          url: buildThumbnailProtocolUrl(manifestEntry.thumbnailId, extension),
          extension,
          source: 'manifest',
          legacy: true,
        };
      } catch (error) {
        if (error.code !== 'ENOENT') {
          throw error;
        }
        await removeThumbnailManifestEntry(rootPath, manifestEntry.thumbnailId);
      }
    }
  }

  const idsToCheck = [
    { thumbnailId: candidate.thumbnailId, legacy: false },
    ...(candidate.legacyThumbnailId ? [{ thumbnailId: candidate.legacyThumbnailId, legacy: true }] : []),
  ];

  for (const { thumbnailId, legacy } of idsToCheck) {
    for (const extension of ['webp', 'png', 'jpg', 'jpeg']) {
      const filePath = await getThumbnailCachePath(thumbnailId, extension, rootPath);
      try {
        await fs.access(filePath);
        await upsertThumbnailManifestEntry(
          rootPath,
          buildThumbnailManifestEntry(candidate, thumbnailId, extension, filePath)
        );
        return {
          thumbnailId,
          url: buildThumbnailProtocolUrl(thumbnailId, extension),
          extension,
          source: 'filesystem',
          legacy,
        };
      } catch (error) {
        if (error.code !== 'ENOENT') {
          throw error;
        }
      }
    }
  }

  return null;
}

function getDiagnosticsLogPaths() {
  const paths = [];

  try {
    paths.push(path.join(app.getPath('userData'), 'logs', 'process-events.log'));
  } catch (error) {
    console.error('Failed to resolve userData diagnostics log path:', error);
  }

  try {
    paths.push(path.join(app.getPath('logs'), 'process-events.log'));
  } catch (error) {
    console.error('Failed to resolve app logs diagnostics path:', error);
  }

  return [...new Set(paths)];
}

function logProcessEvent(details = {}) {
  try {
    const payload = {
      timestamp: new Date().toISOString(),
      appVersion: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      isPackaged: app.isPackaged,
      electronVersion: process.versions.electron,
      chromeVersion: process.versions.chrome,
      memoryUsage: process.memoryUsage(),
      ...details,
    };
    const line = `${JSON.stringify(payload)}\n`;

    for (const logPath of getDiagnosticsLogPaths()) {
      fsSync.mkdirSync(path.dirname(logPath), { recursive: true });
      fsSync.appendFileSync(logPath, line, 'utf8');
    }

    const legacyCrashLogPath = path.join(app.getPath('userData'), 'renderer-crashes.log');
    fsSync.appendFileSync(legacyCrashLogPath, line, 'utf8');
  } catch (error) {
    console.error('Failed to write process diagnostics log:', error);
  }
}

const audioServiceCrashSummary = new Map();
let audioServiceCrashTotal = 0;

function logAudioServiceCrashSummary(details = {}) {
  const reason = details?.reason ?? 'unknown';
  const exitCode = details?.exitCode ?? 'unknown';
  const key = `${reason}:${exitCode}`;
  const count = (audioServiceCrashSummary.get(key) ?? 0) + 1;
  audioServiceCrashSummary.set(key, count);
  audioServiceCrashTotal += 1;

  logProcessEvent({
    kind: 'audio-service-crash-summary',
    serviceName: 'audio.mojom.AudioService',
    reason,
    exitCode,
    count,
    totalCount: audioServiceCrashTotal,
  });
}

function registerProcessDiagnostics() {
  logProcessEvent({
    kind: 'app-startup',
    logs: getDiagnosticsLogPaths(),
    gpuMitigationEnabled,
    macOSAudioMitigationEnabled,
    mediaSafeModeEnabled,
    audioDiagnosticModeEnabled,
    mediaCommandLineSwitches: enabledMediaCommandLineSwitches,
    gpuFeatureStatus: app.getGPUFeatureStatus?.() ?? null,
  });

  app.on('child-process-gone', (_event, details) => {
    console.error('Child process gone:', details);
    logProcessEvent({
      kind: 'child-process-gone',
      type: details?.type ?? null,
      reason: details?.reason ?? null,
      exitCode: details?.exitCode ?? null,
      serviceName: details?.serviceName ?? null,
      name: details?.name ?? null,
    });

    if (details?.serviceName === 'audio.mojom.AudioService') {
      logAudioServiceCrashSummary(details);
    }
  });

  app.on('gpu-process-crashed', (_event, killed) => {
    console.error('GPU process crashed:', { killed });
    logProcessEvent({
      kind: 'gpu-process-crashed',
      killed: Boolean(killed),
    });
  });

  app.on('render-process-gone', (_event, webContents, details) => {
    console.error('App render process gone:', details);
    logProcessEvent({
      kind: 'app-render-process-gone',
      reason: details?.reason ?? null,
      exitCode: details?.exitCode ?? null,
      url: webContents?.getURL?.() ?? null,
    });
  });
}

function sanitizeMediaPlaybackDiagnostics(payload = {}) {
  const safeFileName = payload.fileName ? path.basename(String(payload.fileName)) : null;
  const srcScheme = typeof payload.srcScheme === 'string' ? payload.srcScheme.slice(0, 32) : null;
  const eventName = typeof payload.eventName === 'string' ? payload.eventName.slice(0, 48) : null;
  const safeErrorMessage = redactDiagnosticText(payload.errorMessage);

  return {
    kind: 'media-playback-event',
    mediaKind: payload.mediaKind === 'audio' || payload.mediaKind === 'video' ? payload.mediaKind : 'unknown',
    surface: typeof payload.surface === 'string' ? payload.surface.slice(0, 80) : null,
    eventName,
    fileName: safeFileName,
    srcScheme,
    currentTime: Number.isFinite(payload.currentTime) ? payload.currentTime : null,
    readyState: Number.isFinite(payload.readyState) ? payload.readyState : null,
    networkState: Number.isFinite(payload.networkState) ? payload.networkState : null,
    errorCode: Number.isFinite(payload.errorCode) ? payload.errorCode : null,
    errorMessage: safeErrorMessage,
  };
}

function attachWindowProcessDiagnostics(window) {
  const webContents = window?.webContents;
  if (!webContents) {
    return;
  }

  webContents.on('render-process-gone', (_event, details) => {
    console.error('Renderer process gone:', details);
    logProcessEvent({
      kind: 'webcontents-render-process-gone',
      reason: details?.reason ?? null,
      exitCode: details?.exitCode ?? null,
      url: webContents.getURL(),
    });
  });

  webContents.on('unresponsive', () => {
    console.error('Renderer became unresponsive');
    logProcessEvent({
      kind: 'webcontents-unresponsive',
      url: webContents.getURL(),
    });
  });

  webContents.on('responsive', () => {
    logProcessEvent({
      kind: 'webcontents-responsive',
      url: webContents.getURL(),
    });
  });
}
// --- End Settings Management ---

function getMainWindowZoomFactor() {
  const contents = getSafeWebContents();
  if (!contents) {
    return 1;
  }

  const zoomFactor = contents.getZoomFactor();
  return Number.isFinite(zoomFactor) && zoomFactor > 0 ? zoomFactor : 1;
}

function syncComfyUIViewZoomFactor(zoomFactor = getMainWindowZoomFactor()) {
  if (!comfyUIView || comfyUIView.webContents.isDestroyed()) {
    return;
  }

  comfyUIView.webContents.setZoomFactor(zoomFactor);
}

function sanitizeViewBounds(bounds = {}) {
  const zoomFactor = getMainWindowZoomFactor();
  const numberOrZero = (value) => Number.isFinite(value) ? Math.round(value) : 0;
  return {
    x: Math.max(0, numberOrZero(bounds.x * zoomFactor)),
    y: Math.max(0, numberOrZero(bounds.y * zoomFactor)),
    width: Math.max(0, numberOrZero(bounds.width * zoomFactor)),
    height: Math.max(0, numberOrZero(bounds.height * zoomFactor)),
  };
}

function updateComfyUIViewState(patch = {}) {
  const webContents = comfyUIView?.webContents;
  const navigationHistory = webContents?.navigationHistory;
  const navigationState = webContents && !webContents.isDestroyed()
    ? {
        canGoBack: typeof navigationHistory?.canGoBack === 'function'
          ? navigationHistory.canGoBack()
          : false,
        canGoForward: typeof navigationHistory?.canGoForward === 'function'
          ? navigationHistory.canGoForward()
          : false,
      }
    : {};

  comfyUIViewState = {
    ...comfyUIViewState,
    ...patch,
    ...(webContents && !webContents.isDestroyed()
      ? {
          url: webContents.getURL(),
          title: webContents.getTitle(),
          isLoading: webContents.isLoading(),
          ...navigationState,
        }
      : {}),
  };

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('comfy-view-state-changed', comfyUIViewState);
  }

  return comfyUIViewState;
}

function sendComfyUIViewLoadFailed(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('comfy-view-load-failed', payload);
  }
}

function isComfyNavigationAllowed(url) {
  return isComfyUIViewUrlAllowed(url, comfyUIViewConfiguredUrl);
}

async function openExternalIfSafe(url) {
  const parsed = normalizeComfyUIViewUrl(url);
  if (parsed) {
    await shell.openExternal(parsed.toString());
  }
}

function configureComfyUIViewHandlers(view) {
  const contents = view.webContents;

  contents.on('did-finish-load', () => {
    if (!isComfyNavigationAllowed(contents.getURL())) return;
    const origin = new URL(contents.getURL()).origin;
    contents.executeJavaScript(`(${installComfyTextDrop.toString()})(${comfyTextRuntime.toString()}, ${JSON.stringify(origin)})`)
      .catch(error => console.warn('Could not install ComfyUI text drop:', error));
  });

  contents.setWindowOpenHandler(({ url }) => {
    if (isComfyNavigationAllowed(url)) {
      return { action: 'allow' };
    }

    openExternalIfSafe(url).catch((error) => {
      console.warn('Failed to open external ComfyUI URL:', error);
    });
    return { action: 'deny' };
  });

  contents.on('will-navigate', (event, url) => {
    if (isComfyNavigationAllowed(url)) {
      return;
    }

    event.preventDefault();
    openExternalIfSafe(url).catch((error) => {
      console.warn('Failed to open external ComfyUI navigation:', error);
    });
  });

  contents.on('did-start-loading', () => updateComfyUIViewState({ isLoading: true, lastLoadFailed: false }));
  contents.on('did-stop-loading', () => updateComfyUIViewState({ isLoading: false }));
  contents.on('did-navigate', () => updateComfyUIViewState({ lastLoadFailed: false }));
  contents.on('did-navigate-in-page', () => updateComfyUIViewState({ lastLoadFailed: false }));
  contents.on('page-title-updated', () => updateComfyUIViewState());
  contents.on('context-menu', async (_event, params) => {
    const extraItems = [];
    if (params.isEditable && params.selectionText?.trim() && isComfyNavigationAllowed(contents.getURL())) {
      try {
        const origin = new URL(contents.getURL()).origin;
        const selection = await contents.executeJavaScript(`(${comfyTextRuntime.toString()})('selection', ${JSON.stringify({ text: params.selectionText })}, ${JSON.stringify(origin)})`);
        if (selection.success) {
          for (const kind of ['prompt', 'block']) extraItems.push({
            label: `Save selection as ${kind}`,
            click: () => {
              if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('comfy-view-save-selection', { kind, text: selection.text });
            },
          });
          extraItems.push({ type: 'separator' });
        }
      } catch (error) {
        console.warn('Could not read ComfyUI node selection:', error);
      }
    }
    showEditableTextContextMenu(contents, params, extraItems);
  });
  contents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) {
      return;
    }

    sendComfyUIViewLoadFailed({
      errorCode,
      errorDescription,
      url: validatedURL,
    });
    view.setVisible(false);
    updateComfyUIViewState({ isLoading: false, lastLoadFailed: true, visible: false });
  });
}

function showEditableTextContextMenu(contents, params, extraItems = []) {
  if (!params.isEditable || !contents || contents.isDestroyed()) {
    return;
  }

  const menu = Menu.buildFromTemplate([
    ...extraItems,
    { label: 'Undo', enabled: params.editFlags?.canUndo ?? false, click: () => contents.undo() },
    { label: 'Redo', enabled: params.editFlags?.canRedo ?? false, click: () => contents.redo() },
    { type: 'separator' },
    { label: 'Cut', enabled: params.editFlags?.canCut ?? false, click: () => contents.cut() },
    { label: 'Copy', enabled: params.editFlags?.canCopy ?? false, click: () => contents.copy() },
    { label: 'Paste', enabled: params.editFlags?.canPaste ?? false, click: () => contents.paste() },
    { type: 'separator' },
    { label: 'Select All', enabled: params.editFlags?.canSelectAll ?? true, click: () => contents.selectAll() },
  ]);

  menu.popup({ window: mainWindow });
}

function ensureComfyUIView() {
  if (comfyUIView && !comfyUIView.webContents.isDestroyed()) {
    return comfyUIView;
  }

  if (!mainWindow || mainWindow.isDestroyed()) {
    throw new Error('Main window is not available.');
  }

  if (!WebContentsView) {
    throw new Error('Embedded ComfyUI view is not supported by this Electron version.');
  }

  comfyUIView = new WebContentsView({
    webPreferences: {
      nodeIntegration: false,
      // contextIsolation is disabled ONLY for this embedded ComfyUI view so the
      // preload can patch window.WebSocket in the page's main world at document
      // start (before ComfyUI creates its socket) and read progress/preview frames.
      // The preload exposes nothing to the page and only reads socket traffic; the
      // page is the user's own local ComfyUI server. sandbox stays on (no Node).
      contextIsolation: false,
      sandbox: true,
      webSecurity: true,
      partition: 'persist:imagemetahub-comfyui',
      backgroundThrottling: false,
      preload: path.join(__dirname, 'comfyui-view-preload.js'),
    },
  });

  comfyUIView.setVisible(false);
  mainWindow.contentView.addChildView(comfyUIView);
  configureComfyUIViewHandlers(comfyUIView);
  syncComfyUIViewZoomFactor();
  updateComfyUIViewState({ visible: false });
  return comfyUIView;
}

async function openComfyUIView({ url, bounds } = {}) {
  const parsed = normalizeComfyUIViewUrl(url);
  if (!parsed) {
    return { success: false, error: 'Invalid ComfyUI URL.' };
  }

  comfyUIViewConfiguredUrl = parsed.toString();
  const view = ensureComfyUIView();

  if (bounds) {
    view.setBounds(sanitizeViewBounds(bounds));
  }

  view.setVisible(true);
  updateComfyUIViewState({ visible: true });

  const currentUrl = view.webContents.getURL();
  if (!currentUrl || comfyUIViewState.lastLoadFailed || !isComfyNavigationAllowed(currentUrl)) {
    try {
      await view.webContents.loadURL(parsed.toString());
    } catch (error) {
      const message = error?.message || '';
      if (!message.includes('ERR_ABORTED') && error?.code !== 'ERR_ABORTED') {
        throw error;
      }
    }
  }

  return { success: true, state: updateComfyUIViewState({ visible: true }) };
}

function waitForComfyUIViewLoad(contents, timeoutMs = 20000) {
  if (!contents || contents.isDestroyed()) {
    return Promise.reject(new Error('ComfyUI view is not open.'));
  }

  if (!contents.isLoading()) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out waiting for ComfyUI to load.'));
    }, timeoutMs);

    const cleanup = () => {
      clearTimeout(timeout);
      contents.removeListener('did-stop-loading', handleLoaded);
      contents.removeListener('did-fail-load', handleFailed);
    };

    const handleLoaded = () => {
      cleanup();
      resolve();
    };

    const handleFailed = (_event, errorCode, errorDescription, _validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) {
        return;
      }
      cleanup();
      reject(new Error(errorDescription || 'Failed to load ComfyUI.'));
    };

    contents.once('did-stop-loading', handleLoaded);
    contents.once('did-fail-load', handleFailed);
  });
}

async function waitForComfyUIRuntime(contents, timeoutMs = 15000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (!contents || contents.isDestroyed()) {
      throw new Error('ComfyUI view is not open.');
    }

    const isReady = await contents.executeJavaScript(`
      Boolean(
        document.readyState !== 'loading' &&
        (
          window.app ||
          window.comfyAPI ||
          document.querySelector('canvas')
        )
      )
    `, true).catch(() => false);

    if (isReady) {
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  throw new Error('ComfyUI did not become ready in time.');
}

async function loadWorkflowIntoComfyUIView({ url, bounds, workflow, title, preferNewTab = true } = {}) {
  if (!workflow || typeof workflow !== 'string') {
    return { success: false, error: 'Workflow JSON is required.' };
  }

  const openResult = await openComfyUIView({ url, bounds });
  if (!openResult.success) {
    return openResult;
  }

  const contents = comfyUIView?.webContents;
  if (!contents || contents.isDestroyed()) {
    return { success: false, error: 'ComfyUI view is not open.' };
  }

  const currentUrl = contents.getURL();
  if (!currentUrl || !isComfyNavigationAllowed(currentUrl)) {
    return { success: false, error: 'ComfyUI view is not on the configured server.' };
  }

  await waitForComfyUIViewLoad(contents);
  await waitForComfyUIRuntime(contents);

  const result = await contents.executeJavaScript(`
    (async () => {
      const workflowText = ${JSON.stringify(workflow)};
      const workflowTitle = ${JSON.stringify(title || 'Image MetaHub workflow')};
      const preferNewTab = ${preferNewTab ? 'true' : 'false'};

      const parseWorkflow = () => {
        const parsed = JSON.parse(workflowText);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Workflow JSON did not contain an object.');
        }

        const isRecord = (value) => value && typeof value === 'object' && !Array.isArray(value);
        const isUiWorkflow = (value) => isRecord(value) && Array.isArray(value.nodes);
        const isPromptGraph = (value) => {
          if (!isRecord(value) || Array.isArray(value.nodes)) {
            return false;
          }
          return Object.values(value).some((node) => isRecord(node) && typeof node.class_type === 'string');
        };

        const promptGraphToWorkflow = (promptGraph) => {
          const entries = Object.entries(promptGraph).filter(([, node]) => isRecord(node) && typeof node.class_type === 'string');
          const idMap = new Map();
          entries.forEach(([nodeId], index) => {
            const numericId = Number(nodeId);
            idMap.set(nodeId, Number.isFinite(numericId) && numericId > 0 ? numericId : index + 1);
          });

          let nextLinkId = 1;
          const links = [];
          const outputSlotsByNode = new Map();

          const ensureOutputSlot = (sourceNodeId, sourceSlot) => {
            const numericSourceId = idMap.get(String(sourceNodeId));
            if (!numericSourceId) {
              return null;
            }

            const outputs = outputSlotsByNode.get(numericSourceId) || [];
            while (outputs.length <= sourceSlot) {
              outputs.push({
                name: outputs.length === 0 ? 'output' : \`output_\${outputs.length}\`,
                type: '*',
                links: [],
                slot_index: outputs.length,
              });
            }
            outputSlotsByNode.set(numericSourceId, outputs);
            return outputs[sourceSlot];
          };

          const nodes = entries.map(([nodeId, node], index) => {
            const inputs = [];
            const widgetsValues = [];
            const nodeInputs = isRecord(node.inputs) ? node.inputs : {};
            const column = index % 4;
            const row = Math.floor(index / 4);

            Object.entries(nodeInputs).forEach(([inputName, inputValue]) => {
              if (Array.isArray(inputValue) && inputValue.length >= 2) {
                const sourceNodeId = String(inputValue[0]);
                const sourceSlot = Number(inputValue[1]) || 0;
                const sourceOutput = ensureOutputSlot(sourceNodeId, sourceSlot);
                const sourceNumericId = idMap.get(sourceNodeId);
                const targetNumericId = idMap.get(nodeId);

                if (sourceOutput && sourceNumericId && targetNumericId) {
                  const linkId = nextLinkId++;
                  sourceOutput.links.push(linkId);
                  inputs.push({
                    name: inputName,
                    type: '*',
                    link: linkId,
                  });
                  links.push([linkId, sourceNumericId, sourceSlot, targetNumericId, inputs.length - 1, '*']);
                }
              } else {
                widgetsValues.push(inputValue);
              }
            });

            return {
              id: idMap.get(nodeId),
              type: node.class_type,
              pos: [80 + column * 320, 80 + row * 210],
              size: [260, Math.max(90, 64 + inputs.length * 24 + widgetsValues.length * 24)],
              flags: {},
              order: index,
              mode: 0,
              inputs,
              outputs: outputSlotsByNode.get(idMap.get(nodeId)) || [],
              properties: {
                'Node name for S&R': node.class_type,
              },
              widgets_values: widgetsValues,
            };
          });

          return {
            last_node_id: Math.max(0, ...Array.from(idMap.values())),
            last_link_id: Math.max(0, nextLinkId - 1),
            nodes,
            links,
            groups: [],
            config: {},
            extra: {},
            version: 0.4,
          };
        };

        const candidates = [
          parsed,
          parsed.workflow,
          parsed.extra_pnginfo?.workflow,
          parsed.extra_data?.extra_pnginfo?.workflow,
        ];

        const uiWorkflow = candidates.find(isUiWorkflow);
        if (uiWorkflow) {
          return uiWorkflow;
        }

        const promptCandidates = [
          parsed.prompt,
          parsed.extra_pnginfo?.prompt,
          parsed.extra_data?.extra_pnginfo?.prompt,
        ];
        const promptGraph = promptCandidates.find(isPromptGraph);
        if (promptGraph) {
          return promptGraphToWorkflow(promptGraph);
        }

        throw new Error('Workflow JSON did not contain a loadable ComfyUI workflow or prompt graph.');
      };

      const app = window.app || window.comfyApp || window.ComfyApp?.instance || null;
      const workflow = parseWorkflow();
      let loadedInNewTab = false;

      const runMaybeAsync = async (candidate) => {
        if (typeof candidate !== 'function') {
          return false;
        }
        const output = candidate();
        if (output && typeof output.then === 'function') {
          await output;
        }
        return true;
      };

      if (preferNewTab) {
        const newTabCandidates = [
          () => app?.workflowManager?.newWorkflow?.(workflowTitle),
          () => app?.workflowManager?.createNewWorkflow?.(workflowTitle),
          () => app?.workflowManager?.openNewWorkflow?.(workflowTitle),
          () => app?.extensionManager?.command?.execute?.('Comfy.NewWorkflow'),
          () => app?.extensionManager?.command?.execute?.('Comfy.NewBlankWorkflow'),
          () => app?.extensionManager?.command?.execute?.('Workspace.NewWorkflow'),
        ];

        for (const candidate of newTabCandidates) {
          try {
            if (await runMaybeAsync(candidate)) {
              loadedInNewTab = true;
              break;
            }
          } catch {
            loadedInNewTab = false;
          }
        }
      }

      if (app?.loadGraphData && typeof app.loadGraphData === 'function') {
        await app.loadGraphData(workflow, true, true);
      } else if (app?.graph?.configure && typeof app.graph.configure === 'function') {
        app.graph.configure(workflow);
        app.graph.change?.();
        app.canvas?.setDirty?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
      } else if (window.graph?.configure && typeof window.graph.configure === 'function') {
        window.graph.configure(workflow);
      } else {
        throw new Error('The ComfyUI frontend did not expose a supported workflow loader.');
      }

      if (workflowTitle && !loadedInNewTab) {
        document.title = workflowTitle;
      }

      return {
        success: true,
        loadedInNewTab,
        fallbackUsed: preferNewTab && !loadedInNewTab,
        message: loadedInNewTab
          ? 'Workflow opened in a new ComfyUI tab.'
          : 'Workflow loaded into the current ComfyUI canvas.',
      };
    })()
  `, true);

  return {
    ...result,
    state: updateComfyUIViewState({ visible: true }),
  };
}

function showComfyUIView(bounds) {
  const view = ensureComfyUIView();
  if (bounds) {
    view.setBounds(sanitizeViewBounds(bounds));
  }
  view.setVisible(true);
  return { success: true, state: updateComfyUIViewState({ visible: true }) };
}

function hideComfyUIView() {
  if (comfyUIView && !comfyUIView.webContents.isDestroyed()) {
    comfyUIView.setVisible(false);
  }
  return { success: true, state: updateComfyUIViewState({ visible: false }) };
}

function disposeComfyUIView(reason = 'disposed') {
  if (!comfyUIView) {
    return { success: true, state: updateComfyUIViewState({ visible: false, isLoading: false }) };
  }

  const view = comfyUIView;
  const contents = view.webContents;
  let lastUrl = comfyUIViewState.url;
  let lastTitle = comfyUIViewState.title;

  try {
    if (contents && !contents.isDestroyed()) {
      lastUrl = contents.getURL() || lastUrl;
      lastTitle = contents.getTitle() || lastTitle;
    }
  } catch {
    // Best effort during native teardown.
  }

  try {
    view.setVisible(false);
  } catch {
    // Ignore native view teardown errors.
  }

  try {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.contentView.removeChildView(view);
    }
  } catch (error) {
    console.warn('Failed to detach ComfyUI embedded view:', error);
  }

  comfyUIView = null;

  try {
    if (contents && !contents.isDestroyed()) {
      contents.close({ waitForBeforeUnload: false });
    }
  } catch (error) {
    console.warn('Failed to close ComfyUI embedded webContents:', error);
  }

  logProcessEvent({
    kind: 'comfy-view-disposed',
    reason,
    url: lastUrl || null,
  });

  return {
    success: true,
    state: updateComfyUIViewState({
      url: lastUrl,
      title: lastTitle,
      visible: false,
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
    }),
  };
}

function suspendComfyUIView() {
  return disposeComfyUIView('suspended');
}

function setComfyUIViewBounds(bounds) {
  if (!comfyUIView || comfyUIView.webContents.isDestroyed()) {
    return { success: false, error: 'ComfyUI view is not open.' };
  }
  comfyUIView.setBounds(sanitizeViewBounds(bounds));
  return { success: true, state: updateComfyUIViewState() };
}

const launcherScriptsPath = path.join(app.getPath('userData'), 'launchers');
async function writeLauncherScript(command) {
  const normalizedCommand = normalizeLauncherCommand(command);
  if (!normalizedCommand) {
    throw new Error('No launch command configured. Add one in Settings > Integrations.');
  }

  await fs.mkdir(launcherScriptsPath, { recursive: true });
  const extension = process.platform === 'win32' ? '.cmd' : '.sh';
  const scriptPath = path.join(launcherScriptsPath, `generator-launcher${extension}`);
  const scriptContent = buildLauncherScriptContent(normalizedCommand, process.platform);

  await fs.writeFile(scriptPath, scriptContent, 'utf8');

  if (process.platform !== 'win32') {
    await fs.chmod(scriptPath, 0o755);
  }

  return scriptPath;
}

async function resolveExistingLauncherWorkingDirectory(command, workingDirectory) {
  const resolvedWorkingDirectory = resolveLauncherWorkingDirectory({
    command,
    workingDirectory,
    platform: process.platform,
  });

  if (!resolvedWorkingDirectory) {
    return '';
  }

  const directoryStats = await fs.stat(resolvedWorkingDirectory).catch(() => null);
  if (!directoryStats?.isDirectory()) {
    throw new Error(`Launcher working directory was not found: ${resolvedWorkingDirectory}`);
  }

  return resolvedWorkingDirectory;
}

async function launchGeneratorCommand({ command, workingDirectory }) {
  const scriptPath = await writeLauncherScript(command);
  const launchWorkingDirectory = await resolveExistingLauncherWorkingDirectory(command, workingDirectory);
  const spawnCwd = launchWorkingDirectory || path.dirname(scriptPath);

  if (process.platform === 'win32') {
    const child = spawn('cmd.exe', ['/d', '/s', '/c', 'start', '""', 'cmd.exe', '/k', scriptPath], {
      cwd: spawnCwd,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    child.unref();
    return { scriptPath };
  }

  const child = spawn(scriptPath, {
    cwd: spawnCwd,
    detached: true,
    stdio: 'ignore',
  });
  child.unref();

  return { scriptPath };
}

// --- Application Menu ---
let appLanguage = 'en';

function applyAppLanguage(settings) {
  const language = normalizeLanguage(settings.language);
  if (language === appLanguage) return;
  appLanguage = language;
  createApplicationMenu();
}

function createApplicationMenu() {
  const t = (key, values) => formatMessage(appLanguage, key, values);
  const updateMenuItem = desktopRuntime.isPortable
    ? {
        label: t("settings.native.downloadLatestRelease"),
        click: async () => {
          await shell.openExternal(LATEST_RELEASE_URL);
        },
      }
    : {
        label: t("settings.native.checkForUpdates"),
        click: async () => {
          if (autoUpdater) {
            try {
              console.log('Manually checking for updates...');
              isManualUpdateCheck = true;
              await autoUpdater.checkForUpdates();
            } catch (error) {
              isManualUpdateCheck = false;
              console.error('Error checking for updates:', error);
              if (mainWindow) {
                dialog.showMessageBox(mainWindow, {
                  type: 'info',
                  title: t("settings.native.updateCheck"),
                  message: t("settings.native.failedToCheckForUpdates"),
                  detail: error.message || t("settings.native.pleaseTryAgainLater"),
                  buttons: ['OK']
                });
              }
            }
          } else if (mainWindow) {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: t("settings.native.updateCheck"),
              message: t("settings.native.autoUpdaterIsNotAvailableInDevelopment"),
              buttons: ['OK']
            });
          }
        },
      };

  const template = [
    {
      label: t("settings.native.file"),
      submenu: [
        {
          label: t("settings.native.addFolder"),
          accelerator: 'CmdOrCtrl+O',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.send('menu-add-folder');
            }
          }
        },
        { type: 'separator' },
        {
          label: t("settings.native.settings"),
          accelerator: 'CmdOrCtrl+,',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.send('menu-open-settings');
            }
          }
        },
        { type: 'separator' },
        {
          label: t("settings.native.exit"),
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Alt+F4',
          click: () => {
            app.quit();
          }
        }
      ]
    },
    {
      label: t("settings.native.edit"),
      submenu: [
        { role: 'undo', ...(appLanguage === 'en' ? {} : { label: t("settings.native.undo") }) },
        { role: 'redo', ...(appLanguage === 'en' ? {} : { label: t("settings.native.redo") }) },
        { type: 'separator' },
        { role: 'cut', ...(appLanguage === 'en' ? {} : { label: t("settings.native.cut") }) },
        { role: 'copy', ...(appLanguage === 'en' ? {} : { label: t("settings.native.copy") }) },
        { role: 'paste', ...(appLanguage === 'en' ? {} : { label: t("settings.native.paste") }) },
        { role: 'selectAll', ...(appLanguage === 'en' ? {} : { label: t("settings.native.selectAll") }) }
      ]
    },
    {
      label: t("settings.native.view"),
      submenu: [
        {
          label: t("settings.native.toggleGridListView"),
          accelerator: 'CmdOrCtrl+L',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.send('menu-toggle-view');
            }
          }
        },
        { type: 'separator' },
        { role: 'reload', ...(appLanguage === 'en' ? {} : { label: t("settings.native.reload") }) },
        { role: 'forceReload', ...(appLanguage === 'en' ? {} : { label: t("settings.native.forceReload") }) },
        { role: 'toggleDevTools', ...(appLanguage === 'en' ? {} : { label: t("settings.native.toggleDeveloperTools") }) },
        { type: 'separator' },
        ...zoomMenuItems(t),
        { type: 'separator' },
        { role: 'togglefullscreen', ...(appLanguage === 'en' ? {} : { label: t("settings.native.toggleFullScreen") }) }
      ]
    },
    {
      label: t("settings.native.window"),
      submenu: [
        { role: 'minimize', ...(appLanguage === 'en' ? {} : { label: t("settings.native.minimize") }) },
        { type: 'separator' },
        ...zoomMenuItems(t),
        ...(process.platform === 'darwin' ? [
          { type: 'separator' },
          { role: 'front', ...(appLanguage === 'en' ? {} : { label: t("settings.native.bringAllToFront") }) },
          { type: 'separator' },
          { role: 'window', ...(appLanguage === 'en' ? {} : { label: t("settings.native.window") }) }
        ] : [
          { role: 'close', ...(appLanguage === 'en' ? {} : { label: t("settings.native.close") }) }
        ])
      ]
    },
    {
      label: t("settings.native.help"),
      submenu: [
        {
          label: t("settings.native.whatsNew", { version: app.getVersion() }),
          accelerator: 'F1',
          click: () => {
            if (mainWindow) {
              mainWindow.webContents.send('menu-show-changelog');
            }
          }
        },
        { type: 'separator' },
        updateMenuItem,
        { type: 'separator' },
        {
          label: t("settings.native.documentation"),
          click: async () => {
            await shell.openExternal('https://github.com/LuqP2/Image-MetaHub#readme');
          }
        },
        {
          label: t("settings.native.reportBug"),
          click: async () => {
            await shell.openExternal('https://github.com/LuqP2/Image-MetaHub/issues/new');
          }
        },
        {
          label: t("settings.native.viewOnGithub"),
          click: async () => {
            await shell.openExternal('https://github.com/LuqP2/Image-MetaHub');
          }
        },
        { type: 'separator' },
        {
          label: t("settings.native.aboutImageMetahub"),
          click: () => {
            if (mainWindow) {
              dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: t("settings.native.aboutImageMetahub"),
                message: `Image MetaHub v${app.getVersion()}`,
                detail: t('settings.native.aboutDetail'),
                buttons: ['OK']
              });
            }
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}
// --- End Application Menu ---

// Configure auto-updater
if (autoUpdater && desktopRuntime.autoUpdateSupported) {
  autoUpdater.autoDownload = false; // CRITICAL: Disable automatic downloads

  // Configure for macOS specifically
  if (process.platform === 'darwin') {
    autoUpdater.forceDevUpdateConfig = true; // Allow updates in development
  }

  // Remove checkForUpdatesAndNotify to avoid duplicate dialogs
  // autoUpdater.checkForUpdatesAndNotify();

  // Check for updates manually, respecting user settings
  setTimeout(async () => {
    if (isDev || process.env.IMH_PACKAGED_METADATA_MIGRATION_SMOKE_ROOT) return;

    const settings = await readSettings();
    // Default to true if the setting is not present
    const shouldCheckForUpdates = settings.autoUpdate !== false;

    if (shouldCheckForUpdates) {
      console.log('Checking for updates...');
      autoUpdater.checkForUpdates();
    } else {
      console.log('Auto-update is disabled by user settings.');
    }
  }, 3000); // Wait 3 seconds after app start
} else if (desktopRuntime.isPortable) {
  console.log('Portable mode: automatic updates are disabled.');
} else {
  console.log('⚠️ Auto-updater not available, skipping update configuration');
}

// Auto-updater events
if (autoUpdater && desktopRuntime.autoUpdateSupported) {
  autoUpdater.on('checking-for-update', () => {
    // console.log('Checking for update...');
  });

  autoUpdater.on('update-available', async (info) => {
    console.log('Update available:', info.version);
    const wasManual = isManualUpdateCheck;
    isManualUpdateCheck = false;

    if (!wasManual) {
      const settings = await readSettings();
      if (settings.autoUpdate === false) {
        console.log('Auto-update is disabled, silently ignoring cached update-available event.');
        return;
      }
    }

    // Check if user previously skipped this version
    if (skippedVersions.has(info.version)) {
      console.log('User previously skipped version', info.version, '- not showing dialog');
      return;
    }

    if (mainWindow) {
      mainWindow.webContents.send('update-available-notification', buildUpdateNotificationPayload(info));
    } else {
      console.log('Main window not available - not downloading update');
      // Don't download if we can't ask for permission
    }
  });

  autoUpdater.on('update-not-available', () => {
    // console.log('Update not available');
    isManualUpdateCheck = false;
  });

  autoUpdater.on('error', (err) => {
    console.log('Error in auto-updater:', err);
    
    // Special handling for macOS
    if (process.platform === 'darwin') {
      console.log('macOS auto-updater error - this may be due to code signing requirements');
    }
    
    if (mainWindow) {
      mainWindow.webContents.send('update-error-notification', {
        message: err.message || 'Failed to check for updates. Please try again later.',
      });
    }

    isManualUpdateCheck = false;
  });

  autoUpdater.on('download-progress', (progressObj) => {
    let log_message = `Download speed: ${progressObj.bytesPerSecond}`;
    log_message = log_message + ` - Downloaded ${progressObj.percent}%`;
    log_message = log_message + ` (${progressObj.transferred}/${progressObj.total})`;
    console.log(log_message);

    // Optional: Send progress to renderer process for UI feedback
    if (mainWindow && mainWindow.webContents) {
      mainWindow.webContents.send('update-progress', progressObj);
    }
  });

  autoUpdater.on('update-downloaded', async (info) => {
    console.log('Update downloaded:', info.version);
    
    // Safety check just in case
    const wasManual = isManualUpdateCheck;
    if (!wasManual) {
      const settings = await readSettings();
      if (settings.autoUpdate === false) {
        console.log('Auto-update is disabled, silently ignoring cached update-downloaded event. Will install on next start.');
        return;
      }
    }

    if (mainWindow) {
      mainWindow.webContents.send('update-downloaded-notification', buildUpdateNotificationPayload(info));
      isManualUpdateCheck = false;
    } else {
      console.log('Main window not available - update will install on next start');
      // Don't force restart if window is not available
    }
  });
} else {
  console.log('⚠️ Auto-updater not available, skipping event handlers');
}

function clampWindowBoundsToDisplay(bounds, display) {
  const workArea = display?.workArea ?? screen.getPrimaryDisplay().workArea;
  const width = Math.max(MIN_WINDOW_WIDTH, Math.min(bounds?.width ?? DEFAULT_WINDOW_WIDTH, workArea.width));
  const height = Math.max(MIN_WINDOW_HEIGHT, Math.min(bounds?.height ?? DEFAULT_WINDOW_HEIGHT, workArea.height));

  let x = typeof bounds?.x === 'number'
    ? bounds.x
    : workArea.x + Math.round((workArea.width - width) / 2);
  let y = typeof bounds?.y === 'number'
    ? bounds.y
    : workArea.y + Math.round((workArea.height - height) / 2);

  x = Math.min(Math.max(x, workArea.x), workArea.x + workArea.width - width);
  y = Math.min(Math.max(y, workArea.y), workArea.y + workArea.height - height);

  return { x, y, width, height };
}

function resolveInitialWindowState(settings) {
  const savedWindowState = settings?.windowState;
  const savedBounds = savedWindowState?.bounds;
  const displays = screen.getAllDisplays();

  const preferredDisplay = typeof savedWindowState?.displayId === 'number'
    ? displays.find((display) => display.id === savedWindowState.displayId)
    : null;

  const matchedDisplay = savedBounds
    ? screen.getDisplayMatching({
        x: savedBounds.x ?? 0,
        y: savedBounds.y ?? 0,
        width: savedBounds.width ?? DEFAULT_WINDOW_WIDTH,
        height: savedBounds.height ?? DEFAULT_WINDOW_HEIGHT,
      })
    : null;

  const targetDisplay = preferredDisplay ?? matchedDisplay ?? screen.getPrimaryDisplay();

  return {
    bounds: clampWindowBoundsToDisplay(savedBounds, targetDisplay),
    isMaximized: Boolean(savedWindowState?.isMaximized),
    isFullScreen: Boolean(savedWindowState?.isFullScreen),
  };
}

const detachedViewerPlacement = createViewerPlacementPersistence({
  write: placement => queueSettingsUpdate(current => ({ ...current, detachedImageViewerWindowState: placement })),
  onError: error => console.error('Failed to save detached viewer placement:', error),
});

function resolveDetachedImageViewerState(settings, slot) {
  return resolveViewerPlacement({
    screen,
    saved: detachedViewerPlacement.latest ?? settings?.detachedImageViewerWindowState,
    mainBounds: mainWindow && !mainWindow.isDestroyed() ? mainWindow.getBounds() : screen.getPrimaryDisplay().bounds,
    slot,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
  });
}

function queueDetachedViewerStatePersist(viewerWindow) {
  if (appIsQuitting || !viewerWindow.__imageViewerPlacement || !viewerWindow.__imageViewerSessionId) return;
  const placement = readViewerPlacement(viewerWindow, screen);
  if (!placement || sameViewerPlacement(viewerWindow.__imageViewerPlacement, placement)) return;
  viewerWindow.__imageViewerPlacement = placement;
  detachedViewerPlacement.capture(placement);
}

function presentDetachedViewer(viewerWindow, sessionId, initialState) {
  presentViewerWindow(viewerWindow, { activate: viewerFocusTracker.shouldActivate(sessionId), maximized: initialState.isMaximized });
  if (!viewerWindow.isDestroyed()) viewerWindow.__imageViewerPlacement = readViewerPlacement(viewerWindow, screen);
}

/**
 * Pick the lowest cascade slot no open viewer is using.
 *
 * The offset is clamped to the work area, so slots must be reused as viewers
 * close: deriving it from a counter (or from how many viewers are open) makes a
 * new viewer land exactly on top of an existing one once any earlier viewer in
 * the cascade has been closed.
 */
function pickDetachedViewerCascadeSlot() {
  const usedSlots = new Set();
  for (const openWindow of detachedImageViewerWindows.values()) {
    if (openWindow.isDestroyed()) continue;
    if (typeof openWindow.__imageViewerCascadeSlot === 'number') {
      usedSlots.add(openWindow.__imageViewerCascadeSlot);
    }
  }

  let slot = 0;
  while (usedSlots.has(slot)) slot += 1;
  return slot;
}

/** Notify every renderer except the one that just wrote settings. */
function broadcastSettingsUpdated(senderWebContents) {
  broadcastSettingsToWindows([mainWindow, modelInspectorWindow, ...detachedImageViewerWindows.values(), ...idleMacImageViewerWindows, ...comparisonSettingsWindows], senderWebContents);
}

function sendDetachedViewerEvent(sessionId, type, details = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send('image-viewer-event', { sessionId, type, ...details });
}

function openDetachedViewerUrlExternally(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return;
  }
  // Only hand http(s) to the OS handler: file:/javascript:/custom schemes must
  // never be forwarded to the shell from renderer-controlled input.
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
  shell.openExternal(parsed.toString()).catch((error) => {
    console.warn('Failed to open external viewer URL:', error);
  });
}

// The detached viewer runs the same preload as the main window, so a popup or a
// navigation away from the viewer document would hand `window.electronAPI` to an
// arbitrary origin. Mirror (and tighten) the main window's hardening.
function configureDetachedViewerNavigationHandlers(viewerWindow, baseUrl) {
  const isSameDocument = (url) => {
    try {
      const parsed = new URL(url);
      return parsed.protocol === baseUrl.protocol
        && parsed.host === baseUrl.host
        && parsed.pathname === baseUrl.pathname;
    } catch {
      return false;
    }
  };

  viewerWindow.webContents.setWindowOpenHandler(({ url }) => {
    openDetachedViewerUrlExternally(url);
    return { action: 'deny' };
  });

  viewerWindow.webContents.on('will-navigate', (event, url) => {
    if (isSameDocument(url)) return;
    event.preventDefault();
    openDetachedViewerUrlExternally(url);
  });
}

function createDetachedImageViewer(sessionId, snapshot) {
  viewerFocusTracker.request(sessionId);
  return coordinateViewerOpen(sessionId, async (isCancelled) => {
    const result = await openViewerWithRecovery(
      (allowReuse) => openDetachedImageViewer(sessionId, snapshot, isCancelled, allowReuse),
      {
        isCancelled,
        onRetry: () => logProcessEvent({ kind: 'image-viewer-open-retry', attempt: 2 }),
      },
    );
    // Report failure only after recovery is exhausted. Reporting it from the
    // first window would make App switch inline while the retry is opening.
    if (!result.success && !result.cancelled) sendDetachedViewerEvent(sessionId, 'load-failed', { reason: result.error });
    return result;
  });
}

async function openDetachedImageViewer(sessionId, snapshot, isCancelled, allowReuse = true) {
  if (isCancelled()) return { success: false, cancelled: true };
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { success: false, error: 'Main window is not available.' };
  }
  const existing = detachedImageViewerWindows.get(sessionId);
  if (existing && !existing.isDestroyed()) {
    if (existing.isMinimized()) existing.restore();
    existing.show();
    existing.focus();
    return { success: true, existing: true };
  }

  const settings = detachedViewerPlacement.latest ? null : await readSettings();
  if (isCancelled() || !mainWindow || mainWindow.isDestroyed()) return { success: false, cancelled: true };
  const cascadeSlot = pickDetachedViewerCascadeSlot();
  const initialState = resolveDetachedImageViewerState(settings, cascadeSlot);

  if (process.platform === 'darwin' && allowReuse) {
    const reusable = Array.from(idleMacImageViewerWindows).find(window => !window.isDestroyed() && !window.isFullScreen());
    if (reusable) {
      idleMacImageViewerWindows.delete(reusable);
      reusable.__imageViewerCascadeSlot = cascadeSlot;
      reusable.__imageViewerPlacement = null;
      applyViewerPlacement(reusable, initialState);
      reusable.__imageViewerSessionId = sessionId;
      reusable.__imageViewerRebinding = true;
      reusable.webContents.setAudioMuted(true);
      detachedImageViewerWindows.set(sessionId, reusable);
      detachedImageViewerSnapshots.set(sessionId, snapshot);
      traceViewerLifecycle(reusable, 'reuse');
      reusable.__viewerReadiness = createViewerReadiness({
        onRequestSnapshot: () => {
          const current = detachedImageViewerSnapshots.get(sessionId);
          if (current && !reusable.isDestroyed()) reusable.webContents.send('image-viewer-snapshot', current);
        },
        onReady: () => {
          reusable.__imageViewerRebinding = false;
          reusable.webContents.setAudioMuted(false);
          presentDetachedViewer(reusable, sessionId, initialState);
        },
        onFailure: (result) => {
          if (result.cancelled) return;
          traceViewerLifecycle(reusable, 'rebind-failed', result.error);
          reusable.__suppressImageViewerClosedEvent = true;
          reusable.destroy();
        },
      });
      reusable.__viewerReadiness.markNativeReady();
      // The renderer acknowledges the new snapshot through image-viewer-ready.
      // Keep the hidden window hidden until it has bound the new session.
      reusable.__viewerReadiness.markDocumentLoaded();
      return { ...await reusable.__viewerReadiness.promise, reused: true };
    }
  }

  const viewerWindow = new BrowserWindow({
    ...initialState.bounds,
    minWidth: initialState.minimumSize.width,
    minHeight: initialState.minimumSize.height,
    modal: false,
    alwaysOnTop: false,
    skipTaskbar: false,
    show: false,
    title: 'Image MetaHub',
    icon: getIconPath(),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: true,
      backgroundThrottling: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  viewerWindow.setMenu(null);
  viewerWindow.__imageViewerCascadeSlot = cascadeSlot;
  viewerWindow.__imageViewerSessionId = sessionId;
  traceViewerLifecycle(viewerWindow, 'create');
  if (sessionId === PACKAGED_DETACHED_VIEWER_SMOKE_SESSION_ID) {
    viewerWindow.once('show', () => {
      packagedDetachedViewerSmokeReadyResolver?.();
      packagedDetachedViewerSmokeReadyResolver = null;
    });
  }

  const viewerIndexPath = path.join(__dirname, 'dist', 'index.html');
  const viewerUrl = buildDetachedViewerUrl(
    viewerIndexPath,
    sessionId,
    isDev,
  );
  const viewerLoadTarget = buildDetachedViewerLoadTarget(viewerIndexPath, sessionId, isDev);
  configureDetachedViewerNavigationHandlers(viewerWindow, viewerUrl);

  detachedImageViewerWindows.set(sessionId, viewerWindow);
  detachedImageViewerSnapshots.set(sessionId, snapshot);
  viewerWindow.__viewerReadiness = createViewerReadiness({
    onRequestSnapshot: () => {
      const current = detachedImageViewerSnapshots.get(sessionId);
      if (current && !viewerWindow.isDestroyed()) viewerWindow.webContents.send('image-viewer-snapshot', current);
    },
    onNeedsNativeShow: () => {
      if (viewerWindow.isDestroyed()) return;
      traceViewerLifecycle(viewerWindow, 'native-show-recovery');
      viewerWindow.showInactive();
    },
    onReady: () => {
      presentDetachedViewer(viewerWindow, sessionId, initialState);
    },
    onFailure: (result) => {
      if (result.cancelled || viewerWindow.isDestroyed()) return;
      traceViewerLifecycle(viewerWindow, 'load-failed', result.error);
      viewerWindow.__suppressImageViewerClosedEvent = true;
      viewerWindow.destroy();
    },
  });
  viewerWindow.once('ready-to-show', () => {
    traceViewerLifecycle(viewerWindow, 'native-ready');
    viewerWindow.__viewerReadiness.markNativeReady();
  });
  viewerWindow.once('show', () => {
    viewerWindow.__viewerReadiness.markNativeReady();
  });
  viewerWindow.webContents.on('did-finish-load', () => {
    traceViewerLifecycle(viewerWindow, 'loaded');
    viewerWindow.__viewerReadiness.markDocumentLoaded();
  });
  viewerWindow.__markImageViewerRendererReady = () => {
    viewerWindow.__viewerReadiness.markRendererReady();
  };
  viewerWindow.webContents.on('did-fail-provisional-load', (_event, errorCode, _description, _validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    // Include aborted provisional loads in diagnostics without changing their
    // lifecycle handling. Their URL may contain a private path in sessionId.
    traceViewerLifecycle(viewerWindow, 'provisional-load-failed', errorCode);
  });
  viewerWindow.webContents.on('did-fail-load', (_event, errorCode, description, _validatedURL, isMainFrame) => {
    // Sub-frame failures and aborted loads (ERR_ABORTED, fired whenever a load is
    // superseded — e.g. a dev-server reload) must not tear the whole window down.
    if (!isMainFrame || errorCode === -3) return;
    if (viewerWindow.__viewerReadiness.ready || viewerWindow.isDestroyed()) return;
    traceViewerLifecycle(viewerWindow, 'did-fail-load', errorCode);
    viewerWindow.__viewerReadiness.fail('Viewer failed to load.');
  });

  viewerFocusTracker.trackWindow(viewerWindow, (focusedSessionId) => {
    traceViewerLifecycle(viewerWindow, 'focus');
    sendDetachedViewerEvent(focusedSessionId, 'focus');
  });
  viewerWindow.on('minimize', () => sendDetachedViewerEvent(viewerWindow.__imageViewerSessionId, 'minimize'));
  viewerWindow.on('restore', () => sendDetachedViewerEvent(viewerWindow.__imageViewerSessionId, 'restore'));
  viewerWindow.on('maximize', () => {
    queueDetachedViewerStatePersist(viewerWindow);
    sendDetachedViewerEvent(viewerWindow.__imageViewerSessionId, 'maximize');
  });
  viewerWindow.on('unmaximize', () => {
    queueDetachedViewerStatePersist(viewerWindow);
    sendDetachedViewerEvent(viewerWindow.__imageViewerSessionId, 'unmaximize');
  });
  viewerWindow.on('enter-full-screen', () => {
    if (!viewerWindow.isDestroyed()) viewerWindow.webContents.send('fullscreen-changed', { isFullscreen: true });
  });
  viewerWindow.on('leave-full-screen', () => {
    if (!viewerWindow.isDestroyed()) viewerWindow.webContents.send('fullscreen-changed', { isFullscreen: false });
  });
  viewerWindow.on('move', () => queueDetachedViewerStatePersist(viewerWindow));
  viewerWindow.on('resize', () => queueDetachedViewerStatePersist(viewerWindow));
  viewerWindow.webContents.on('render-process-gone', (_event, details) => {
    viewerWindow.__suppressImageViewerClosedEvent = true;
    const activeSessionId = viewerWindow.__imageViewerSessionId;
    idleMacImageViewerWindows.delete(viewerWindow);
    if (viewerWindow.__viewerReadiness.ready) {
      if (activeSessionId) sendDetachedViewerEvent(activeSessionId, 'render-process-gone', { reason: details?.reason || 'unknown' });
    } else {
      viewerWindow.__viewerReadiness.fail('Viewer renderer stopped during opening.');
    }
    if (!viewerWindow.isDestroyed()) viewerWindow.destroy();
  });
  viewerWindow.on('close', (event) => {
    queueDetachedViewerStatePersist(viewerWindow);
    void detachedViewerPlacement.flush();
    viewerWindow.__imageViewerPlacement = null;
    coordinateViewerOpen.cancel(viewerWindow.__imageViewerSessionId);
    viewerWindow.__viewerReadiness.cancel();
    // Closing the active viewer returns to the library, not another viewer.
    // Otherwise the OS's automatic focus transfer looks like a user selection.
    if (viewerWindow.isFocused() && mainWindow && !mainWindow.isDestroyed()) viewerFocusTracker.focusMain(mainWindow);
    if (process.platform !== 'darwin' || viewerWindow.__destroyImageViewer || appIsQuitting) return;
    const activeSessionId = viewerWindow.__imageViewerSessionId;
    if (!activeSessionId) return;
    event.preventDefault();
    // The renderer stays loaded for reuse, but its active media and slideshow
    // must be unmounted before another session is bound to this window.
    viewerWindow.webContents.setAudioMuted(true);
    viewerWindow.webContents.send('image-viewer-snapshot', null);
    if (viewerWindow.isFullScreen()) viewerWindow.setFullScreen(false);
    if (viewerWindow.isAlwaysOnTop()) viewerWindow.setAlwaysOnTop(false);
    viewerWindow.hide();
    detachedImageViewerWindows.delete(activeSessionId);
    detachedImageViewerSnapshots.delete(activeSessionId);
    viewerWindow.__imageViewerSessionId = null;
    idleMacImageViewerWindows.add(viewerWindow);
    while (idleMacImageViewerWindows.size > MAX_IDLE_MAC_IMAGE_VIEWERS) {
      const surplus = idleMacImageViewerWindows.values().next().value;
      idleMacImageViewerWindows.delete(surplus);
      surplus.__destroyImageViewer = true;
      if (!surplus.isDestroyed()) surplus.destroy();
    }
    sendDetachedViewerEvent(activeSessionId, 'closed');
  });
  viewerWindow.on('closed', () => {
    viewerWindow.__viewerReadiness.cancel();
    void detachedViewerPlacement.flush();
    idleMacImageViewerWindows.delete(viewerWindow);
    const activeSessionId = viewerWindow.__imageViewerSessionId;
    if (activeSessionId) {
      detachedImageViewerWindows.delete(activeSessionId);
      detachedImageViewerSnapshots.delete(activeSessionId);
      if (!viewerWindow.__suppressImageViewerClosedEvent) sendDetachedViewerEvent(activeSessionId, 'closed');
    }
  });

  try {
    traceViewerLifecycle(viewerWindow, 'load-start', undefined, {
      loadMethod: viewerLoadTarget.method,
      indexFileExists: isDev ? null : await fs.stat(viewerIndexPath).then((stat) => stat.isFile(), () => false),
    });
    if (viewerLoadTarget.method === 'url') {
      await viewerWindow.loadURL(viewerLoadTarget.url);
    } else {
      await viewerWindow.loadFile(viewerLoadTarget.filePath, viewerLoadTarget.options);
    }
    return await viewerWindow.__viewerReadiness.promise;
  } catch (error) {
    traceViewerLifecycle(viewerWindow, 'load-rejected', undefined, getViewerLoadErrorDetails(error));
    viewerWindow.__viewerReadiness.fail('Viewer failed to load.');
    detachedImageViewerWindows.delete(sessionId);
    detachedImageViewerSnapshots.delete(sessionId);
    if (!viewerWindow.isDestroyed()) viewerWindow.destroy();
    // Closing a registered window can reject its still-pending load. Preserve
    // the cancellation already settled by close instead of retrying that load.
    return await viewerWindow.__viewerReadiness.promise;
  }
}

async function runPackagedDetachedViewerSmokeTest() {
  if (!packagedDetachedViewerSmokeImagePath) return;

  let timeoutId;
  let stopSmokeWatcher;
  const watcherBaseline = process.env.IMH_PACKAGED_VIEWER_WATCHER_BASELINE === 'true';
  try {
    const imagePath = path.resolve(packagedDetachedViewerSmokeImagePath);
    const imageStats = await fs.stat(imagePath);
    if (!imageStats.isFile()) {
      throw new Error(`Smoke image is not a file: ${imagePath}`);
    }

    const directoryPath = path.dirname(imagePath);
    const imageName = path.basename(imagePath);
    if (process.platform === 'darwin' && process.env.IMH_PACKAGED_VIEWER_WATCHER_ROOT) {
      stopSmokeWatcher = await prepareLargeLibraryWatcherSmoke(process.env.IMH_PACKAGED_VIEWER_WATCHER_ROOT, watcherBaseline);
    }
    const readyPromise = new Promise((resolve, reject) => {
      packagedDetachedViewerSmokeReadyResolver = resolve;
      timeoutId = setTimeout(() => reject(new Error('Detached viewer did not become visible after its renderer-ready handshake.')), 20000);
    });
    const snapshot = {
      sessionId: PACKAGED_DETACHED_VIEWER_SMOKE_SESSION_ID,
      revision: 1,
      image: {
        id: imagePath,
        name: imageName,
        metadata: { normalizedMetadata: {} },
        metadataString: '',
        lastModified: imageStats.mtimeMs,
        models: [],
        loras: [],
        scheduler: '',
        directoryId: directoryPath,
        fileSize: imageStats.size,
        fileType: 'image/png',
      },
      previousImage: null,
      nextImage: null,
      currentIndex: 0,
      totalImages: 1,
      directoryPath,
      isIndexing: false,
      startSlideshow: false,
      closeOnSlideshowExit: false,
      recentTags: [],
      comparisonCount: 0,
      comparisonImages: [],
      collections: [],
      selectedImageIds: [],
    };

    const openResult = await createDetachedImageViewer(PACKAGED_DETACHED_VIEWER_SMOKE_SESSION_ID, snapshot);
    if (watcherBaseline) {
      if (openResult.success) await readyPromise;
      clearTimeout(timeoutId);
      console.log(openResult.success
        ? '[packaged-detached-viewer-smoke] baseline-viewer-open passed'
        : '[packaged-detached-viewer-smoke] baseline-large-library-failure reproduced');
      console.log('[packaged-detached-viewer-smoke] baseline-large-library-comparison completed');
      await stopSmokeWatcher?.();
      stopSmokeWatcher = null;
      closeAllDetachedImageViewers();
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.destroy();
      app.exit(0);
      return;
    }
    if (!openResult.success) {
      throw new Error(openResult.error || 'Failed to open detached viewer.');
    }

    await readyPromise;
    console.log('[packaged-detached-viewer-smoke] renderer-ready');
    if (packagedAutoTagSmokeEnabled) {
      const workerAsset = (await fs.readdir(path.join(__dirname, 'dist', 'assets')))
        .find((name) => /^autoTaggingWorker-[\w-]+\.js$/.test(name));
      if (!workerAsset) throw new Error('Packaged auto-tag worker asset was not emitted.');
      const viewerWindow = detachedImageViewerWindows.get(PACKAGED_DETACHED_VIEWER_SMOKE_SESSION_ID);
      const workerTag = await viewerWindow.webContents.executeJavaScript(`
        new Promise((resolve, reject) => {
          const worker = new Worker(new URL('./assets/' + ${JSON.stringify(workerAsset)}, location.href), { type: 'module' });
          const timer = setTimeout(() => { worker.terminate(); reject(new Error('Auto-tag worker timed out.')); }, 15000);
          worker.onerror = (event) => { clearTimeout(timer); worker.terminate(); reject(new Error(event.message || 'Auto-tag worker failed.')); };
          worker.onmessage = (event) => {
            if (event.data.type === 'error') {
              clearTimeout(timer); worker.terminate(); reject(new Error(event.data.payload.error));
            } else if (event.data.type === 'complete') {
              clearTimeout(timer);
              worker.terminate();
              resolve(event.data.payload.autoTags.synthetic?.[0]?.tag);
            }
          };
          worker.postMessage({ type: 'start', payload: {
            images: [{ id: 'synthetic', prompt: 'pine forest, golden retriever' }],
            targetImageId: 'synthetic',
          } });
        })
      `);
      if (workerTag !== 'pine forest') throw new Error(`Packaged auto-tag worker returned ${workerTag}.`);
      console.log('[packaged-detached-viewer-smoke] auto-tag-worker-ready');

      // This smoke viewer is created directly by the main process, so App must
      // reject its command as an unknown session. A timely response proves the
      // detached -> main -> detached IPC path is live in the packaged renderer.
      const commandResponse = await viewerWindow.webContents.executeJavaScript(`
        Promise.race([
          window.electronAPI.imageViewerCommand({
            sessionId: ${JSON.stringify(PACKAGED_DETACHED_VIEWER_SMOKE_SESSION_ID)},
            command: { type: 'auto-tag-image', imageId: ${JSON.stringify(imagePath)} },
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error('Auto-tag IPC timed out.')), 15000)),
        ])
      `);
      if (commandResponse?.error !== 'Unknown image viewer session.') {
        throw new Error(`Unexpected packaged auto-tag IPC response: ${JSON.stringify(commandResponse)}`);
      }
      console.log('[packaged-detached-viewer-smoke] auto-tag-ipc-round-trip');
    }
    if (process.platform === 'darwin') {
      let activeSessionId = PACKAGED_DETACHED_VIEWER_SMOKE_SESSION_ID;
      const stableWindow = detachedImageViewerWindows.get(activeSessionId);
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        stableWindow.close();
        if (!idleMacImageViewerWindows.has(stableWindow)) throw new Error('Viewer did not enter the reusable idle state.');
        activeSessionId = `${PACKAGED_DETACHED_VIEWER_SMOKE_SESSION_ID}-${attempt}`;
        const reboundSnapshot = { ...snapshot, sessionId: activeSessionId, revision: 1 };
        const shown = new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Rebound viewer did not become visible.')), 15000);
          stableWindow.once('show', () => { clearTimeout(timer); resolve(); });
        });
        const reopened = await createDetachedImageViewer(activeSessionId, reboundSnapshot);
        if (!reopened.success || !reopened.reused || detachedImageViewerWindows.get(activeSessionId) !== stableWindow) {
          throw new Error('Viewer reopen created a new renderer.');
        }
        await shown;
      }
      console.log('[packaged-detached-viewer-smoke] reopen x3 passed');
      const secondSessionId = `${PACKAGED_DETACHED_VIEWER_SMOKE_SESSION_ID}-concurrent`;
      const secondResult = await createDetachedImageViewer(secondSessionId, { ...snapshot, sessionId: secondSessionId });
      const secondWindow = detachedImageViewerWindows.get(secondSessionId);
      if (!secondResult.success || !secondWindow || secondWindow === stableWindow) {
        throw new Error('Concurrent viewer did not create a separate window.');
      }
      if (!secondWindow.isVisible()) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Concurrent viewer did not become visible.')), 15000);
          secondWindow.once('show', () => { clearTimeout(timer); resolve(); });
        });
      }
      stableWindow.close();
      secondWindow.close();
      if (idleMacImageViewerWindows.size !== 1 || !stableWindow.isDestroyed() || !idleMacImageViewerWindows.has(secondWindow)) {
        throw new Error('Idle viewer pool retained more than one renderer.');
      }
      console.log('[packaged-detached-viewer-smoke] idle pool bound passed');
    }
    closeAllDetachedImageViewers();
    // Exercise the renderer -> preload -> main entry point as an ordinary card
    // does. The older smoke used only a short session ID and a direct main call.
    const ipcSessionId = `image-modal-${Date.now()}-${imagePath}`;
    const ipcSnapshot = { ...snapshot, sessionId: ipcSessionId, revision: 1 };
    const ipcResult = await mainWindow.webContents.executeJavaScript(
      `window.electronAPI.imageViewerOpen(${JSON.stringify({ sessionId: ipcSessionId, snapshot: ipcSnapshot })})`,
    );
    const ipcWindow = detachedImageViewerWindows.get(ipcSessionId);
    if (!ipcResult?.success || !ipcWindow || !ipcWindow.isVisible()) {
      throw new Error('Renderer IPC opening did not produce a visible detached viewer.');
    }
    console.log('[packaged-detached-viewer-smoke] renderer-ipc-open passed');
    await stopSmokeWatcher?.();
    stopSmokeWatcher = null;
    closeAllDetachedImageViewers();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.destroy();
    app.exit(0);
  } catch (error) {
    console.error('[packaged-detached-viewer-smoke] failed:', error);
    await stopSmokeWatcher?.();
    closeAllDetachedImageViewers();
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.destroy();
    app.exit(1);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    packagedDetachedViewerSmokeReadyResolver = null;
  }
}

let persistModelInspectorStateTimer = null;

function persistModelInspectorState(inspectorWindow) {
  if (!inspectorWindow || inspectorWindow.isDestroyed()) return Promise.resolve();
  const bounds = inspectorWindow.isMaximized() ? inspectorWindow.getNormalBounds() : inspectorWindow.getBounds();
  const display = screen.getDisplayMatching(bounds);
  return queueSettingsUpdate((currentSettings) => ({
    ...currentSettings,
    modelInspectorWindowState: { bounds, displayId: display?.id ?? null },
  })).catch(() => {});
}

function normalizeModelInspectorItems(items) {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => {
    const location = item?.location;
    return location
      && typeof location.id === 'string'
      && typeof location.absolutePath === 'string'
      && isModelLibraryPathAllowed(location.absolutePath);
  });
}

function sendModelInspectorSnapshot() {
  if (!modelInspectorWindow || modelInspectorWindow.isDestroyed() || !modelInspectorSnapshot) return;
  modelInspectorWindow.webContents.send('model-inspector-snapshot', modelInspectorSnapshot);
}

function updateModelInspectorSnapshot(updater) {
  if (!modelInspectorSnapshot) return false;
  const next = updater(modelInspectorSnapshot);
  if (!next || next === modelInspectorSnapshot) return false;
  modelInspectorSnapshot = { ...next, revision: Number(modelInspectorSnapshot.revision || 0) + 1 };
  sendModelInspectorSnapshot();
  return true;
}

function queueModelInspectorStatePersist(inspectorWindow) {
  if (!inspectorWindow || inspectorWindow.isDestroyed()) return;
  if (persistModelInspectorStateTimer) clearTimeout(persistModelInspectorStateTimer);
  persistModelInspectorStateTimer = setTimeout(() => {
    persistModelInspectorStateTimer = null;
    void persistModelInspectorState(inspectorWindow);
  }, 200);
}

function ensureModelInspectorOnScreen() {
  if (!modelInspectorWindow || modelInspectorWindow.isDestroyed()) return;
  const currentBounds = modelInspectorWindow.getBounds();
  const resolved = resolveModelInspectorWindowState({
    saved: { bounds: currentBounds },
    displays: screen.getAllDisplays(),
    mainBounds: mainWindow && !mainWindow.isDestroyed() ? mainWindow.getBounds() : undefined,
  });
  if (JSON.stringify(currentBounds) !== JSON.stringify(resolved.bounds)) {
    modelInspectorWindow.setBounds(resolved.bounds);
  }
}

async function createModelInspectorWindow(items, selectedId) {
  const normalizedItems = normalizeModelInspectorItems(items);
  if (!normalizedItems.length) return { success: false, error: 'There are no visible models to inspect.' };
  const resolvedSelectedId = normalizedItems.some((item) => item.location.id === selectedId)
    ? selectedId
    : normalizedItems[0].location.id;
  modelInspectorMainSelectedId = resolvedSelectedId;

  if (modelInspectorWindow && !modelInspectorWindow.isDestroyed()) {
    modelInspectorSnapshot = {
      ...modelInspectorSnapshot,
      revision: Number(modelInspectorSnapshot?.revision || 0) + 1,
      items: normalizedItems,
      selectedId: resolvedSelectedId,
    };
    sendModelInspectorSnapshot();
    if (modelInspectorWindow.isMinimized()) modelInspectorWindow.restore();
    modelInspectorWindow.show();
    modelInspectorWindow.focus();
    return { success: true, existing: true };
  }

  const settings = await readSettings();
  const initialState = resolveModelInspectorWindowState({
    saved: settings?.modelInspectorWindowState,
    displays: screen.getAllDisplays(),
    mainBounds: mainWindow && !mainWindow.isDestroyed() ? mainWindow.getBounds() : undefined,
  });
  const inspectorWindow = new BrowserWindow({
    ...initialState.bounds,
    minWidth: MODEL_INSPECTOR_MIN_WIDTH,
    minHeight: MODEL_INSPECTOR_MIN_HEIGHT,
    modal: false,
    alwaysOnTop: false,
    skipTaskbar: false,
    show: false,
    title: 'Model Inspector — Image MetaHub',
    icon: getIconPath(),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: true,
      backgroundThrottling: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });
  inspectorWindow.setMenu(null);
  modelInspectorWindow = inspectorWindow;
  modelInspectorSnapshot = {
    revision: 1,
    items: normalizedItems,
    selectedId: resolvedSelectedId,
    followSelection: true,
    isAlwaysOnTop: false,
  };

  const inspectorUrl = isDev
    ? new URL('http://localhost:5173')
    : new URL(`file://${path.join(__dirname, 'dist', 'index.html')}`);
  inspectorUrl.searchParams.set('window', 'model-inspector');
  configureDetachedViewerNavigationHandlers(inspectorWindow, inspectorUrl);

  let rendererReady = false;
  let nativeReady = false;
  const rendererReadyTimeout = setTimeout(() => {
    if (!rendererReady && !inspectorWindow.isDestroyed()) inspectorWindow.destroy();
  }, 15000);
  const showWhenReady = () => {
    if (rendererReady && nativeReady && !inspectorWindow.isDestroyed()) inspectorWindow.show();
  };
  inspectorWindow.once('ready-to-show', () => { nativeReady = true; showWhenReady(); });
  inspectorWindow.__markModelInspectorRendererReady = () => {
    rendererReady = true;
    clearTimeout(rendererReadyTimeout);
    showWhenReady();
  };
  inspectorWindow.on('move', () => queueModelInspectorStatePersist(inspectorWindow));
  inspectorWindow.on('resize', () => queueModelInspectorStatePersist(inspectorWindow));
  inspectorWindow.on('close', () => { void persistModelInspectorState(inspectorWindow); });
  inspectorWindow.webContents.on('context-menu', (_event, params) => {
    showEditableTextContextMenu(inspectorWindow.webContents, params);
  });
  inspectorWindow.webContents.on('render-process-gone', () => {
    if (!inspectorWindow.isDestroyed()) inspectorWindow.destroy();
  });
  inspectorWindow.webContents.on('did-fail-load', (_event, errorCode, _description, _validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3 || rendererReady || inspectorWindow.isDestroyed()) return;
    inspectorWindow.destroy();
  });
  inspectorWindow.on('closed', () => {
    clearTimeout(rendererReadyTimeout);
    if (persistModelInspectorStateTimer) clearTimeout(persistModelInspectorStateTimer);
    persistModelInspectorStateTimer = null;
    modelInspectorWindow = null;
    modelInspectorSnapshot = null;
    modelInspectorMainSelectedId = null;
  });
  attachWindowProcessDiagnostics(inspectorWindow);

  try {
    await inspectorWindow.loadURL(inspectorUrl.toString());
    return { success: true };
  } catch (error) {
    if (!inspectorWindow.isDestroyed()) inspectorWindow.destroy();
    return { success: false, error: error?.message || 'Failed to load Model Inspector.' };
  }
}

function closeModelInspector() {
  if (modelInspectorWindow && !modelInspectorWindow.isDestroyed()) modelInspectorWindow.destroy();
  modelInspectorWindow = null;
  modelInspectorSnapshot = null;
  modelInspectorMainSelectedId = null;
}

function closeAllDetachedImageViewers() {
  for (const viewerWindow of detachedImageViewerWindows.values()) queueDetachedViewerStatePersist(viewerWindow);
  void detachedViewerPlacement.flush();
  for (const viewerWindow of new Set([...detachedImageViewerWindows.values(), ...idleMacImageViewerWindows])) {
    viewerWindow.__destroyImageViewer = true;
    if (!viewerWindow.isDestroyed()) viewerWindow.destroy();
  }
  detachedImageViewerWindows.clear();
  detachedImageViewerSnapshots.clear();
  idleMacImageViewerWindows.clear();
}

async function persistWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return;
  }

  const bounds = mainWindow.isMaximized() || mainWindow.isFullScreen()
    ? mainWindow.getNormalBounds()
    : mainWindow.getBounds();
  const display = screen.getDisplayMatching(bounds);

  await queueSettingsUpdate((currentSettings) => ({
    ...currentSettings,
    windowState: {
      bounds,
      displayId: display?.id ?? null,
      isMaximized: mainWindow.isMaximized(),
      isFullScreen: mainWindow.isFullScreen(),
    },
  }));
}

async function createWindow(startupDirectory = null) {
  boardCloseCoordinator.reset();
  const settings = await readSettings();
  const initialWindowState = resolveInitialWindowState(settings);

  // Create the browser window
  mainWindow = new BrowserWindow({
    ...initialWindowState.bounds,
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    icon: getIconPath(),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: true,
      backgroundThrottling: false,
      preload: path.join(__dirname, 'preload.js')
    },
    titleBarStyle: 'default',
    show: false // Don't show until ready
  });

  // Create application menu
  createApplicationMenu();

  // Ensure zoom starts at the default level
  resetZoom();

  // Set window title to include version (keeps it accurate across builds)
  try {
    const appVersion = app.getVersion();
    mainWindow.setTitle(`Image MetaHub v${appVersion}`);
  } catch {
    // Fallback if app.getVersion is not available
    mainWindow.setTitle('Image MetaHub v0.24.2');
  }

  // Load the app
  let startUrl;
  if (isDev) {
    startUrl = 'http://localhost:5173';
  } else {
    // In production, files are directly in the app directory
    startUrl = `file://${path.join(__dirname, 'dist', 'index.html')}`;
  }
  
  // console.log('Loading URL:', startUrl);
  // console.log('Is Dev:', isDev);
  // console.log('App path:', __dirname);
  
  mainWindow.loadURL(startUrl);

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    if (initialWindowState.isMaximized) {
      mainWindow.maximize();
    }
    if (initialWindowState.isFullScreen) {
      mainWindow.setFullScreen(true);
    }

    mainWindow.show();

    // If a startup directory was provided via CLI, send it to the renderer
    if (startupDirectory) {
      console.log('Sending startup directory to renderer:', startupDirectory);
      mainWindow.webContents.send('load-directory-from-cli', startupDirectory);
    }
    
    // Check for updates in production (REMOVED checkForUpdatesAndNotify to prevent auto-download)
    // Update check is handled in the setTimeout above with checkForUpdates()
  });

  // Open DevTools in development
  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  // Open external links in browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('minimize', () => {
    hideComfyUIView();
  });

  mainWindow.on('restore', () => {
    updateComfyUIViewState({ visible: false });
  });

  mainWindow.webContents.on('context-menu', (_event, params) => {
    showEditableTextContextMenu(mainWindow.webContents, params);
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    const isZoomModifier = input.control || input.meta;
    if (!isZoomModifier) return;

    const key = input.key?.toLowerCase();
    if (key === '0' || input.code === 'Digit0' || input.code === 'Numpad0') {
      event.preventDefault();
      resetZoom();
      return;
    }

    if (key === '+' || key === '=' || input.code === 'NumpadAdd') {
      event.preventDefault();
      adjustZoom(ZOOM_STEP);
      return;
    }

    if (key === '-' || input.code === 'NumpadSubtract') {
      event.preventDefault();
      adjustZoom(-ZOOM_STEP);
    }
  });

  mainWindow.on('closed', () => {
    boardCloseCoordinator.dispose();
    closeAllDetachedImageViewers();
    closeModelInspector();
    disposeComfyUIView('main-window-closed');
    mainWindow = null;
  });

  let persistWindowStateTimer = null;
  const queueWindowStatePersist = () => {
    if (persistWindowStateTimer) {
      clearTimeout(persistWindowStateTimer);
    }

    persistWindowStateTimer = setTimeout(() => {
      persistWindowState().catch((error) => {
        console.error('Failed to persist window state:', error);
      });
    }, 200);
  };

  mainWindow.on('move', queueWindowStatePersist);
  mainWindow.on('resize', queueWindowStatePersist);
  mainWindow.on('close', event => {
    if (boardPersistence?.isBusy()) boardCloseCoordinator.markDirty(true);
    if (boardCloseCoordinator.beforeClose(event, () => mainWindow?.close())) return;
    if (persistWindowStateTimer) {
      clearTimeout(persistWindowStateTimer);
      persistWindowStateTimer = null;
    }

    persistWindowState().catch((error) => {
      console.error('Failed to persist window state during close:', error);
    });
  });

  // Track fullscreen state changes and notify renderer
  // These events work on macOS, Windows, and Linux
  mainWindow.on('enter-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('fullscreen-changed', { isFullscreen: true });
    }
  });

  mainWindow.on('leave-full-screen', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('fullscreen-changed', { isFullscreen: false });
    }
  });

  // Additional event for Windows/Linux compatibility
  // Some window managers may not fire enter/leave-full-screen consistently
  let lastKnownFullscreenState = false;
  mainWindow.on('resize', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const currentFullscreenState = mainWindow.isFullScreen();
      // Only send if the state actually changed to avoid excessive updates
      if (currentFullscreenState !== lastKnownFullscreenState) {
        lastKnownFullscreenState = currentFullscreenState;
        mainWindow.webContents.send('fullscreen-state-check', { isFullscreen: currentFullscreenState });
      }
    }
  });

  attachWindowProcessDiagnostics(mainWindow);
  const recoveryWindow = mainWindow;
  disposeMainWindowRecovery = attachMainWindowRecovery(recoveryWindow, {
    isCurrent: () => mainWindow === recoveryWindow,
    isQuitting: () => appIsQuitting,
    onBeforeReload: () => rendererRecoveryState?.mark(recoveryWindow.webContents),
    showDialog: (window, options) => dialog.showMessageBox(window, options),
    quit: () => app.quit(),
    log: logProcessEvent,
  });
}

// App event handlers
let exrRuntime;
app.whenReady().then(async () => {
  appLanguage = normalizeLanguage((await readSettings()).language);
  exrRuntime = registerExrIpc({ app, ipcMain, protocol, dialog, BrowserWindow, isPathAllowed: isReadPathAllowed, cacheRoot: getCacheRootPath, translate: (key) => formatMessage(appLanguage, key) });
  registerProcessDiagnostics();
  registerMediaProtocol();
  registerBoardMediaProtocol();
  registerThumbnailProtocol();
  registerModelProtocol();
  protocol.registerFileProtocol(MODEL_MEDIA_SCHEME, (request, callback) => {
    try { callback({ path: resolveModelMediaPath(path.join(app.getPath('userData'), 'model-manager-user-data', 'media'), request.url) }); }
    catch { callback({ error: -10 }); }
  });

  provenanceRepositoryLifecycle = new ProvenanceRepositoryLifecycle({
    userDataPath: app.getPath('userData'),
  });
  provenanceRepositoryLifecycle.initialize();
  stableIdentityUserDataService = new StableIdentityUserDataService({
    repositoryLifecycle: provenanceRepositoryLifecycle,
    userDataPath: app.getPath('userData'),
    migrationEnabled: provenanceIndexingEnabled,
    publishChanges: (payload) => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
          window.webContents.send('stable-user-data-changed', payload);
        }
      }
    },
  });
  try {
    stableIdentityUserDataService.initialize();
  } catch (error) {
    console.error('Stable-identity user-data migration could not initialize; application startup will continue.', error);
  }
  stableIdentityIndexer = new StableIdentityIndexer({
    repositoryLifecycle: provenanceRepositoryLifecycle,
    enabled: provenanceIndexingEnabled && provenanceRepositoryLifecycle.getStatus().available,
  });
  const stableUserDataStatus = stableIdentityUserDataService.getStatus();
  stableIdentityFileOperationCoordinator = new StableIdentityFileOperationCoordinator({
    repositoryLifecycle: provenanceRepositoryLifecycle,
    indexer: stableIdentityIndexer,
    // A profile that already crossed the user-data authority boundary must keep
    // journaling known file operations even when indexing is later disabled.
    // The indexer stays disabled, so this does not restart scans or hashing.
    enabled: provenanceIndexingEnabled || (
      stableUserDataStatus.authority === 'sqlite' && stableUserDataStatus.available
    ),
    publishMappings: (payload) => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
          window.webContents.send('provenance-identities-assigned', payload);
        }
      }
    },
  });
  await stableIdentityFileOperationCoordinator.initializeRecovery();

  if (app.isPackaged && process.env.IMH_PACKAGED_COMPARE_SMOKE === '1') {
    try {
      const root = process.env.IMH_PACKAGED_COMPARE_SMOKE_ROOT;
      createApplicationMenu();
      const result = await runComparisonPackagedSmoke({
        app, BrowserWindow, ipcMain, root,
        verifyLanguages: process.env.IMH_PACKAGED_COMPARE_I18N === '1',
        verifyNativeLanguage: async (window, language) => {
          applyAppLanguage({ language });
          const menu = Menu.getApplicationMenu();
          const fileLabel = formatMessage(language, 'settings.native.file');
          if (!menu?.items.some(item => item.label === fileLabel)) throw new Error('Native menu language did not update.');
          const aboutLabel = formatMessage(language, 'settings.native.aboutImageMetahub');
          const about = menu.items.flatMap(item => item.submenu?.items ?? []).find(item => item.label === aboutLabel);
          if (!about) throw new Error('Native About action missing.');
          const originalMain = mainWindow;
          const showMessageBox = dialog.showMessageBox;
          let options;
          mainWindow = window;
          dialog.showMessageBox = async (_owner, value) => { options = value; return { response: 0, checkboxChecked: false }; };
          try { await about.click(); } finally { mainWindow = originalMain; dialog.showMessageBox = showMessageBox; }
          if (options?.title !== aboutLabel || options?.detail !== formatMessage(language, 'settings.native.aboutDetail')) {
            throw new Error('Native dialog language did not update.');
          }
        },
      });
      await fs.writeFile(path.join(root, 'result.json'), JSON.stringify(result), 'utf8'); app.exit(0);
    } catch (error) { console.error('[comparison-smoke]', error); app.exit(1); }
    return;
  }
  if (packagedCanvasSmokeEnabled) {
    const resultPath = process.env.IMH_PACKAGED_CANVAS_SMOKE_RESULT?.trim();
    try {
      const root = process.env.IMH_PACKAGED_CANVAS_SMOKE_ROOT?.trim();
      if (!root || !resultPath) throw new Error('Synthetic Canvas smoke paths are required.');
      const result = await runBoardPackagedSmoke({ app, BrowserWindow, ipcMain, root });
      await fs.writeFile(resultPath, JSON.stringify(result), 'utf8');
      app.exit(0);
    } catch (error) {
      console.error('[packaged-canvas-smoke]', error);
      app.exit(1);
    }
    return;
  }

  if (packagedSavedPromptSmokeEnabled) {
    const resultPath = process.env.IMH_PACKAGED_SAVED_PROMPT_SMOKE_RESULT?.trim();
    try {
      if (!resultPath) throw new Error('Packaged saved-prompt smoke result path is required.');
      const result = runSavedPromptPackagedSmoke({
        userDataPath: app.getPath('userData'),
        repositoryLifecycle: provenanceRepositoryLifecycle,
        indexingEnabled: provenanceIndexingEnabled,
      });
      await fs.mkdir(path.dirname(resultPath), { recursive: true });
      await fs.writeFile(resultPath, JSON.stringify(result, null, 2), 'utf8');
      console.log('[packaged-saved-prompt-smoke] success');
      app.exit(0);
    } catch (error) {
      console.error('[packaged-saved-prompt-smoke] failed', error);
      if (resultPath) {
        try {
          await fs.mkdir(path.dirname(resultPath), { recursive: true });
          await fs.writeFile(resultPath, JSON.stringify({ success: false, error: error?.message || String(error) }, null, 2), 'utf8');
        } catch { /* console output remains the fallback diagnostic */ }
      }
      app.exit(1);
    }
    return;
  }

  if (packagedProvenanceFileOperationsSmokeEnabled) {
    const smokeRoot = process.env.IMH_PACKAGED_PROVENANCE_FILE_OPERATIONS_SMOKE_ROOT?.trim();
    const resultPath = process.env.IMH_PACKAGED_PROVENANCE_FILE_OPERATIONS_SMOKE_RESULT?.trim();
    try {
      if (!smokeRoot || !resultPath) throw new Error('Packaged provenance smoke paths are required.');
      const result = await runStableIdentityFileOperationsSmoke({
        rootPath: smokeRoot,
        userDataPath: app.getPath('userData'),
        repositoryLifecycle: provenanceRepositoryLifecycle,
        userDataService: stableIdentityUserDataService,
        indexer: stableIdentityIndexer,
        coordinator: stableIdentityFileOperationCoordinator,
      });
      await fs.mkdir(path.dirname(resultPath), { recursive: true });
      await fs.writeFile(resultPath, JSON.stringify(result, null, 2), 'utf8');
      console.log('[packaged-provenance-file-operations-smoke] success');
      app.exit(0);
    } catch (error) {
      console.error('[packaged-provenance-file-operations-smoke] failed', error);
      if (resultPath) {
        try {
          await fs.mkdir(path.dirname(resultPath), { recursive: true });
          await fs.writeFile(resultPath, JSON.stringify({ success: false, error: error?.message || String(error) }, null, 2), 'utf8');
        } catch { /* console output remains the fallback diagnostic */ }
      }
      app.exit(1);
    }
    return;
  }

  const licenseRuntimeConfig = resolveLicenseRuntimeConfig({
    isPackaged: app.isPackaged,
    env: process.env,
    bakedConfig: licenseClientConfig,
  });
  licenseManager = createLicenseManager({
    userDataPath: app.getPath('userData'),
    serverUrl: licenseRuntimeConfig.serverUrl,
    publicKey: licenseRuntimeConfig.publicKey,
    safeStorage,
    readSettings,
    updateSettings: async (updater) => {
      await queueSettingsUpdate(updater);
      broadcastSettingsUpdated(null);
    },
    onStatusChanged: (status) => broadcastLicenseStatusChanged(status),
    appVersion: app.getVersion(),
    platform: process.platform,
  });
  const initialLicenseStatus = await licenseManager.initialize();
  if (app.isPackaged && process.env.IMH_PACKAGED_METADATA_MIGRATION_SMOKE_ROOT) {
    try {
      const { runMetadataMigrationPackagedSmoke } = await import('./electron/metadataMigrationPackagedSmoke.mjs');
      await runMetadataMigrationPackagedSmoke({
        app, BrowserWindow, root: process.env.IMH_PACKAGED_METADATA_MIGRATION_SMOKE_ROOT,
        registerHandlers: (window) => {
          mainWindow = window;
          setupLicenseHandlers();
          setupFileOperationHandlers();
        },
      });
      app.exit(0);
    } catch (error) {
      console.error('[packaged-metadata-migration-smoke]', error);
      app.exit(1);
    }
    return;
  }
  if (app.getVersion() === TRIAL_EXTENSION_RELEASE && !desktopRuntime.isPortable) {
    try {
      await queueSettingsUpdate((settings) => applyReleaseTrialExtension(settings, {
        version: app.getVersion(),
        isPortable: desktopRuntime.isPortable,
        authorized: initialLicenseStatus.authorized,
        now: Date.now(),
      }));
    } catch (error) {
      console.error('Failed to save the 0.23.0 trial extension:', error);
    }
  }

  // Listen for theme changes and notify renderer
  nativeTheme.on('updated', () => {
    const themePayload = {
      shouldUseDarkColors: nativeTheme.shouldUseDarkColors,
    };
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('theme-updated', themePayload);
    }
    for (const viewerWindow of new Set([...detachedImageViewerWindows.values(), ...idleMacImageViewerWindows])) {
      if (!viewerWindow.isDestroyed()) viewerWindow.webContents.send('theme-updated', themePayload);
    }
    if (modelInspectorWindow && !modelInspectorWindow.isDestroyed()) {
      modelInspectorWindow.webContents.send('theme-updated', themePayload);
    }
  });

  let startupDirectory = null;

  // Check for a directory path provided as a command-line argument
  // In dev, args start at index 2 (`electron . /path`); in packaged app, at index 1 (`app.exe /path`)
  const args = process.argv.slice(app.isPackaged ? 1 : 2);
  
  // Support both --dir flag and direct path
  let potentialPath = null;
  const dirFlagIndex = args.indexOf('--dir');
  
  if (dirFlagIndex !== -1 && args[dirFlagIndex + 1]) {
    // Use --dir flag value
    potentialPath = args[dirFlagIndex + 1];
  } else {
    // Fall back to first non-flag argument
    potentialPath = args.find(arg => !arg.startsWith('--'));
  }

  if (potentialPath) {
    const fullPath = path.resolve(potentialPath);
    try {
      const stats = await fs.stat(fullPath);
      if (stats.isDirectory()) {
        startupDirectory = fullPath;
        console.log('Startup directory specified:', startupDirectory);
      } else {
        console.warn(`Provided startup path is not a directory: ${fullPath}`);
      }
    } catch (error) {
      console.warn(`Error checking startup path "${fullPath}": ${error.message}`);
    }
  }

  // Setup IPC handlers for file operations BEFORE creating window
  setupLicenseHandlers();
  setupImageViewerHandlers();
  setupModelInspectorHandlers();
  setupFileOperationHandlers();

  screen.on('display-removed', ensureModelInspectorOnScreen);
  screen.on('display-metrics-changed', ensureModelInspectorOnScreen);
  
  await createWindow(startupDirectory);
  await runPackagedDetachedViewerSmokeTest();
});

function setupLicenseHandlers() {
  ipcMain.handle('trial:dismiss-release-extension-notice', async (event) => {
    try {
      await queueSettingsUpdate((settings) => {
        const extension = settings.license?.trialRelease023;
        if (!extension?.grantedAt || extension.noticeDismissed) return settings;
        return {
          ...settings,
          license: {
            ...settings.license,
            trialRelease023: { ...extension, noticeDismissed: true },
          },
        };
      });
      broadcastSettingsUpdated(event.sender);
      return { success: true };
    } catch (error) {
      return { success: false, error: error?.message || 'The trial notice dismissal could not be saved.' };
    }
  });

  ipcMain.handle('trial:extend', async (event) => {
    try {
      if (desktopRuntime.isPortable) {
        return { success: false, trialExtensionStartDate: null, error: 'The free trial is not available in the Portable edition.' };
      }
      if ((await licenseManager.getStatus()).authorized) {
        return { success: false, trialExtensionStartDate: null, error: 'A paid license is already active.' };
      }
      let trialExtensionStartDate = null;
      await queueSettingsUpdate((currentSettings) => {
        const license = currentSettings?.license ?? {};
        const startDate = Number(license.trialStartDate);
        const now = Date.now();
        if (license.trialExtensionStartDate || license.trialRelease023?.grantedAt || license.trialActivated !== true
          || !Number.isFinite(startDate) || startDate <= 0 || now <= startDate + TRIAL_DURATION_DAYS * DAY_MS) {
          throw new Error('The extra trial is only available once, after your original trial ends.');
        }
        trialExtensionStartDate = now;
        return {
          ...currentSettings,
          license: {
            ...license,
            trialExtensionStartDate,
            licenseStatus: 'trial',
            trialExpiredNoticeDismissed: false,
            migrationResetApplied: true,
            expiredTrialResetApplied: true,
            nextReleaseTrialResetApplied: true,
            trialDurationV2ResetApplied: true,
          },
        };
      });
      broadcastSettingsUpdated(event.sender);
      return { success: true, trialExtensionStartDate };
    } catch (error) {
      return { success: false, trialExtensionStartDate: null, error: error?.message || 'The extra trial could not be saved.' };
    }
  });
  ipcMain.handle('trial:activate', async (event) => {
    try {
      if (desktopRuntime.isPortable) {
        return {
          success: false,
          activated: false,
          trialStartDate: null,
          error: 'The free trial is not available in the Portable edition. Activate a license key to unlock Pro.',
        };
      }

      const authorityStatus = await licenseManager.getStatus();
      if (authorityStatus.authorized) {
        return {
          success: false,
          activated: false,
          trialStartDate: null,
          error: 'A paid license is already active.',
        };
      }

      let activated = false;
      let trialStartDate = null;
      await queueSettingsUpdate((currentSettings) => {
        const currentLicense = currentSettings?.license && typeof currentSettings.license === 'object'
          ? currentSettings.license
          : {};
        const persistedTrialStartDate = Number(currentLicense.trialStartDate);
        const hasExistingTrial = currentLicense.trialActivated === true
          && Number.isFinite(persistedTrialStartDate)
          && persistedTrialStartDate > 0;
        trialStartDate = hasExistingTrial ? persistedTrialStartDate : Date.now();
        activated = !hasExistingTrial;

        return {
          ...currentSettings,
          license: {
            ...currentLicense,
            migrationResetApplied: true,
            expiredTrialResetApplied: true,
            nextReleaseTrialResetApplied: true,
            trialDurationV2ResetApplied: true,
            trialStartDate,
            trialActivated: true,
            licenseStatus: 'trial',
            trialExpiredNoticeDismissed: false,
          },
        };
      });

      // The source renderer receives the canonical result below; every other
      // renderer rehydrates from the settings just committed by the main process.
      broadcastSettingsUpdated(event.sender);
      return {
        success: true,
        activated,
        trialStartDate,
      };
    } catch (error) {
      console.error('Failed to activate trial:', error);
      return {
        success: false,
        activated: false,
        trialStartDate: null,
        error: 'The trial state could not be saved.',
      };
    }
  });
  ipcMain.handle('license:get-status', () => licenseManager.getStatus());
  ipcMain.handle('license:activate', (_event, { key, email } = {}) => licenseManager.activate(key, email));
  ipcMain.handle('license:refresh', () => licenseManager.refresh());
  ipcMain.handle('license:deactivate', () => licenseManager.deactivate());
}

function broadcastLicenseStatusChanged(status) {
  const targets = [mainWindow, ...detachedImageViewerWindows.values()];
  for (const targetWindow of targets) {
    if (!targetWindow || targetWindow.isDestroyed()) continue;
    targetWindow.webContents.send('license-status-changed', status);
  }
}

function setupImageViewerHandlers() {
  const isMainSender = (event) => Boolean(
    mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents
  );
  const resolveViewerSender = (event, sessionId) => {
    const viewerWindow = detachedImageViewerWindows.get(sessionId);
    return viewerWindow && !viewerWindow.isDestroyed() && event.sender === viewerWindow.webContents
      ? viewerWindow
      : null;
  };

  ipcMain.handle('image-viewer-open', async (event, payload) => {
    if (!isMainSender(event) || typeof payload?.sessionId !== 'string' || !payload?.snapshot) {
      return { success: false, error: 'Unauthorized image viewer request.' };
    }
    return createDetachedImageViewer(payload.sessionId, payload.snapshot);
  });

  ipcMain.handle('image-viewer-update', (event, payload) => {
    if (!isMainSender(event) || typeof payload?.sessionId !== 'string' || !payload?.snapshot) {
      return { success: false, error: 'Unauthorized image viewer update.' };
    }
    const viewerWindow = detachedImageViewerWindows.get(payload.sessionId);
    if (!viewerWindow || viewerWindow.isDestroyed()) {
      return { success: false, error: 'Image viewer is not open.' };
    }
    const previous = detachedImageViewerSnapshots.get(payload.sessionId);
    if (previous && Number(previous.revision) >= Number(payload.snapshot.revision)) {
      return { success: true, ignored: true };
    }
    detachedImageViewerSnapshots.set(payload.sessionId, payload.snapshot);
    viewerWindow.webContents.send('image-viewer-snapshot', payload.snapshot);
    return { success: true };
  });

  ipcMain.handle('image-viewer-ready', (event, sessionId, appliedRevision) => {
    const viewerWindow = resolveViewerSender(event, sessionId);
    if (!viewerWindow) return { success: false, error: 'Unknown image viewer.' };
    const snapshot = detachedImageViewerSnapshots.get(sessionId);
    if (!snapshot) return { success: false, error: 'Image viewer snapshot is unavailable.' };
    if (appliedRevision === undefined) {
      viewerWindow.webContents.send('image-viewer-snapshot', snapshot);
      return { success: true };
    }
    if (appliedRevision !== snapshot.revision) return { success: true, ignored: true };
    if (!viewerWindow.__viewerReadiness.ready) traceViewerLifecycle(viewerWindow, 'snapshot-applied');
    viewerWindow.__markImageViewerRendererReady?.();
    return { success: true };
  });

  ipcMain.handle('image-viewer-window-action', (event, payload) => {
    const sessionId = payload?.sessionId;
    const action = payload?.action;
    const viewerWindow = isMainSender(event)
      ? detachedImageViewerWindows.get(sessionId)
      : resolveViewerSender(event, sessionId);
    if (!viewerWindow || viewerWindow.isDestroyed()) {
      if (isMainSender(event) && (action === 'focus' || action === 'restore') && coordinateViewerOpen.isPending(sessionId)) {
        viewerFocusTracker.request(sessionId);
        return { success: true };
      }
      if (isMainSender(event) && action === 'close' && coordinateViewerOpen.cancel(sessionId)) {
        return { success: true };
      }
      return { success: false, error: 'Unknown image viewer.' };
    }
    if (action === 'focus' || action === 'restore') {
      viewerFocusTracker.request(sessionId);
      if (!viewerWindow.__viewerReadiness.ready) return { success: true };
      if (viewerWindow.isMinimized()) viewerWindow.restore();
      viewerWindow.show();
      viewerWindow.focus();
    } else if (action === 'minimize') {
      viewerWindow.minimize();
    } else if (action === 'close') {
      viewerWindow.close();
    } else if (action === 'focus-main') {
      if (mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        viewerFocusTracker.focusMain(mainWindow);
      }
    } else if (action === 'toggle-always-on-top') {
      const isAlwaysOnTop = !viewerWindow.isAlwaysOnTop();
      viewerWindow.setAlwaysOnTop(isAlwaysOnTop);
      return { success: true, isAlwaysOnTop };
    } else {
      return { success: false, error: 'Unsupported image viewer action.' };
    }
    return { success: true };
  });

  ipcMain.handle('image-viewer-command', (event, payload) => {
    const sessionId = payload?.sessionId;
    if (!resolveViewerSender(event, sessionId) || !payload?.command || !mainWindow || mainWindow.isDestroyed()) {
      return Promise.resolve({ success: false, error: 'Unauthorized image viewer command.' });
    }
    const requestId = `${sessionId}:${Date.now()}:${Math.random().toString(36).slice(2)}`;
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        detachedImageViewerRequestResolvers.delete(requestId);
        resolve({ success: false, error: 'Image viewer command timed out.' });
      }, payload.command.type === 'auto-tag-image' ? 120000 : 15000);
      detachedImageViewerRequestResolvers.set(requestId, (response) => {
        clearTimeout(timeout);
        resolve(response);
      });
      mainWindow.webContents.send('image-viewer-command', {
        sessionId,
        requestId,
        command: payload.command,
      });
    });
  });

  ipcMain.on('image-viewer-command-response', (event, payload) => {
    if (!isMainSender(event) || typeof payload?.requestId !== 'string') return;
    const resolve = detachedImageViewerRequestResolvers.get(payload.requestId);
    if (!resolve) return;
    detachedImageViewerRequestResolvers.delete(payload.requestId);
    resolve(payload.response ?? { success: true });
  });
}

function setupModelInspectorHandlers() {
  const isMainSender = (event) => Boolean(
    mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents
  );
  const isInspectorSender = (event) => Boolean(
    modelInspectorWindow && !modelInspectorWindow.isDestroyed() && event.sender === modelInspectorWindow.webContents
  );

  ipcMain.handle('model-inspector-open', async (event, payload) => {
    if (!isMainSender(event) || !modelManagerEnabled) return { success: false, error: 'Model Manager requires Pro or an active trial.' };
    return createModelInspectorWindow(payload?.items, payload?.selectedId);
  });

  ipcMain.handle('model-inspector-sync-collection', (event, payload) => {
    if (!isMainSender(event)) return { success: false, error: 'Unauthorized Model Inspector update.' };
    if (!modelInspectorWindow || modelInspectorWindow.isDestroyed() || !modelInspectorSnapshot) {
      return { success: false, error: 'Model Inspector is not open.' };
    }
    const items = normalizeModelInspectorItems(payload?.items);
    updateModelInspectorSnapshot((current) => ({
      ...current,
      items,
      selectedId: items.some((item) => item.location.id === current.selectedId)
        ? current.selectedId
        : items[0]?.location.id ?? null,
    }));
    return { success: true };
  });

  ipcMain.handle('model-inspector-sync-selection', (event, selectedId) => {
    if (!isMainSender(event)) return { success: false, error: 'Unauthorized Model Inspector selection.' };
    modelInspectorMainSelectedId = typeof selectedId === 'string' ? selectedId : null;
    if (!modelInspectorSnapshot?.followSelection || !modelInspectorMainSelectedId) return { success: true, ignored: true };
    const exists = modelInspectorSnapshot.items.some((item) => item.location.id === modelInspectorMainSelectedId);
    if (!exists) return { success: true, ignored: true };
    updateModelInspectorSnapshot((current) => current.selectedId === modelInspectorMainSelectedId
      ? current
      : { ...current, selectedId: modelInspectorMainSelectedId });
    return { success: true };
  });

  ipcMain.handle('model-inspector-ready', (event) => {
    if (!isInspectorSender(event) || !modelInspectorSnapshot) {
      return { success: false, error: 'Unknown Model Inspector.' };
    }
    sendModelInspectorSnapshot();
    modelInspectorWindow.__markModelInspectorRendererReady?.();
    return { success: true };
  });

  ipcMain.handle('model-inspector-window-action', (event, action) => {
    if ((!isMainSender(event) && !isInspectorSender(event)) || !modelInspectorWindow || modelInspectorWindow.isDestroyed()) {
      return { success: false, error: 'Unknown Model Inspector.' };
    }
    if (action === 'focus') {
      if (modelInspectorWindow.isMinimized()) modelInspectorWindow.restore();
      modelInspectorWindow.show();
      modelInspectorWindow.focus();
    } else if (action === 'close') {
      modelInspectorWindow.close();
    } else if (action === 'toggle-always-on-top') {
      const isAlwaysOnTop = toggleModelInspectorAlwaysOnTop(modelInspectorWindow);
      updateModelInspectorSnapshot((current) => ({ ...current, isAlwaysOnTop }));
      return { success: true, isAlwaysOnTop };
    } else {
      return { success: false, error: 'Unsupported Model Inspector action.' };
    }
    return { success: true };
  });

  ipcMain.handle('model-inspector-navigate', (event, direction) => {
    if (!isInspectorSender(event) || !modelInspectorSnapshot || (direction !== 'previous' && direction !== 'next')) {
      return { success: false, error: 'Invalid Model Inspector navigation.' };
    }
    const index = modelInspectorSnapshot.items.findIndex((item) => item.location.id === modelInspectorSnapshot.selectedId);
    const safeIndex = index >= 0 ? index : 0;
    const nextIndex = direction === 'next'
      ? Math.min(modelInspectorSnapshot.items.length - 1, safeIndex + 1)
      : Math.max(0, safeIndex - 1);
    const selectedId = modelInspectorSnapshot.items[nextIndex]?.location.id;
    if (selectedId) updateModelInspectorSnapshot((current) => current.selectedId === selectedId ? current : { ...current, selectedId });
    return { success: true };
  });

  ipcMain.handle('model-inspector-select', (event, selectedId) => {
    if (!isInspectorSender(event) || !modelInspectorSnapshot || typeof selectedId !== 'string') {
      return { success: false, error: 'Invalid Model Inspector selection.' };
    }
    if (!modelInspectorSnapshot.items.some((item) => item.location.id === selectedId)) {
      return { success: false, error: 'This model is not in the Inspector collection.' };
    }
    updateModelInspectorSnapshot((current) => current.selectedId === selectedId ? current : { ...current, selectedId });
    return { success: true };
  });

  ipcMain.handle('model-inspector-set-follow-selection', (event, followSelection) => {
    if (!isInspectorSender(event) || !modelInspectorSnapshot) {
      return { success: false, error: 'Unknown Model Inspector.' };
    }
    updateModelInspectorSnapshot((current) => ({
      ...current,
      followSelection: Boolean(followSelection),
      selectedId: followSelection
        && modelInspectorMainSelectedId
        && current.items.some((item) => item.location.id === modelInspectorMainSelectedId)
          ? modelInspectorMainSelectedId
          : current.selectedId,
    }));
    return { success: true };
  });

  ipcMain.handle('model-inspector-update-item', (event, payload) => {
    if (!isInspectorSender(event) || !modelInspectorSnapshot || typeof payload?.locationId !== 'string') {
      return { success: false, error: 'Unauthorized Model Inspector item update.' };
    }
    const index = modelInspectorSnapshot.items.findIndex((item) => item.location.id === payload.locationId);
    const previous = modelInspectorSnapshot.items[index];
    if (index < 0 || !previous || payload?.item?.location?.id !== previous.location.id) {
      return { success: false, error: 'Unknown model location.' };
    }
    const incoming = payload.item;
    const nextLocation = {
      ...previous.location,
      fileMetadata: incoming.location.fileMetadata,
      sha256: /^[0-9a-f]{64}$/i.test(incoming.location.sha256 || '') ? incoming.location.sha256.toLowerCase() : previous.location.sha256,
      hashFingerprint: incoming.location.hashFingerprint,
      civitai: incoming.location.civitai,
    };
    const nextItem = { location: nextLocation, localMetadata: incoming.localMetadata };
    updateModelInspectorSnapshot((current) => {
      const items = [...current.items];
      items[index] = nextItem;
      return { ...current, items };
    });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('model-inspector-item-updated', nextItem);
    }
    return { success: true };
  });
}

// Setup IPC handlers for file operations
// Store allowed directory paths for security
const allowedDirectoryPaths = new Set();
const modelLibraryRootPaths = new Set();
const modelLibraryHashTasks = new Map();
let modelManagerState = null;
let modelManagerEnabled = false;
let modelManagerVaultWrites = Promise.resolve();
let modelManagerDurableJson = '';
const modelManagerCommands = new Map();
const modelRemoteTasks = new Map();
const removedModelLocationIds = new Set();
const modelStorage = createModelStorageController({
  getState: () => modelManagerState,
  getRoots: () => modelLibraryRootPaths,
  isBusy: () => modelRemoteTasks.size > 0,
  trashItem: (filePath) => shell.trashItem(filePath),
  confirm: async (plan) => {
    if (!modelManagerEnabled || !mainWindow || mainWindow.isDestroyed()) throw new Error('Models workspace is unavailable.');
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'warning', title: 'Move model files to Trash?',
      message: `Move ${plan.files.length} selected model file(s) to Trash?`,
      detail: `${plan.files.map((file) => `${file.path}\n${file.fingerprint.size.toLocaleString()} bytes · ${plan.remainingCopies.find((copy) => copy.path === file.path)?.count ?? 0} other copies remaining`).join('\n\n')}\n\nSelected file size: ${plan.totalBytes.toLocaleString()} bytes.\nImages in your Library will not be removed. Your notes, covers and examples will be kept. Free space may depend on emptying the Trash and filesystem compression or hardlinks.`,
      buttons: ['Cancel', 'Move to Trash'], defaultId: 0, cancelId: 0, noLink: true,
    });
    return result.response === 1 && modelManagerEnabled;
  },
  onRemoved: (ids) => {
    ids.forEach((id) => removedModelLocationIds.add(id));
    if (modelManagerState) modelManagerState = { ...modelManagerState, catalog: { ...modelManagerState.catalog, locations: modelManagerState.catalog.locations.filter((location) => !removedModelLocationIds.has(location.id)), managedModels: undefined } };
  },
});
const isPrimaryWindowSender = (event) => Boolean(mainWindow && event?.sender === mainWindow.webContents);
const isModelInspectorSender = (event) => Boolean(
  modelInspectorWindow && !modelInspectorWindow.isDestroyed() && event?.sender === modelInspectorWindow.webContents
);
const isModelLibraryRendererSender = (event) => isPrimaryWindowSender(event) || isModelInspectorSender(event);

const normalizeAllowedPath = (inputPath) => {
  if (!inputPath) return '';

  const resolvedPath = path.resolve(inputPath);
  const parsedPath = path.parse(resolvedPath);
  const normalizedPath = resolvedPath === parsedPath.root
    ? resolvedPath
    : resolvedPath.replace(/[\\/]+$/, '');

  return process.platform === 'win32'
    ? normalizedPath.toLowerCase()
    : normalizedPath;
};

const isSameOrChildPath = (candidatePath, allowedPath) => {
  if (!candidatePath || !allowedPath) return false;
  if (candidatePath === allowedPath) return true;

  const allowedPrefix = allowedPath.endsWith(path.sep)
    ? allowedPath
    : `${allowedPath}${path.sep}`;

  return candidatePath.startsWith(allowedPrefix);
};

const isPathAllowed = (filePath) => {
  if (allowedDirectoryPaths.size === 0 || !filePath) return false;
  const normalizedFilePath = normalizeAllowedPath(filePath);
  return Array.from(allowedDirectoryPaths).some((allowedPath) => isSameOrChildPath(normalizedFilePath, allowedPath));
};

const isReadPathAllowed = filePath => isPathAllowed(filePath);

const isModelLibraryPathAllowed = (filePath) => {
  return isModelLibraryPathWithinRoots(filePath, modelLibraryRootPaths);
};

async function scanModelLibrarySource(source) {
  const sourcePath = typeof source?.path === 'string' ? path.resolve(source.path) : '';
  const sourceId = typeof source?.id === 'string' ? source.id : '';
  if (!sourceId || !sourcePath || !isModelLibraryPathAllowed(sourcePath)) {
    return { sourceId, locations: [], error: 'This folder is not an approved model source.' };
  }
  const locations = [];
  const visit = async (directoryPath) => {
    const entries = await fs.readdir(directoryPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const entryPath = path.join(directoryPath, entry.name);
      if (entry.isDirectory()) {
        if (source.recursive !== false) await visit(entryPath);
        continue;
      }
      if (!entry.isFile() || path.extname(entry.name).toLowerCase() !== '.safetensors') continue;
      const stats = await fs.stat(entryPath);
      locations.push({ sourceId, relativePath: path.relative(sourcePath, entryPath), absolutePath: entryPath, fileName: entry.name, size: stats.size, createdAt: Number.isFinite(stats.birthtimeMs) ? stats.birthtimeMs : null, modifiedAt: Number.isFinite(stats.mtimeMs) ? stats.mtimeMs : null });
    }
  };
  try { await visit(sourcePath); return { sourceId, locations }; }
  catch (error) { return { sourceId, locations: [], error: error?.message || 'Unable to scan this model source.' }; }
}

function getModelSpecMetadata(rawMetadata) {
  const value = (key) => typeof rawMetadata[key] === 'string' ? rawMetadata[key].trim() : '';
  const triggerWords = value('modelspec.trigger_phrase').split(/[\n,]/).map((word) => word.trim()).filter(Boolean);
  const preview = value('modelspec.thumbnail');
  const embeddedPreview = /^data:image\/(png|jpe?g|webp);base64,/i.test(preview) && preview.length <= 2_800_000 ? preview : undefined;
  return {
    modelName: value('modelspec.title') || undefined,
    modelType: value('modelspec.type') || undefined,
    baseModel: value('modelspec.base_model') || undefined,
    architecture: value('modelspec.architecture') || undefined,
    description: value('modelspec.description') || undefined,
    triggerWords: triggerWords.length ? triggerWords : undefined,
    raw: rawMetadata,
    embeddedPreview,
  };
}

async function readModelLibrarySafetensorsMetadata(filePath) {
  if (!isModelLibraryPathAllowed(filePath)) throw new Error('This file is not in an approved model source.');
  const handle = await fs.open(filePath, 'r');
  try {
    const prefix = Buffer.alloc(8);
    const { bytesRead } = await handle.read(prefix, 0, 8, 0);
    if (bytesRead !== 8) throw new Error('Invalid safetensors file header.');
    const headerLength = Number(prefix.readBigUInt64LE(0));
    if (!Number.isSafeInteger(headerLength) || headerLength < 2 || headerLength > 16 * 1024 * 1024) throw new Error('Safetensors header is invalid or too large.');
    const header = Buffer.alloc(headerLength);
    const headerRead = await handle.read(header, 0, headerLength, 8);
    if (headerRead.bytesRead !== headerLength) throw new Error('Safetensors header is truncated.');
    const parsed = JSON.parse(header.toString('utf8'));
    const source = parsed?.__metadata__;
    const raw = {};
    if (source && typeof source === 'object') {
      for (const [key, value] of Object.entries(source)) if (typeof value === 'string') raw[key] = value;
    }
    return getModelSpecMetadata(raw);
  } finally { await handle.close(); }
}

async function hashModelLibraryFile(filePath, requestId, sender) {
  if (!isModelLibraryPathAllowed(filePath)) throw new Error('This file is not in an approved model source.');
  const before = await fs.stat(filePath);
  const handle = await fs.open(filePath, 'r');
  const task = { cancelled: false };
  modelLibraryHashTasks.set(requestId, task);
  const hash = crypto.createHash('sha256');
  const buffer = Buffer.alloc(4 * 1024 * 1024);
  let position = 0;
  try {
    while (position < before.size) {
      if (task.cancelled) return { cancelled: true };
      const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, before.size - position), position);
      if (!bytesRead) throw new Error('Model file changed while it was being hashed.');
      hash.update(buffer.subarray(0, bytesRead));
      position += bytesRead;
      const hashProgress = { requestId, bytesProcessed: position, totalBytes: before.size };
      sender.send('model-library-hash-progress', hashProgress);
      if (modelInspectorWindow && !modelInspectorWindow.isDestroyed() && modelInspectorWindow.webContents !== sender) modelInspectorWindow.webContents.send('model-library-hash-progress', hashProgress);
    }
  } finally {
    modelLibraryHashTasks.delete(requestId);
    await handle.close();
  }
  const after = await fs.stat(filePath);
  if (after.size !== before.size || after.mtimeMs !== before.mtimeMs) throw new Error('Model file changed while it was being hashed.');
  return { sha256: hash.digest('hex'), size: before.size, modifiedAt: Number.isFinite(before.mtimeMs) ? before.mtimeMs : null };
}
const findAllowedDirectoryRoot = (filePath) => {
  if (!filePath) return null;
  const normalizedFilePath = normalizeAllowedPath(filePath);
  return Array.from(allowedDirectoryPaths)
    .filter((allowedPath) => isSameOrChildPath(normalizedFilePath, allowedPath))
    .sort((left, right) => right.length - left.length)[0] ?? null;
};

const stableFileUserDataContext = ({ legacyImageId, sourcePath = null, destinationPath = null, copyUserData = false } = {}) => {
  if (typeof legacyImageId !== 'string' || !legacyImageId.trim()) return null;
  const stableStatus = stableIdentityUserDataService?.getStatus?.();
  return {
    legacyImageId,
    copyUserData,
    ...(stableStatus?.authority === 'sqlite' && sourcePath
      ? { sourceRootPath: findAllowedDirectoryRoot(sourcePath) }
      : {}),
    ...(stableStatus?.authority === 'sqlite' && destinationPath
      ? { destinationRootPath: findAllowedDirectoryRoot(destinationPath) }
      : {}),
  };
};

// Symlink-aware containment check for write operations (e.g. creating a folder).
// isPathAllowed compares textual paths, which is correct for reads but has two
// blind spots when writing: a symlinked subfolder inside the library can point
// OUTSIDE it, and an indexed root can itself be a symlink/alias (common on macOS,
// or when the library lives on an external disk) whose real target is not in the
// textual allowlist. Resolving both sides and comparing the *real* paths handles
// both: it permits a legitimately symlinked root while still rejecting a symlink
// that escapes the library's real tree. Falls back to the textual check if a
// realpath cannot be resolved.
const isResolvedPathWithinAllowed = async (candidatePath) => {
  if (allowedDirectoryPaths.size === 0 || !candidatePath) return false;

  let realCandidate;
  try {
    realCandidate = await fs.realpath(candidatePath);
  } catch {
    return isPathAllowed(candidatePath);
  }
  const normalizedCandidate = normalizeAllowedPath(realCandidate);

  for (const allowedPath of allowedDirectoryPaths) {
    let realAllowed = allowedPath;
    try {
      realAllowed = await fs.realpath(allowedPath);
    } catch {
      // Allowed root no longer resolvable; skip it.
      continue;
    }
    if (isSameOrChildPath(normalizedCandidate, normalizeAllowedPath(realAllowed))) {
      return true;
    }
  }
  return false;
};

// Helper function for recursive file search
async function mapWithConcurrency(items, concurrency, mapper) {
  const results = [];
  let index = 0;

  const worker = async () => {
    while (index < items.length) {
      const currentIndex = index++;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  };

  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

async function statMediaEntries(directory, entries, baseDirectory) {
  const mediaEntries = entries.filter((entry) => {
    if (!entry.isFile()) {
      return false;
    }
    return isSupportedMediaFileName(entry.name);
  });

  const fileRecords = await mapWithConcurrency(mediaEntries, FILE_STAT_CONCURRENCY, async (entry) => {
    const lowerName = entry.name.toLowerCase();
    const fullPath = path.join(directory, entry.name);
    const stats = await fs.stat(fullPath);
    const birthtimeMs = normalizeBirthtimeMs(stats.birthtimeMs);
    return {
      name: path.relative(baseDirectory, fullPath).replace(/\\/g, '/'),
      lastModified: resolveFileSortDate(birthtimeMs, stats.mtimeMs),
      contentModifiedMs: stats.mtimeMs,
      size: stats.size,
      type: getMimeTypeFromName(lowerName),
      birthtimeMs,
    };
  });

  return fileRecords.filter(Boolean);
}

const IGNORED_SCAN_DIRECTORY_NAMES = new Set([
  'thumbnails',
  '.thumbnails',
  '.cache',
  'node_modules',
  '.git',
]);

function shouldIgnoreScanDirectory(fullPath, baseDirectory) {
  const relativePath = path.relative(baseDirectory, fullPath).replace(/\\/g, '/');
  if (!relativePath || relativePath === '.') {
    return false;
  }

  const segments = relativePath.split('/').filter(Boolean);
  return segments.some((segment) => IGNORED_SCAN_DIRECTORY_NAMES.has(segment.toLowerCase()));
}

async function getFilesRecursively(directory, baseDirectory) {
  const files = [];
  const directoriesToVisit = [directory];
  const start = Date.now();
  let directoriesVisited = 0;
  let directoriesSkipped = 0;
  let complete = true;

  while (directoriesToVisit.length > 0) {
    const currentDirectory = directoriesToVisit.pop();
    if (!currentDirectory) {
      continue;
    }

    if (shouldIgnoreScanDirectory(currentDirectory, baseDirectory)) {
      directoriesSkipped += 1;
      continue;
    }
    directoriesVisited += 1;

    try {
      const entries = await fs.readdir(currentDirectory, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const nextDirectory = path.join(currentDirectory, entry.name);
          if (!shouldIgnoreScanDirectory(nextDirectory, baseDirectory)) {
            directoriesToVisit.push(nextDirectory);
          }
        }
      }

      const fileRecords = await statMediaEntries(currentDirectory, entries, baseDirectory);
      files.push(...fileRecords);
    } catch (error) {
      // Ignore errors from directories we can't read, e.g. permissions
      complete = false;
      console.warn(`Could not read directory ${currentDirectory}: ${error.message}`);
    }
  }

  logMainPerf('list-directory-files:recursive-walk', {
    baseDirectory,
    directoriesVisited,
    directoriesSkipped,
    files: files.length,
    durationMs: elapsedMs(start),
  });
  return { files, complete };
}

function setupFileOperationHandlers() {
  const approvedWriteRoots = new Set();
  const activeFingerprintRequests = new Map();
  const fingerprintRequestKey = (senderId, requestId) => `${senderId}:${requestId}`;
  const cancelFingerprintRequest = (senderId, requestId) => {
    if (typeof requestId !== 'string' || !requestId) return;
    activeFingerprintRequests.get(fingerprintRequestKey(senderId, requestId))?.abort();
  };
  const registerApprovedWriteRoot = (targetPath) => {
    if (!targetPath) return;
    const normalizedTarget = normalizeAllowedPath(targetPath);
    if (normalizedTarget) {
      approvedWriteRoots.add(normalizedTarget);
    }
  };
  const registerApprovedWriteFilePath = (filePath) => {
    if (!filePath) return;
    registerApprovedWriteRoot(path.dirname(filePath));
  };
  const isApprovedWritePath = (filePath) => {
    if (approvedWriteRoots.size === 0 || !filePath) return false;
    const normalizedFilePath = normalizeAllowedPath(filePath);
    return Array.from(approvedWriteRoots).some(allowedPath => isSameOrChildPath(normalizedFilePath, allowedPath));
  };
  const userDataPath = path.normalize(app.getPath('userData'));
  const isInternalPath = (filePath) => {
    if (!filePath) return false;
    const normalized = path.normalize(filePath);
    return normalized === userDataPath || normalized.startsWith(userDataPath + path.sep);
  };
  const isAllowedOrInternal = (filePath) => isPathAllowed(filePath) || isInternalPath(filePath);
  const isRenameTargetAllowed = (oldPath, newPath) => {
    if (isAllowedOrInternal(newPath)) {
      return true;
    }

    if (!isPathAllowed(oldPath) || !newPath) {
      return false;
    }

    const normalizedOldPath = normalizeAllowedPath(oldPath);
    const normalizedNewPath = normalizeAllowedPath(newPath);
    return path.dirname(normalizedOldPath) === path.dirname(normalizedNewPath);
  };
  const normalizeNameKey = (name) => name.toLowerCase();
  const SMART_LIBRARY_CACHE_KINDS = new Set(['clusters', 'autotags']);
  const getSmartLibraryCachePath = async (cacheId, kind) => {
    const safeCacheId = String(cacheId || '').replace(/[^a-zA-Z0-9-_]/g, '_');
    const safeKind = String(kind || '');
    if (!safeCacheId || !SMART_LIBRARY_CACHE_KINDS.has(safeKind)) {
      throw new Error('Invalid smart library cache key.');
    }

    const cacheDir = path.join(app.getPath('userData'), 'smart-library-cache');
    await fs.mkdir(cacheDir, { recursive: true });
    return path.join(cacheDir, `${safeCacheId}-${safeKind}.json`);
  };
  const getUniqueName = (name, usedNames) => {
    const parsed = path.parse(name);
    let candidate = name;
    let counter = 2;
    while (usedNames.has(normalizeNameKey(candidate))) {
      candidate = `${parsed.name} (${counter})${parsed.ext}`;
      counter += 1;
    }
    usedNames.add(normalizeNameKey(candidate));
    return candidate;
  };
  const getUniqueDestinationPath = async (destDir, baseName, usedNames) => {
    const parsed = path.parse(baseName);
    let candidate = baseName;
    let counter = 2;

    while (true) {
      const candidateKey = normalizeNameKey(candidate);
      const candidatePath = path.resolve(destDir, candidate);

      if (!usedNames.has(candidateKey)) {
        try {
          await fs.access(candidatePath);
        } catch {
          usedNames.add(candidateKey);
          return { candidate, candidatePath };
        }
      }

      candidate = `${parsed.name} (${counter})${parsed.ext}`;
      counter += 1;
    }
  };

  const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const METADATA_REWRITE_SUPPORTED_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif']);
  const PNG_METADATA_CHUNKS = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME']);
  const WEBP_METADATA_CHUNKS = new Set(['EXIF', 'XMP ']);
  const WEBP_VP8X_EXIF_FLAG = 0x08;
  const WEBP_VP8X_XMP_FLAG = 0x04;
  const activeCanceledExportIds = new Set();

  const createCrc32Table = () => {
    const table = new Uint32Array(256);
    for (let index = 0; index < 256; index += 1) {
      let value = index;
      for (let bit = 0; bit < 8; bit += 1) {
        value = (value & 1) !== 0 ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
      }
      table[index] = value >>> 0;
    }
    return table;
  };

  const CRC32_TABLE = createCrc32Table();

  const computeCrc32 = (buffer) => {
    let crc = 0xffffffff;
    for (const byte of buffer) {
      crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  };

  const createPngChunk = (type, data) => {
    const typeBuffer = Buffer.from(type, 'ascii');
    const dataBuffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const lengthBuffer = Buffer.alloc(4);
    lengthBuffer.writeUInt32BE(dataBuffer.length, 0);
    const crcBuffer = Buffer.alloc(4);
    crcBuffer.writeUInt32BE(computeCrc32(Buffer.concat([typeBuffer, dataBuffer])), 0);
    return Buffer.concat([lengthBuffer, typeBuffer, dataBuffer, crcBuffer]);
  };

  const createPngTextChunk = (keyword, text) => {
    const keywordBuffer = Buffer.from(keyword, 'utf8');
    const textBuffer = Buffer.from(text, 'utf8');
    return createPngChunk('tEXt', Buffer.concat([keywordBuffer, Buffer.from([0]), textBuffer]));
  };

  const createPngInternationalTextChunk = (keyword, text) => {
    const keywordBuffer = Buffer.from(keyword, 'utf8');
    const textBuffer = Buffer.from(text, 'utf8');
    return createPngChunk(
      'iTXt',
      Buffer.concat([
        keywordBuffer,
        Buffer.from([0, 0, 0, 0, 0]),
        textBuffer,
      ]),
    );
  };

  const appendChunksToPng = (pngBuffer, chunks) => {
    if (!Buffer.isBuffer(pngBuffer) || pngBuffer.length < PNG_SIGNATURE.length + 12) {
      throw new Error('Invalid PNG buffer.');
    }

    if (!pngBuffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
      throw new Error('PNG signature missing.');
    }

    let offset = PNG_SIGNATURE.length;
    while (offset + 12 <= pngBuffer.length) {
      const chunkLength = pngBuffer.readUInt32BE(offset);
      const chunkType = pngBuffer.subarray(offset + 4, offset + 8).toString('ascii');
      const chunkTotalLength = chunkLength + 12;
      if (offset + chunkTotalLength > pngBuffer.length) {
        break;
      }

      if (chunkType === 'IEND') {
        return Buffer.concat([
          pngBuffer.subarray(0, offset),
          ...chunks,
          pngBuffer.subarray(offset),
        ]);
      }

      offset += chunkTotalLength;
    }

    throw new Error('PNG IEND chunk not found.');
  };

  const stripMetadataFromPngBuffer = (pngBuffer) => {
    if (!Buffer.isBuffer(pngBuffer) || pngBuffer.length < PNG_SIGNATURE.length + 12) {
      throw new Error('Invalid PNG buffer.');
    }

    if (!pngBuffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
      throw new Error('PNG signature missing.');
    }

    const outputChunks = [PNG_SIGNATURE];
    let offset = PNG_SIGNATURE.length;

    while (offset + 12 <= pngBuffer.length) {
      const chunkLength = pngBuffer.readUInt32BE(offset);
      const chunkTotalLength = chunkLength + 12;
      if (offset + chunkTotalLength > pngBuffer.length) {
        throw new Error('Corrupted PNG chunk layout.');
      }

      const chunkType = pngBuffer.subarray(offset + 4, offset + 8).toString('ascii');
      const chunkBuffer = pngBuffer.subarray(offset, offset + chunkTotalLength);

      if (!PNG_METADATA_CHUNKS.has(chunkType)) {
        outputChunks.push(chunkBuffer);
      }

      offset += chunkTotalLength;

      if (chunkType === 'IEND') {
        return Buffer.concat(outputChunks);
      }
    }

    throw new Error('PNG IEND chunk not found.');
  };

  const isJpegMarkerStandalone = (marker) => marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);

  const shouldKeepJpegAppSegment = (marker, segmentData) => {
    if (marker === 0xe0) {
      return (
        segmentData.subarray(0, 5).equals(Buffer.from('JFIF\0', 'binary')) ||
        segmentData.subarray(0, 5).equals(Buffer.from('JFXX\0', 'binary'))
      );
    }

    if (marker === 0xe2) {
      return segmentData.subarray(0, 12).equals(Buffer.from('ICC_PROFILE\0', 'binary'));
    }

    if (marker === 0xee) {
      return segmentData.subarray(0, 5).equals(Buffer.from('Adobe', 'binary'));
    }

    return false;
  };

  const stripMetadataFromJpegBuffer = (jpegBuffer) => {
    if (!Buffer.isBuffer(jpegBuffer) || jpegBuffer.length < 4) {
      throw new Error('Invalid JPEG buffer.');
    }

    if (jpegBuffer[0] !== 0xff || jpegBuffer[1] !== 0xd8) {
      throw new Error('JPEG SOI marker missing.');
    }

    const outputChunks = [jpegBuffer.subarray(0, 2)];
    let offset = 2;

    while (offset < jpegBuffer.length) {
      if (jpegBuffer[offset] !== 0xff) {
        outputChunks.push(jpegBuffer.subarray(offset));
        break;
      }

      let markerOffset = offset + 1;
      while (markerOffset < jpegBuffer.length && jpegBuffer[markerOffset] === 0xff) {
        markerOffset += 1;
      }

      if (markerOffset >= jpegBuffer.length) {
        break;
      }

      const marker = jpegBuffer[markerOffset];
      const segmentStart = markerOffset - 1;

      if (marker === 0xd9) {
        outputChunks.push(jpegBuffer.subarray(segmentStart, markerOffset + 1));
        break;
      }

      if (marker === 0xda) {
        outputChunks.push(jpegBuffer.subarray(segmentStart));
        break;
      }

      if (isJpegMarkerStandalone(marker)) {
        outputChunks.push(jpegBuffer.subarray(segmentStart, markerOffset + 1));
        offset = markerOffset + 1;
        continue;
      }

      if (markerOffset + 2 >= jpegBuffer.length) {
        throw new Error('Corrupted JPEG segment length.');
      }

      const segmentLength = jpegBuffer.readUInt16BE(markerOffset + 1);
      const segmentEnd = markerOffset + 1 + segmentLength;
      if (segmentLength < 2 || segmentEnd > jpegBuffer.length) {
        throw new Error('Corrupted JPEG segment bounds.');
      }

      const fullSegment = jpegBuffer.subarray(segmentStart, segmentEnd);
      const segmentData = jpegBuffer.subarray(markerOffset + 3, segmentEnd);
      const isAppMarker = marker >= 0xe0 && marker <= 0xef;
      const shouldDrop =
        marker === 0xfe ||
        (isAppMarker && !shouldKeepJpegAppSegment(marker, segmentData));

      if (!shouldDrop) {
        outputChunks.push(fullSegment);
      }

      offset = segmentEnd;
    }

    return Buffer.concat(outputChunks);
  };

  const createRiffChunk = (type, data) => {
    const typeBuffer = Buffer.from(type, 'ascii');
    const dataBuffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const header = Buffer.alloc(8);
    typeBuffer.copy(header, 0);
    header.writeUInt32LE(dataBuffer.length, 4);
    const padding = dataBuffer.length % 2 === 1 ? Buffer.from([0]) : Buffer.alloc(0);
    return Buffer.concat([header, dataBuffer, padding]);
  };

  const stripMetadataFromWebpBuffer = (webpBuffer) => {
    if (!Buffer.isBuffer(webpBuffer) || webpBuffer.length < 12) {
      throw new Error('Invalid WebP buffer.');
    }

    if (webpBuffer.subarray(0, 4).toString('ascii') !== 'RIFF' || webpBuffer.subarray(8, 12).toString('ascii') !== 'WEBP') {
      throw new Error('WEBP RIFF header missing.');
    }

    const outputChunks = [];
    let offset = 12;

    while (offset + 8 <= webpBuffer.length) {
      const chunkType = webpBuffer.subarray(offset, offset + 4).toString('ascii');
      const chunkSize = webpBuffer.readUInt32LE(offset + 4);
      const paddedChunkSize = chunkSize + (chunkSize % 2);
      const chunkEnd = offset + 8 + paddedChunkSize;

      if (chunkEnd > webpBuffer.length) {
        throw new Error('Corrupted WebP chunk bounds.');
      }

      if (!WEBP_METADATA_CHUNKS.has(chunkType)) {
        if (chunkType === 'VP8X' && chunkSize >= 10) {
          const vp8xData = Buffer.from(webpBuffer.subarray(offset + 8, offset + 8 + chunkSize));
          vp8xData[0] &= ~(WEBP_VP8X_EXIF_FLAG | WEBP_VP8X_XMP_FLAG);
          outputChunks.push(createRiffChunk('VP8X', vp8xData));
        } else {
          outputChunks.push(webpBuffer.subarray(offset, chunkEnd));
        }
      }

      offset = chunkEnd;
    }

    const body = Buffer.concat(outputChunks);
    const header = Buffer.alloc(12);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(body.length + 4, 4);
    header.write('WEBP', 8, 'ascii');
    return Buffer.concat([header, body]);
  };

  const stripMetadataFromImageBuffer = (buffer, sourceExtension) => {
    if (sourceExtension === '.png') {
      return stripMetadataFromPngBuffer(buffer);
    }

    if (sourceExtension === '.jpg' || sourceExtension === '.jpeg') {
      return stripMetadataFromJpegBuffer(buffer);
    }

    if (sourceExtension === '.webp') {
      return stripMetadataFromWebpBuffer(buffer);
    }

    if (sourceExtension === '.avif') {
      return Buffer.from(stripAvifMetadata(buffer));
    }

    throw new Error('This file format can only be exported with metadata preserved.');
  };

  const toLoraPayload = (loras) => {
    if (!Array.isArray(loras)) {
      return [];
    }

    return loras
      .map((entry) => {
        if (typeof entry === 'string') {
          const name = entry.trim();
          return name ? { name } : null;
        }

        if (!entry || typeof entry !== 'object') {
          return null;
        }

        const name = typeof entry.name === 'string' && entry.name.trim()
          ? entry.name.trim()
          : (typeof entry.model_name === 'string' ? entry.model_name.trim() : '');
        if (!name) {
          return null;
        }

        const weight = Number.isFinite(entry.weight)
          ? entry.weight
          : Number.isFinite(entry.model_weight)
            ? entry.model_weight
            : undefined;

        return weight !== undefined ? { name, weight } : { name };
      })
      .filter(Boolean);
  };

  const formatMetadataForA1111Compat = (metadata) => {
    if (!metadata || typeof metadata.prompt !== 'string' || !metadata.prompt.trim()) {
      throw new Error('Prompt is required to generate A1111-compatible metadata.');
    }

    const lines = [metadata.prompt.trim()];
    if (typeof metadata.negativePrompt === 'string' && metadata.negativePrompt.trim()) {
      lines.push(`Negative prompt: ${metadata.negativePrompt.trim()}`);
    }

    const params = [];
    if (Number.isFinite(metadata.steps)) {
      params.push(`Steps: ${metadata.steps}`);
    }

    const sampler = metadata.sampler || metadata.scheduler;
    if (typeof sampler === 'string' && sampler.trim()) {
      params.push(`Sampler: ${sampler.trim()}`);
    }

    if (Number.isFinite(metadata.cfg_scale)) {
      params.push(`CFG scale: ${metadata.cfg_scale}`);
    }

    if (Number.isFinite(metadata.seed)) {
      params.push(`Seed: ${metadata.seed}`);
    }

    if (Number.isFinite(metadata.width) && Number.isFinite(metadata.height) && metadata.width > 0 && metadata.height > 0) {
      params.push(`Size: ${metadata.width}x${metadata.height}`);
    }

    if (typeof metadata.model === 'string' && metadata.model.trim()) {
      params.push(`Model: ${metadata.model.trim()}`);
    }

    if (params.length > 0) {
      lines.push(params.join(', '));
    }

    return lines.join('\n');
  };

  const buildMetaHubExportPayload = (metadata) => ({
    generator: 'Image MetaHub',
    source_generator: typeof metadata?.generator === 'string' ? metadata.generator : null,
    exported_at: new Date().toISOString(),
    prompt: typeof metadata?.prompt === 'string' ? metadata.prompt : '',
    negativePrompt: typeof metadata?.negativePrompt === 'string' ? metadata.negativePrompt : '',
    seed: Number.isFinite(metadata?.seed) ? metadata.seed : undefined,
    steps: Number.isFinite(metadata?.steps) ? metadata.steps : undefined,
    cfg: Number.isFinite(metadata?.cfg_scale) ? metadata.cfg_scale : undefined,
    sampler_name: typeof metadata?.sampler === 'string' ? metadata.sampler : '',
    scheduler: typeof metadata?.scheduler === 'string' ? metadata.scheduler : '',
    model: typeof metadata?.model === 'string' ? metadata.model : '',
    width: Number.isFinite(metadata?.width) ? metadata.width : 0,
    height: Number.isFinite(metadata?.height) ? metadata.height : 0,
    loras: toLoraPayload(metadata?.loras),
    imh_pro: {
      notes: typeof metadata?.notes === 'string' ? metadata.notes : '',
      user_tags: Array.isArray(metadata?.tags) ? metadata.tags.join(', ') : '',
    },
  });

  const buildPngExportBuffer = (pngBuffer, metadataPolicy, effectiveMetadata) => {
    if (metadataPolicy === 'strip') {
      return pngBuffer;
    }

    if (metadataPolicy !== 'metahub_standard') {
      throw new Error(`Unsupported metadata export policy: ${metadataPolicy}`);
    }

    if (!effectiveMetadata) {
      throw new Error('Edited metadata is required for MetaHub export.');
    }

    const metaHubPayload = buildMetaHubExportPayload(effectiveMetadata);
    const parametersText = formatMetadataForA1111Compat(effectiveMetadata);
    return appendChunksToPng(pngBuffer, [
      createPngTextChunk('parameters', parametersText),
      createPngInternationalTextChunk('imagemetahub_data', JSON.stringify(metaHubPayload)),
    ]);
  };

  const createExportArtifact = async ({ sourcePath, relativePath, metadataPolicy = 'preserve', targetFormat = 'original', effectiveMetadata }) => {
    if (metadataPolicy === 'preserve') {
      const buffer = await fs.readFile(sourcePath);
      return {
        buffer,
        fileName: path.basename(relativePath),
      };
    }

    const sourceExtension = path.extname(relativePath).toLowerCase();
    if (!METADATA_REWRITE_SUPPORTED_EXTENSIONS.has(sourceExtension)) {
      throw new Error('This file format can only be exported with metadata preserved.');
    }

    // AVIF cannot be re-encoded to another format in the main process (nativeImage
    // has no AVIF decoder), so a strip export of an AVIF always strips in place and
    // stays AVIF rather than falling through to the nativeImage conversion path.
    if (metadataPolicy === 'strip' && (targetFormat === 'original' || sourceExtension === '.avif')) {
      const sourceBuffer = await fs.readFile(sourcePath);
      return {
        buffer: stripMetadataFromImageBuffer(sourceBuffer, sourceExtension),
        fileName: path.basename(relativePath),
      };
    }

    if (metadataPolicy === 'metahub_standard' && sourceExtension === '.avif') {
      if (!effectiveMetadata) {
        throw new Error('Edited metadata is required for MetaHub export.');
      }
      const sourceBuffer = await fs.readFile(sourcePath);
      const extension = buildImageMetaHubAvifExtension(effectiveMetadata);
      return {
        buffer: Buffer.from(rewriteAvifMetadata(sourceBuffer, { extension })),
        fileName: `${path.parse(relativePath).name}.avif`,
      };
    }

    const image = nativeImage.createFromPath(sourcePath);
    if (image.isEmpty()) {
      throw new Error('Failed to decode source image for metadata export.');
    }

    const pngBuffer = image.toPNG();
    const exportedBuffer = buildPngExportBuffer(pngBuffer, metadataPolicy, effectiveMetadata);
    const targetExtension = targetFormat === 'original' && sourceExtension === '.png' ? '.png' : '.png';
    const fileName = `${path.parse(relativePath).name}${targetExtension}`;

    return {
      buffer: exportedBuffer,
      fileName,
    };
  };

  // --- Settings IPC ---
  ipcMain.handle('get-settings', async () => {
    const settings = await readSettings();
    return settings;
  });

  ipcMain.handle('save-settings', async (event, newSettings, options) => {
    try {
      const { language, theme, ...otherSettings } = newSettings ?? {};
      // General saves also come from startup and other windows with stale defaults.
      // Language and theme change only through their explicit preference actions.
      const settings = await queueSettingsUpdate((currentSettings) => options?.languageOnly === true
        ? { ...currentSettings, language: normalizeLanguage(language) }
        : options?.themeOnly === true
          ? { ...currentSettings, theme: typeof theme === 'string' ? theme : currentSettings.theme ?? 'system' }
          : mergeSettingsUpdate(currentSettings, otherSettings));
      applyAppLanguage(settings);
      // Every window persists its *whole* settings state, so a window holding a
      // stale copy would revert another window's newer values on the next write.
      // Tell the other windows to rehydrate so none of them can go stale.
      broadcastSettingsUpdated(event.sender);
      return { success: true };
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to save settings.' };
    }
  });

  ipcMain.handle('mark-changelog-viewed', async (event, version) => {
    try {
      const versionToPersist = typeof version === 'string' && version.trim().length > 0
        ? version.trim()
        : app.getVersion();

      await queueSettingsUpdate((currentSettings) => ({
        ...currentSettings,
        lastViewedVersion: versionToPersist,
      }));
      // `lastViewedVersion` is part of the renderer settings store, so the other
      // windows have to pick it up or they would write the old value back.
      broadcastSettingsUpdated(event.sender);

      return { success: true };
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to mark changelog as viewed.' };
    }
  });

  ipcMain.handle('launch-generator', async (event, payload) => {
    try {
      await settingsWriteQueue;
      const settings = await readSettings();
      const configuredCommand = normalizeLauncherCommand(settings?.generatorLaunchCommand);
      const configuredWorkingDirectory = normalizeLauncherWorkingDirectory(settings?.generatorLaunchWorkingDirectory);

      if (!configuredCommand) {
        return { success: false, error: 'No launch command configured. Add one in Settings > Integrations.' };
      }

      const requestedCommand = normalizeLauncherCommand(typeof payload === 'string' ? payload : payload?.command);
      const requestedWorkingDirectory = normalizeLauncherWorkingDirectory(
        typeof payload === 'string' ? '' : payload?.workingDirectory
      );

      if (requestedCommand && requestedCommand !== configuredCommand) {
        return { success: false, error: 'Launch request rejected: command must match the saved integration setting.' };
      }

      if (
        requestedWorkingDirectory &&
        configuredWorkingDirectory &&
        requestedWorkingDirectory !== configuredWorkingDirectory
      ) {
        return {
          success: false,
          error: 'Launch request rejected: working directory must match the saved integration setting.',
        };
      }

      if (requestedWorkingDirectory && !configuredWorkingDirectory) {
        return {
          success: false,
          error: 'Launch request rejected: working directory must be saved in Settings before launch.',
        };
      }

      const result = await launchGeneratorCommand({
        command: configuredCommand,
        workingDirectory: configuredWorkingDirectory,
      });
      return { success: true, ...result };
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to launch generator.' };
    }
  });

  ipcMain.handle('open-external-url', async (event, url) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Only http and https URLs are supported.');
      }

      await shell.openExternal(parsed.toString());
      return { success: true };
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to open external URL.' };
    }
  });

  // On-demand Civitai lookup for a model/LoRA reference, keyed by hash or by
  // Civitai model version id. This is the ONLY outbound network request the app
  // makes for this feature, and it fires only when the user clicks a model/LoRA
  // in the image modal — never during indexing. Routing it through the main
  // process avoids CORS and keeps it auditable/local-first.
  ipcMain.handle('civitai-lookup', async (event, query) => {
    try {
      const hash = typeof query?.hash === 'string' ? query.hash.trim() : '';
      const versionId = typeof query?.versionId === 'number' ? query.versionId : null;

      let endpoint;
      if (hash && /^[0-9a-f]{8,64}$/i.test(hash)) {
        endpoint = `https://civitai.com/api/v1/model-versions/by-hash/${encodeURIComponent(hash)}`;
      } else if (versionId && Number.isFinite(versionId)) {
        endpoint = `https://civitai.com/api/v1/model-versions/${encodeURIComponent(String(versionId))}`;
      } else {
        return { status: 'notFound' };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      let response;
      try {
        response = await fetch(endpoint, { signal: controller.signal, headers: { Accept: 'application/json' } });
      } finally {
        clearTimeout(timeout);
      }

      if (response.status === 404) {
        return { status: 'notFound' };
      }
      // Rate limit / server hiccups / anything non-OK: transient, do not cache.
      if (!response.ok) {
        return { status: 'unavailable' };
      }

      const data = await response.json();
      const modelId = data?.modelId;
      const resolvedVersionId = data?.id;
      if (typeof modelId !== 'number' || typeof resolvedVersionId !== 'number') {
        return { status: 'notFound' };
      }
      return { status: 'found', modelId, versionId: resolvedVersionId };
    } catch (error) {
      // Network failure / abort — transient, let the renderer offer a retry.
      return { status: 'unavailable' };
    }
  });

  // Explicit model-library enrichment. This is never called by indexing or
  // ordinary browsing; users must choose Fetch Info from Civitai.
  ipcMain.handle('model-library-fetch-civitai', async (event, hash) => {
    if (!isModelLibraryRendererSender(event) || typeof hash !== 'string' || !/^[0-9a-f]{64}$/i.test(hash)) {
      return { status: 'notFound' };
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(`https://civitai.com/api/v1/model-versions/by-hash/${encodeURIComponent(hash)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (response.status === 404) return { status: 'notFound' };
      if (!response.ok) return { status: 'unavailable' };
      const data = await response.json();
      if (typeof data?.modelId !== 'number' || typeof data?.id !== 'number') return { status: 'notFound' };
      const image = Array.isArray(data.images) ? data.images.find((item) => typeof item?.url === 'string') : null;
      let coverImage;
      if (image?.url) {
        try {
          const imageUrl = new URL(image.url);
          if (imageUrl.protocol === 'https:' && (imageUrl.hostname === 'civitai.com' || imageUrl.hostname.endsWith('.civitai.com'))) {
            const imageResponse = await fetch(imageUrl, { signal: controller.signal });
            const contentLength = Number(imageResponse.headers.get('content-length'));
            const contentType = imageResponse.headers.get('content-type') || '';
            if (imageResponse.ok && /^image\/(png|jpe?g|webp)$/i.test(contentType.split(';')[0]) && (!Number.isFinite(contentLength) || contentLength <= 2 * 1024 * 1024)) {
              const bytes = Buffer.from(await imageResponse.arrayBuffer());
              if (bytes.length <= 2 * 1024 * 1024) coverImage = `data:${contentType.split(';')[0]};base64,${bytes.toString('base64')}`;
            }
          }
        } catch {
          // A cover is optional; preserve the metadata if image retrieval fails.
        }
      }
      return {
        status: 'found',
        metadata: {
          modelId: data.modelId,
          versionId: data.id,
          modelName: typeof data?.model?.name === 'string' ? data.model.name : '',
          versionName: typeof data.name === 'string' ? data.name : '',
          modelType: typeof data?.model?.type === 'string' ? data.model.type : undefined,
          baseModel: typeof data.baseModel === 'string' ? data.baseModel : undefined,
          description: typeof data.description === 'string' ? data.description : (typeof data?.model?.description === 'string' ? data.model.description : undefined),
          trainedWords: Array.isArray(data.trainedWords) ? data.trainedWords.filter((word) => typeof word === 'string').slice(0, 100) : [],
          url: `https://civitai.com/models/${data.modelId}?modelVersionId=${data.id}`,
          coverImage,
          fetchedAt: Date.now(),
          publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : undefined,
          createdAt: typeof data.createdAt === 'string' ? data.createdAt : undefined,
          binding: 'hash',
        },
      };
    } catch {
      return { status: 'unavailable' };
    } finally {
      clearTimeout(timeout);
    }
  });

  ipcMain.handle('open-path', async (event, filePath) => {
    try {
      if (!filePath) {
        return { success: false, error: 'No path provided.' };
      }

      const normalizedFilePath = path.resolve(filePath);
      if (!isPathAllowed(normalizedFilePath)) {
        console.error('SECURITY VIOLATION: Attempted to open path outside of allowed directories.');
        console.error('  [open-path] Requested path:', filePath);
        console.error('  [open-path] Normalized path:', normalizedFilePath);
        console.error('  [open-path] Allowed directories:', Array.from(allowedDirectoryPaths));
        return { success: false, error: 'Access denied', errorType: 'PERMISSION_DENIED' };
      }

      const openError = await shell.openPath(normalizedFilePath);
      if (openError) {
        return { success: false, error: openError };
      }

      return { success: true };
    } catch (error) {
      console.error('Failed to open path:', error);
      return { success: false, error: error?.message || 'Failed to open path.' };
    }
  });

  ipcMain.handle('comfy-view-open', async (event, payload) => {
    try {
      return await openComfyUIView(payload);
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to open embedded ComfyUI.' };
    }
  });

  // Relay read-only ComfyUI WebSocket events observed by the embedded view's
  // preload (progress / preview) to the main renderer's generation queue.
  ipcMain.on('comfy-embedded-ws-event', (event, message) => {
    if (!comfyUIView || comfyUIView.webContents.isDestroyed()) {
      return;
    }
    // Only accept events from the embedded ComfyUI view, never other web contents.
    if (event.sender !== comfyUIView.webContents) {
      return;
    }
    if (!mainWindow || mainWindow.isDestroyed()) {
      return;
    }
    mainWindow.webContents.send('comfy-embedded-progress', message);
  });

  // Queue the workflow currently loaded in the embedded ComfyUI view, so the user
  // can trigger a generation from anywhere in the app. Uses ComfyUI's own queue
  // mechanism (window.app) so the exact current graph/widget state is serialized.
  ipcMain.handle('comfy-view-run-workflow', async () => {
    try {
      const contents = comfyUIView?.webContents;
      if (!contents || contents.isDestroyed()) {
        return { success: false, error: 'ComfyUI is not open. Open the ComfyUI workspace and load a workflow first.' };
      }

      const currentUrl = contents.getURL();
      if (!currentUrl || !isComfyNavigationAllowed(currentUrl)) {
        return { success: false, error: 'ComfyUI is not loaded on the configured server.' };
      }

      await waitForComfyUIRuntime(contents);

      return await contents.executeJavaScript(`
        (async () => {
          const app = window.app || window.comfyApp || window.ComfyApp?.instance || null;
          if (!app) {
            return { success: false, error: 'ComfyUI app was not found on the page.' };
          }
          const runMaybeAsync = async (fn) => {
            if (typeof fn !== 'function') return false;
            const out = fn();
            if (out && typeof out.then === 'function') await out;
            return true;
          };
          const candidates = [
            () => app.queuePrompt(0),
            () => app.queuePrompt(0, 1),
            () => app.extensionManager?.command?.execute?.('Comfy.QueuePrompt'),
          ];
          let lastError = null;
          for (const candidate of candidates) {
            try {
              if (await runMaybeAsync(candidate)) {
                return { success: true };
              }
            } catch (error) {
              lastError = error?.message || String(error);
            }
          }
          return { success: false, error: lastError || 'This ComfyUI version did not expose a supported queue action.' };
        })()
      `, true);
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to run the ComfyUI workflow.' };
    }
  });

  ipcMain.handle('comfy-view-show', async (event, payload) => {
    try {
      return showComfyUIView(payload?.bounds);
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to show embedded ComfyUI.' };
    }
  });

  ipcMain.handle('comfy-view-hide', async () => {
    try {
      return hideComfyUIView();
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to hide embedded ComfyUI.' };
    }
  });

  ipcMain.handle('comfy-view-suspend', async () => {
    try {
      return suspendComfyUIView();
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to suspend embedded ComfyUI.' };
    }
  });

  ipcMain.handle('comfy-view-set-bounds', async (event, payload) => {
    try {
      return setComfyUIViewBounds(payload?.bounds ?? payload);
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to resize embedded ComfyUI.' };
    }
  });

  ipcMain.handle('comfy-view-reload', async (event, payload = {}) => {
    try {
      const targetUrl = payload?.url || comfyUIViewState.url || comfyUIViewConfiguredUrl;
      const openResult = await openComfyUIView({ url: targetUrl, bounds: payload?.bounds });
      if (!openResult.success) {
        return openResult;
      }

      const contents = comfyUIView?.webContents;
      if (!contents || contents.isDestroyed()) {
        return { success: false, error: 'ComfyUI view is not open.' };
      }

      const parsed = normalizeComfyUIViewUrl(targetUrl);
      const currentUrl = contents.getURL();
      if (parsed && (!currentUrl || !isComfyNavigationAllowed(currentUrl))) {
        await contents.loadURL(parsed.toString());
      } else {
        contents.reload();
      }

      return { success: true, state: updateComfyUIViewState({ visible: true, lastLoadFailed: false }) };
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to reload embedded ComfyUI.' };
    }
  });

  ipcMain.handle('comfy-view-go-back', async () => {
    try {
      if (!comfyUIView || comfyUIView.webContents.isDestroyed()) {
        return { success: false, error: 'ComfyUI view is not open.' };
      }
      const history = comfyUIView.webContents.navigationHistory;
      if (typeof history?.canGoBack === 'function' && history.canGoBack()) {
        history.goBack();
      }
      return { success: true, state: updateComfyUIViewState() };
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to navigate embedded ComfyUI.' };
    }
  });

  ipcMain.handle('comfy-view-go-forward', async () => {
    try {
      if (!comfyUIView || comfyUIView.webContents.isDestroyed()) {
        return { success: false, error: 'ComfyUI view is not open.' };
      }
      const history = comfyUIView.webContents.navigationHistory;
      if (typeof history?.canGoForward === 'function' && history.canGoForward()) {
        history.goForward();
      }
      return { success: true, state: updateComfyUIViewState() };
    } catch (error) {
      return { success: false, error: error?.message || 'Failed to navigate embedded ComfyUI.' };
    }
  });

  ipcMain.handle('comfy-view-get-state', async () => {
    return { success: true, state: updateComfyUIViewState() };
  });

  const textOperation = async (event, operation, payload = {}) => {
    const unavailable = (message) => ({ success: false, code: 'unavailable', message, targets: [] });
    if (!isPrimaryWindowSender(event)) return unavailable('Access denied.');
    const contents = comfyUIView?.webContents;
    if (!contents || contents.isDestroyed() || !isComfyNavigationAllowed(contents.getURL())) {
      return unavailable('Open ComfyUI on the configured server. Copy text instead.');
    }
    if (operation === 'apply' && (!payload || typeof payload.token !== 'string' || typeof payload.text !== 'string'
      || !['append', 'replace', 'replaceSelection'].includes(payload.mode) || ![', ', ' ', '\n'].includes(payload.separator))) {
      return { success: false, code: 'invalid', message: 'Invalid text operation.', targets: [] };
    }
    try {
      // Only this static adapter is executable; all caller data is serialized.
      const expectedOrigin = new URL(contents.getURL()).origin;
      return await contents.executeJavaScript(`(${comfyTextRuntime.toString()})(${JSON.stringify(operation)}, ${JSON.stringify(payload)}, ${JSON.stringify(expectedOrigin)})`, true);
    } catch {
      return unavailable('ComfyUI could not update this field. Copy text instead.');
    }
  };
  ipcMain.handle('comfy-view-text-targets', (event) => textOperation(event, 'query'));
  ipcMain.handle('comfy-view-apply-text', (event, payload) => textOperation(event, 'apply', payload));

  ipcMain.handle('comfy-view-load-workflow', async (event, payload) => {
    try {
      return await loadWorkflowIntoComfyUIView(payload);
    } catch (error) {
      return { success: false, state: updateComfyUIViewState(), error: error?.message || 'Failed to load workflow in ComfyUI.' };
    }
  });

  ipcMain.handle('get-default-cache-path', () => {
    try {
      return { success: true, path: app.getPath('userData') };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('get-user-data-path', () => {
    return app.getPath('userData');
  });

  ipcMain.handle('get-runtime-info', () => ({
    isPortable: desktopRuntime.isPortable,
    userDataPath: app.getPath('userData'),
    autoUpdateSupported: desktopRuntime.autoUpdateSupported,
  }));

  ipcMain.handle('get-theme', () => {
    return {
      shouldUseDarkColors: nativeTheme.shouldUseDarkColors
    };
  });

  ipcMain.handle('get-zoom-factor', () => getMainWindowZoomFactor());

  ipcMain.handle('get-app-version', () => {
    return app.getVersion();
  });
  // --- End Settings IPC ---

  // --- Cache IPC Handlers ---
  const getCacheFilePath = async (cacheId) => {
    const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
    const rootPath = await getCacheRootPath();
    return path.join(rootPath, `${safeCacheId}.json`);
  };

  const assertWritableMetadataCache = async (cacheId) => {
    const filePath = await getCacheFilePath(cacheId);
    const text = await fs.readFile(filePath, 'utf8').catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (text === null) return;
    let existing;
    try { existing = JSON.parse(text); } catch { return; }
    if (existing?.cacheSchemaVersion !== undefined && existing.cacheSchemaVersion !== CACHE_SCHEMA_VERSION) {
      throw new Error('Cannot replace a metadata cache written in an unsupported format');
    }
  };

  ipcMain.handle('get-cached-data', async (event, cacheId) => {
    const filePath = await getCacheFilePath(cacheId);
    try {
      const data = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(data);

      if (!canReadMetadataCache(parsed)) return { success: true, data: null };
      return { success: true, data: parsed };
    } catch (error) {
      if (error.code === 'ENOENT') {
        return { success: true, data: null }; // File not found is not an error
      }
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('get-cache-summary', async (event, cacheId) => {
    const start = Date.now();
    const filePath = await getCacheFilePath(cacheId);
    try {
      const data = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(data);
      if (!canReadMetadataCache(parsed)) return { success: true, data: null };
      const chunkCount = parsed.chunkCount ?? 0;
      let lastChunkBytes;
      if (chunkCount > 0) {
        const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
        const rootPath = await getCacheRootPath();
        const cacheDir = path.join(rootPath, 'json_cache');
        const maxChunkBytes = 64 * 1024 * 1024;

        for (let i = 0; i < chunkCount; i += 1) {
          const chunkPath = path.join(cacheDir, `${safeCacheId}_${i}.json`);
          const stats = await fs.stat(chunkPath).catch(error => {
            if (error.code === 'ENOENT') return null;
            throw error;
          });

          if (stats && stats.size > maxChunkBytes) {
            console.warn(`⚠️ Cache chunk too large for ${cacheId}: chunk=${i}, bytes=${stats.size}. Invalidating cache to avoid renderer freeze.`);
            logMainPerf('get-cache-summary:oversized-chunk', {
              cacheId,
              chunkIndex: i,
              bytes: stats.size,
              durationMs: elapsedMs(start),
            });
            return { success: true, data: null };
          }
          if (i === chunkCount - 1) lastChunkBytes = stats?.size;
        }
      }
      logMainPerf('get-cache-summary:hit', {
        cacheId,
        imageCount: parsed?.imageCount ?? 0,
        chunkCount,
        mainRecordBytes: data.length,
        durationMs: elapsedMs(start),
      });
      return { success: true, data: { ...parsed, lastChunkBytes } };
    } catch (error) {
      if (error.code === 'ENOENT') {
        logMainPerf('get-cache-summary:miss', {
          cacheId,
          durationMs: elapsedMs(start),
        });
        return { success: true, data: null };
      }
      logMainPerf('get-cache-summary:error', {
        cacheId,
        errorCode: error.code,
        durationMs: elapsedMs(start),
      });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('get-json-cache-data', async (event, cacheId) => {
    const filePath = await getCacheFilePath(cacheId);
    try {
      const data = await fs.readFile(filePath, 'utf-8');
      return { success: true, data: JSON.parse(data) };
    } catch (error) {
      if (error.code === 'ENOENT') {
        return { success: true, data: null };
      }
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('write-json-cache-data', async (event, { cacheId, data }) => {
    try {
      const filePath = await getCacheFilePath(cacheId);
      await fs.writeFile(filePath, JSON.stringify(data, null, 2));
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  const CHUNK_SIZE = 1024; // Keep cache chunks small enough to parse without freezing the renderer
  const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  ipcMain.handle('cache-data', async (event, { cacheId, data }) => {
    const start = Date.now();
    await assertWritableMetadataCache(cacheId);
    const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
    const { metadata, ...cacheRecord } = data;
    const rootPath = await getCacheRootPath();
    const cacheDir = path.join(rootPath, 'json_cache');
    await fs.mkdir(cacheDir, { recursive: true });

    // Write chunk files
    const chunkCount = Math.ceil(metadata.length / CHUNK_SIZE);
    for (let i = 0; i < chunkCount; i++) {
      const chunk = metadata.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      const chunkPath = path.join(cacheDir, `${safeCacheId}_${i}.json`);
      await fs.writeFile(chunkPath, JSON.stringify(chunk));
    }

    // Write the structural manifest after the chunks
    const mainCachePath = await getCacheFilePath(cacheId);

    // Every entry was just rewritten from the caller's full list, so any
    // pending tombstones are already reflected in it.
    await applyCacheTombstones({ cacheDir, safeCacheId, recordPath: mainCachePath, tombstones: undefined });
    cacheRecord.chunkCount = chunkCount;
    cacheRecord.cacheSchemaVersion = CACHE_SCHEMA_VERSION;
    cacheRecord.tombstoneCount = 0;
    await writeAtomicCacheChunk(mainCachePath, cacheRecord);

    logMainPerf('cache-data:complete', {
      cacheId,
      records: metadata.length,
      chunkCount,
      durationMs: elapsedMs(start),
    });
    return { success: true };
  });

  ipcMain.handle('prepare-cache-write', async (event, { cacheId }) => {
    const start = Date.now();
    try {
      await assertWritableMetadataCache(cacheId);
      const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
      const rootPath = await getCacheRootPath();
      const cacheDir = path.join(rootPath, 'json_cache');
      await fs.mkdir(cacheDir, { recursive: true });

      try {
        const files = await fs.readdir(cacheDir);
        const chunkPattern = new RegExp(`^${escapeRegExp(safeCacheId)}_(\\d+)\\.json$`);
        const matchingFiles = files.filter(file => chunkPattern.test(file));
        await Promise.all(
          matchingFiles
            .map(file => fs.unlink(path.join(cacheDir, file)).catch(err => {
              if (err.code !== 'ENOENT') throw err;
            }))
        );
        logMainPerf('prepare-cache-write:cleanup', {
          cacheId,
          removedChunks: matchingFiles.length,
          durationMs: elapsedMs(start),
        });
      } catch (error) {
        if (error.code !== 'ENOENT') {
          throw error;
        }
      }

      logMainPerf('prepare-cache-write:complete', {
        cacheId,
        durationMs: elapsedMs(start),
      });
      return { success: true };
    } catch (error) {
      logMainPerf('prepare-cache-write:error', {
        cacheId,
        errorCode: error.code,
        durationMs: elapsedMs(start),
      });
      return { success: false, error: error.message };
    }
  });

  attachEnrichmentMemoryDiagnostics({
    enabled: enrichmentMemoryDiagnosticsEnabled, ipcMain, app,
    getWindow: () => mainWindow, log: logProcessEvent,
  });
  registerRendererRecoveryTest({
    ipcMain, isDevelopment: isDev && !app.isPackaged,
    getWindow: () => mainWindow, log: logProcessEvent,
  });
  rendererRecoveryState = createRendererRecoveryState({ ipcMain, getWindow: () => mainWindow });

  ipcMain.handle('write-cache-chunk', async (event, { cacheId, chunkIndex, data }) => {
    const start = Date.now();
    try {
      const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
      const rootPath = await getCacheRootPath();
      const cacheDir = path.join(rootPath, 'json_cache');
      await fs.mkdir(cacheDir, { recursive: true });
      const chunkPath = path.join(cacheDir, `${safeCacheId}_${chunkIndex}.json`);
      const bytes = await writeAtomicCacheChunk(chunkPath, data);
      if (isSlowMainOp(start) || bytes > 8_000_000) {
        logMainPerf('write-cache-chunk:slow', {
          cacheId,
          chunkIndex,
          records: Array.isArray(data) ? data.length : null,
          bytes,
          durationMs: elapsedMs(start),
        });
      }
      return { success: true };
    } catch (error) {
      logMainPerf('write-cache-chunk:error', {
        cacheId,
        chunkIndex,
        errorCode: error.code,
        durationMs: elapsedMs(start),
      });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('finalize-cache-write', async (event, { cacheId, sourceCacheId, record, tombstones }) => {
    const start = Date.now();
    try {
      await assertWritableMetadataCache(cacheId);
      const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
      const safeSourceCacheId = sourceCacheId?.replace(/[^a-zA-Z0-9-_]/g, '_');
      const rootPath = await getCacheRootPath();
      const cacheDir = path.join(rootPath, 'json_cache');
      if (safeSourceCacheId && safeSourceCacheId !== safeCacheId) {
        await fs.mkdir(cacheDir, { recursive: true });

        const files = await fs.readdir(cacheDir).catch(error => {
          if (error.code === 'ENOENT') return [];
          throw error;
        });
        const targetChunkPattern = new RegExp(`^${escapeRegExp(safeCacheId)}_(\\d+)\\.json$`);
        const sourceChunkPattern = new RegExp(`^${escapeRegExp(safeSourceCacheId)}_(\\d+)\\.json$`);

        let removedTargetChunks = 0;
        for (const file of files) {
          if (targetChunkPattern.test(file)) {
            await unlinkCacheChunkWithRetry(path.join(cacheDir, file));
            removedTargetChunks += 1;
          }
        }

        let renamedChunks = 0;
        for (const file of files) {
          const match = file.match(sourceChunkPattern);
          if (!match) {
            continue;
          }
          await renameCacheChunkWithRetry(
            path.join(cacheDir, file),
            path.join(cacheDir, `${safeCacheId}_${match[1]}.json`)
          );
          renamedChunks += 1;
        }
        logMainPerf('finalize-cache-write:swap-chunks', {
          cacheId,
          sourceCacheId,
          removedTargetChunks,
          renamedChunks,
          durationMs: elapsedMs(start),
        });
      }

      const mainCachePath = await getCacheFilePath(cacheId);

      // Sidecar first: if the process dies between the two writes the record
      // still carries the old count, the mismatch invalidates the sidecar, and
      // the cache is served whole rather than with images missing. A throw here
      // aborts the whole finalize, leaving both files untouched.
      const tombstoneCount = await applyCacheTombstones({
        cacheDir,
        safeCacheId,
        recordPath: mainCachePath,
        tombstones,
      });

      const recordWithVersion = { ...record, cacheSchemaVersion: CACHE_SCHEMA_VERSION, tombstoneCount };
      await writeAtomicCacheChunk(mainCachePath, recordWithVersion);
      logMainPerf('finalize-cache-write:complete', {
        cacheId,
        sourceCacheId: sourceCacheId ?? null,
        imageCount: recordWithVersion.imageCount,
        chunkCount: recordWithVersion.chunkCount,
        tombstoneCount,
        durationMs: elapsedMs(start),
      });
      return { success: true };
    } catch (error) {
      logMainPerf('finalize-cache-write:error', {
        cacheId,
        sourceCacheId: sourceCacheId ?? null,
        errorCode: error.code,
        durationMs: elapsedMs(start),
      });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('get-cache-chunk', async (event, { cacheId, chunkIndex }) => {
    const start = Date.now();
    const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
    const rootPath = await getCacheRootPath();
    const cacheDir = path.join(rootPath, 'json_cache');
    const chunkPath = path.join(cacheDir, `${safeCacheId}_${chunkIndex}.json`);
    try {
      const data = await fs.readFile(chunkPath, 'utf-8');
      const parsed = JSON.parse(data);
      if (isSlowMainOp(start) || data.length > 8_000_000) {
        logMainPerf('get-cache-chunk:slow', {
          cacheId,
          chunkIndex,
          bytes: data.length,
          records: Array.isArray(parsed) ? parsed.length : null,
          durationMs: elapsedMs(start),
        });
      }
      return { success: true, data: parsed };
    } catch (error) {
      logMainPerf('get-cache-chunk:error', {
        cacheId,
        chunkIndex,
        errorCode: error.code,
        durationMs: elapsedMs(start),
      });
      return { success: false, error: error.message };
    }
  });

  // Sidecar id->chunk index used to make single-image "Reparse Metadata" read
  // only the chunk holding the target image instead of scanning every chunk.
  // Stored as `${safeCacheId}_index.json` so `clear-cache-data` (which removes
  // every `${safeCacheId}_*` file) cleans it up automatically.
  ipcMain.handle('write-cache-index', async (event, { cacheId, data }) => {
    try {
      const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
      const rootPath = await getCacheRootPath();
      const cacheDir = path.join(rootPath, 'json_cache');
      await fs.mkdir(cacheDir, { recursive: true });
      const indexPath = path.join(cacheDir, `${safeCacheId}_index.json`);
      await fs.writeFile(indexPath, JSON.stringify(data));
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('read-cache-index', async (event, { cacheId }) => {
    try {
      const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
      const rootPath = await getCacheRootPath();
      const cacheDir = path.join(rootPath, 'json_cache');
      const indexPath = path.join(cacheDir, `${safeCacheId}_index.json`);
      const raw = await fs.readFile(indexPath, 'utf-8');
      return { success: true, data: JSON.parse(raw) };
    } catch (error) {
      if (error.code === 'ENOENT') {
        return { success: true, data: null };
      }
      return { success: false, error: error.message };
    }
  });

  // The sidecar is only ever written as part of finalize-cache-write, so there
  // is no matching write handler here.
  ipcMain.handle('read-cache-tombstones', async (event, { cacheId }) => {
    try {
      const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
      const rootPath = await getCacheRootPath();
      const cacheDir = path.join(rootPath, 'json_cache');
      return { success: true, data: await readCacheTombstonesFile(cacheDir, safeCacheId) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('clear-cache-data', async (event, cacheId) => {
    const safeCacheId = cacheId.replace(/[^a-zA-Z0-9-_]/g, '_');
    const rootPath = await getCacheRootPath();
    const cacheDir = path.join(rootPath, 'json_cache');
    const mainCachePath = await getCacheFilePath(cacheId);

    try {
        // Delete main cache file
        await fs.unlink(mainCachePath).catch(err => {
            if (err.code !== 'ENOENT') throw err;
        });

        // Delete chunk files
        const files = await fs.readdir(cacheDir);
        for (const file of files) {
            if (file.startsWith(`${safeCacheId}_`)) {
                await fs.unlink(path.join(cacheDir, file));
            }
        }
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
  });


  // --- Visual search (embedding) sidecar IPC Handlers ---
  // These live in json_cache next to the metadata chunks and are named
  // `${safeCacheId}_emb*`, so clear-cache-data's prefix sweep already removes
  // them and no separate cleanup path is needed.
  const getEmbeddingCacheDir = async () => {
    const rootPath = await getCacheRootPath();
    const cacheDir = path.join(rootPath, 'json_cache');
    await fs.mkdir(cacheDir, { recursive: true });
    return cacheDir;
  };

  // Each opened renderer index is bound to the root from which its manifest
  // was read. Keep issued roots allowlisted so a later Settings change cannot
  // redirect that index's writes into a different cache tree.
  const issuedEmbeddingCacheRoots = new Set();
  const issueEmbeddingCacheRoot = async () => {
    const cacheDir = path.resolve(await getEmbeddingCacheDir());
    issuedEmbeddingCacheRoots.add(cacheDir);
    return cacheDir;
  };
  const resolveIssuedEmbeddingCacheRoot = (cacheRootIdentity) => {
    if (typeof cacheRootIdentity !== 'string' || !issuedEmbeddingCacheRoots.has(cacheRootIdentity)) {
      throw new Error('Embedding cache location is missing or no longer authorized');
    }
    return cacheRootIdentity;
  };

  const toSafeCacheId = (cacheId) => String(cacheId ?? '').replace(/[^a-zA-Z0-9-_]/g, '_');

  // Sidecar names are built in the renderer from a whitelisted pattern; reject
  // anything else so a malformed id cannot escape the cache directory.
  const isSafeEmbeddingFileName = (fileName) =>
    typeof fileName === 'string' && /^[a-zA-Z0-9-_]+_emb_(manifest\.json|rows_\d+\.json|seg_\d+\.bin)$/.test(fileName);

  const resolveEmbeddingFilePath = (fileName, cacheRootIdentity) => {
    if (!isSafeEmbeddingFileName(fileName)) {
      throw new Error(`Rejected embedding sidecar name: ${fileName}`);
    }
    return path.join(resolveIssuedEmbeddingCacheRoot(cacheRootIdentity), fileName);
  };

  ipcMain.handle('get-embedding-cache-identity', async () => {
    try {
      return { success: true, identity: await issueEmbeddingCacheRoot() };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('read-embedding-file', async (event, { fileName, binary = false, cacheRootIdentity } = {}) => {
    try {
      const filePath = resolveEmbeddingFilePath(fileName, cacheRootIdentity);
      const contents = await fs.readFile(filePath).catch((error) => {
        if (error.code === 'ENOENT') return null;
        throw error;
      });
      if (contents === null) {
        return { success: true, data: null };
      }
      if (binary) {
        // Copy out of Node's Buffer pool so the renderer receives exactly the
        // file's bytes rather than a view into a shared allocation.
        const copy = contents.buffer.slice(
          contents.byteOffset,
          contents.byteOffset + contents.byteLength
        );
        return { success: true, data: copy };
      }
      return { success: true, data: JSON.parse(contents.toString('utf8')) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('write-embedding-file', async (event, { fileName, data, binary = false, cacheRootIdentity } = {}) => {
    try {
      const filePath = resolveEmbeddingFilePath(fileName, cacheRootIdentity);
      const payload = binary ? Buffer.from(data) : Buffer.from(JSON.stringify(data), 'utf8');
      // Temp+rename so a crash mid-write cannot leave a half-parsed manifest.
      const tempPath = `${filePath}.tmp`;
      await fs.writeFile(tempPath, payload);
      await renameCacheChunkWithRetry(tempPath, filePath);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // Appending is the hot path during backfill: segments grow one flush at a
  // time and rewriting a 4MB segment per flush would dominate the job's IO.
  ipcMain.handle('append-embedding-segment', async (event, { fileName, data, expectedOffset, cacheRootIdentity } = {}) => {
    try {
      const filePath = resolveEmbeddingFilePath(fileName, cacheRootIdentity);
      const byteLength = await appendEmbeddingSegmentAtOffset(filePath, data, expectedOffset);
      return { success: true, byteLength };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('stat-embedding-index', async (event, { cacheId, cacheRootIdentity } = {}) => {
    try {
      const safeCacheId = toSafeCacheId(cacheId);
      const cacheDir = resolveIssuedEmbeddingCacheRoot(cacheRootIdentity);
      const files = await fs.readdir(cacheDir).catch((error) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      });
      const prefix = `${safeCacheId}_emb_`;
      let totalBytes = 0;
      let fileCount = 0;
      for (const file of files) {
        if (!file.startsWith(prefix)) continue;
        const stats = await fs.stat(path.join(cacheDir, file)).catch(() => null);
        if (!stats) continue;
        totalBytes += stats.size;
        fileCount += 1;
      }
      return { success: true, totalBytes, fileCount };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  // --- Visual search model download ---
  // The model is ~155MB and only a subset of users enable visual search, so it
  // is fetched on first opt-in instead of shipping in the installer. This is the
  // only network request the feature ever makes; nothing is uploaded.
  ipcMain.handle('get-embedding-model-status', async (event, { modelId, files } = {}) => {
    try {
      const validated = validateEmbeddingModelRequest({ modelId, files });
      const modelDir = getEmbeddingModelDir(modelId);
      const missing = [];
      let totalBytes = 0;
      for (const integrity of validated.files) {
        const { file } = integrity;
        const filePath = resolveEmbeddingModelFilePath(modelDir, file);
        const stats = await fs.stat(filePath).catch(() => null);
        if (!stats) {
          missing.push(file);
        } else {
          try {
            await verifyDownloadedModelFile(filePath, integrity);
            totalBytes += integrity.size;
          } catch {
            // Integrity failures remove the unusable file. Report it as missing
            // so the only recovery path is a fresh, verified download.
            missing.push(file);
          }
        }
      }
      return { success: true, installed: missing.length === 0, modelDir, missing, totalBytes };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('download-embedding-model', async (event, request = {}) => {
    if (embeddingModelDownload) {
      return { success: false, error: 'A model download is already running' };
    }

    let validated;
    try {
      validated = validateEmbeddingModelRequest(request);
    } catch (error) {
      return { success: false, error: error.message };
    }
    const { modelId, revision, files } = validated;
    const controller = new AbortController();
    embeddingModelDownload = controller;
    const sender = event.sender;
    const modelDir = getEmbeddingModelDir(modelId);

    const emit = (payload) => {
      if (!sender.isDestroyed()) {
        sender.send('embedding-model-progress', payload);
      }
    };
    let activePartPath = null;

    try {
      const list = files;
      let completed = 0;

      for (const integrity of list) {
        const { file } = integrity;
        const destination = resolveEmbeddingModelFilePath(modelDir, file);
        await fs.mkdir(path.dirname(destination), { recursive: true });

        const existing = await fs.stat(destination).catch(() => null);
        if (existing) {
          try {
            await verifyDownloadedModelFile(destination, integrity);
            completed += 1;
            emit({ phase: 'downloading', file, completedFiles: completed, totalFiles: list.length, receivedBytes: integrity.size, totalBytes: integrity.size });
            continue;
          } catch {
            // The verifier removed the stale/corrupt cache entry. Download the
            // trusted bytes below instead of silently treating it as installed.
          }
        }

        const partPath = `${destination}.part`;
        activePartPath = partPath;
        let partial = await fs.stat(partPath).catch(() => null);
        if (partial?.size === integrity.size) {
          try {
            await verifyDownloadedModelFile(partPath, integrity);
            await fs.rename(partPath, destination);
            activePartPath = null;
            completed += 1;
            emit({ phase: 'downloading', file, completedFiles: completed, totalFiles: list.length, receivedBytes: integrity.size, totalBytes: integrity.size });
            continue;
          } catch {
            partial = null;
          }
        } else if (partial && partial.size > integrity.size) {
          await fs.rm(partPath, { force: true });
          partial = null;
        }
        const resumeFrom = partial ? partial.size : 0;

        const url = buildEmbeddingModelDownloadUrl({ modelId, revision, file });
        const headers = resumeFrom > 0 ? { Range: `bytes=${resumeFrom}-` } : {};
        const response = await fetch(url, { headers, signal: controller.signal });

        if (!response.ok && response.status !== 206) {
          throw new Error(`Download failed for ${file}: HTTP ${response.status}`);
        }
        // A server that ignores the Range header restarts the file; drop the
        // partial rather than concatenating two copies of the same prefix.
        const appending = response.status === 206 && resumeFrom > 0;
        if (!appending && resumeFrom > 0) {
          await fs.rm(partPath, { force: true });
        }

        const totalBytes = integrity.size;
        let received = appending ? resumeFrom : 0;

        const stream = fsSync.createWriteStream(partPath, { flags: appending ? 'a' : 'w' });
        // Without an 'error' listener a write failure (disk full, device removed)
        // is an uncaught exception in the main process instead of surfacing through
        // this handler's try/catch. Wait on 'close' rather than the end() callback,
        // since autoDestroy fires 'close' on both the success and error paths —
        // the end() callback alone would never settle after stream.destroy().
        let streamError = null;
        const closed = new Promise((resolve) => stream.once('close', resolve));
        stream.on('error', (err) => {
          streamError = err;
          stream.destroy();
        });
        try {
          const reader = response.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            received += value.byteLength;
            if (!stream.write(Buffer.from(value))) {
              await waitForWritableDrain(stream);
            }
            emit({ phase: 'downloading', file, completedFiles: completed, totalFiles: list.length, receivedBytes: received, totalBytes });
          }
        } finally {
          stream.end();
          await closed;
        }
        if (streamError) {
          throw streamError;
        }

        if (totalBytes > 0 && received !== totalBytes) {
          throw new Error(`Truncated download for ${file}: got ${received} of ${totalBytes} bytes`);
        }

        // Verify against the immutable main-process policy, never response
        // headers or renderer-supplied metadata, before exposing the file.
        try {
          await verifyDownloadedModelFile(partPath, integrity);
        } catch (error) {
          throw new Error(`Integrity check failed for ${file}: ${error.message}`);
        }

        // Only rename once the bytes are complete and verified, so a partial or
        // corrupt file is never visible under the real name.
        await fs.rename(partPath, destination);
        activePartPath = null;
        completed += 1;
        emit({ phase: 'downloading', file, completedFiles: completed, totalFiles: list.length, receivedBytes: received, totalBytes });
      }

      emit({ phase: 'complete', completedFiles: completed, totalFiles: list.length });
      return { success: true, modelDir };
    } catch (error) {
      const cancelled = error?.name === 'AbortError';
      if (!cancelled && typeof activePartPath === 'string') {
        await fs.rm(activePartPath, { force: true }).catch(() => undefined);
      }
      emit({ phase: cancelled ? 'cancelled' : 'error', error: cancelled ? null : error.message });
      return { success: false, cancelled, error: cancelled ? 'Download cancelled' : error.message };
    } finally {
      embeddingModelDownload = null;
    }
  });

  ipcMain.handle('cancel-embedding-model-download', async () => {
    if (!embeddingModelDownload) {
      return { success: true, running: false };
    }
    embeddingModelDownload.abort();
    return { success: true, running: true };
  });

  ipcMain.handle('delete-embedding-model', async (event, { modelId } = {}) => {
    try {
      validateEmbeddingModelId(modelId);
      await fs.rm(getEmbeddingModelDir(modelId), { recursive: true, force: true });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('delete-embedding-index', async (event, { cacheId, cacheRootIdentity } = {}) => {
    try {
      const safeCacheId = toSafeCacheId(cacheId);
      const cacheDir = resolveIssuedEmbeddingCacheRoot(cacheRootIdentity);
      const files = await fs.readdir(cacheDir).catch((error) => {
        if (error.code === 'ENOENT') return [];
        throw error;
      });
      const prefix = `${safeCacheId}_emb_`;
      let removed = 0;
      for (const file of files) {
        if (!file.startsWith(prefix)) continue;
        await unlinkCacheChunkWithRetry(path.join(cacheDir, file));
        removed += 1;
      }
      return { success: true, removed };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });


  // --- Thumbnail Cache IPC Handlers ---
  ipcMain.handle('resolve-thumbnail-cache-batch', async (event, { candidates } = {}) => {
    const startedAt = Date.now();
    const list = Array.isArray(candidates) ? candidates.slice(0, 512) : [];
    const rootPath = await getCacheRootPath();
    await getThumbnailCacheDir(rootPath);

    let hitCount = 0;
    let missCount = 0;

    try {
      const resolved = await mapWithConcurrency(list, 32, async (candidate) => {
        const requestId = candidate?.requestId || candidate?.imageId || candidate?.thumbnailId;
        const cached = await findCachedThumbnail(rootPath, candidate);

        if (cached) {
          hitCount++;
          return [requestId, {
            hit: true,
            url: cached.url,
            thumbnailId: cached.thumbnailId,
            extension: cached.extension,
            source: cached.source,
            legacy: cached.legacy,
          }];
        }

        missCount++;
        return [requestId, { hit: false }];
      });

      return {
        success: true,
        results: Object.fromEntries(resolved.filter(([key]) => Boolean(key))),
        stats: {
          requested: list.length,
          hits: hitCount,
          misses: missCount,
          durationMs: Date.now() - startedAt,
        },
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('get-thumbnail', async (event, thumbnailId) => {
    try {
      for (const extension of ['webp', 'png', 'jpg', 'jpeg']) {
        const filePath = await getThumbnailCachePath(thumbnailId, extension);
        try {
          const data = await fs.readFile(filePath);
          return { success: true, data };
        } catch (error) {
          if (error.code !== 'ENOENT') {
            throw error;
          }
        }
      }

      return { success: true, data: null };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('cache-thumbnail', async (event, { thumbnailId, data }) => {
    const rootPath = await getCacheRootPath();
    const filePath = await getThumbnailCachePath(thumbnailId, 'webp', rootPath);
    try {
      await fs.writeFile(filePath, data);
      await upsertThumbnailManifestEntry(
        rootPath,
        buildThumbnailManifestEntry({ algorithmVersion: `v${THUMBNAIL_CACHE_VERSION}` }, thumbnailId, 'webp', filePath)
      );
      return { success: true };
    } catch (error) {
      // Log the error with context for debugging
      const isPathTooLong = error.code === 'ENAMETOOLONG' || error.message?.includes('path too long');
      const isPermissionError = error.code === 'EACCES' || error.code === 'EPERM';

      if (isPathTooLong) {
        console.error(`Thumbnail path too long (this should not happen with hashing):`, {
          thumbnailIdLength: thumbnailId.length,
          filePathLength: filePath.length,
          error: error.message
        });
      } else if (!isPermissionError) {
        console.error('Error caching thumbnail:', error);
      }

      return { success: false, error: error.message, errorCode: error.code };
    }
  });

  ipcMain.handle('generate-thumbnail-to-cache', async (event, {
    thumbnailId,
    filePath,
    maxEdge = 320,
    quality = 82,
    imageId,
    originalRelativePath,
    lastModified,
    contentModifiedMs,
    fileSize,
    algorithmVersion,
  } = {}) => {
    try {
      if (!thumbnailId) {
        return { success: false, error: 'No thumbnail id provided' };
      }

      if (!filePath) {
        return { success: false, error: 'No file path provided' };
      }

      if (!isReadPathAllowed(filePath)) {
        return { success: false, error: 'Access denied: Cannot generate thumbnails outside of allowed directories.' };
      }

      let image;
      if (typeof nativeImage.createThumbnailFromPath === 'function') {
        image = await nativeImage.createThumbnailFromPath(filePath, {
          width: maxEdge,
          height: maxEdge,
        });
      } else {
        image = nativeImage.createFromPath(filePath);
      }

      if (!image || image.isEmpty()) {
        return { success: false, error: 'Failed to decode image for thumbnail generation.' };
      }

      const { width, height } = image.getSize();
      const safeWidth = Math.max(1, width || maxEdge);
      const safeHeight = Math.max(1, height || maxEdge);
      const scale = Math.min(1, maxEdge / Math.max(safeWidth, safeHeight));

      const resizedImage = scale < 1
        ? image.resize({
            width: Math.max(1, Math.round(safeWidth * scale)),
            height: Math.max(1, Math.round(safeHeight * scale)),
            quality: 'better',
          })
        : image;

      const lowerExt = path.extname(filePath).toLowerCase();
      const preserveAlpha = lowerExt === '.png' || lowerExt === '.webp' || lowerExt === '.gif';
      const extension = preserveAlpha ? 'png' : 'jpg';
      const data = preserveAlpha
        ? resizedImage.toPNG()
        : resizedImage.toJPEG(Math.max(1, Math.min(100, Math.round(quality))));

      const rootPath = await getCacheRootPath();
      const thumbnailPath = await getThumbnailCachePath(thumbnailId, extension, rootPath);
      await fs.writeFile(thumbnailPath, data);

      await upsertThumbnailManifestEntry(
        rootPath,
        buildThumbnailManifestEntry(
          {
            imageId,
            originalRelativePath,
            lastModified,
            contentModifiedMs,
            fileSize,
            algorithmVersion: algorithmVersion || `v${THUMBNAIL_CACHE_VERSION}`,
          },
          thumbnailId,
          extension,
          thumbnailPath
        )
      );

      return {
        success: true,
        url: buildThumbnailProtocolUrl(thumbnailId, extension),
        thumbnailId,
        extension,
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  const promptPreviewPaths = new Set();
  ipcMain.handle('generate-thumbnail-from-path', async (event, { filePath, maxEdge = 320, quality = 82 }) => {
    try {
      if (!filePath) {
        return { success: false, error: 'No file path provided' };
      }

      if (!isReadPathAllowed(filePath) && !promptPreviewPaths.has(path.resolve(filePath))) {
        return { success: false, error: 'Access denied: Cannot generate thumbnails outside of allowed directories.' };
      }

      let image;
      if (typeof nativeImage.createThumbnailFromPath === 'function') {
        image = await nativeImage.createThumbnailFromPath(filePath, {
          width: maxEdge,
          height: maxEdge,
        });
      } else {
        image = nativeImage.createFromPath(filePath);
      }

      if (!image || image.isEmpty()) {
        return { success: false, error: 'Failed to decode image for thumbnail generation.' };
      }

      const { width, height } = image.getSize();
      const safeWidth = Math.max(1, width || maxEdge);
      const safeHeight = Math.max(1, height || maxEdge);
      const scale = Math.min(1, maxEdge / Math.max(safeWidth, safeHeight));

      const resizedImage = scale < 1
        ? image.resize({
            width: Math.max(1, Math.round(safeWidth * scale)),
            height: Math.max(1, Math.round(safeHeight * scale)),
            quality: 'better',
          })
        : image;

      const lowerExt = path.extname(filePath).toLowerCase();
      const preserveAlpha = lowerExt === '.png' || lowerExt === '.webp' || lowerExt === '.gif';

      if (preserveAlpha) {
        const data = resizedImage.toPNG();
        return { success: true, data, mimeType: 'image/png' };
      }

      const jpegQuality = Math.max(1, Math.min(100, Math.round(quality)));
      const data = resizedImage.toJPEG(jpegQuality);
      return { success: true, data, mimeType: 'image/jpeg' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('clear-metadata-cache', async () => {
    try {
      const rootPath = await getCacheRootPath();
      const cacheDir = path.join(rootPath, 'json_cache');
      if (fs.existsSync(cacheDir)) {
        await fs.promises.rm(cacheDir, { recursive: true, force: true });
        await fs.promises.mkdir(cacheDir, { recursive: true });
      }
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('clear-thumbnail-cache', async () => {
    try {
      await exrRuntime.clearPreviews();
      const rootPath = await getCacheRootPath();
      const cacheDir = path.join(rootPath, 'thumbnails');
      if (fsSync.existsSync(cacheDir)) {
        await fs.rm(cacheDir, { recursive: true, force: true });
        await fs.mkdir(cacheDir, { recursive: true });
      }
      clearThumbnailManifestState(rootPath);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('clear-library-cache', async () => {
    try {
      await exrRuntime.clearPreviews();
      const rootPath = await getCacheRootPath();
      const metadataCacheDir = path.join(rootPath, 'json_cache');
      const thumbnailCacheDir = path.join(rootPath, 'thumbnails');
      const smartLibraryCacheDir = path.join(app.getPath('userData'), 'smart-library-cache');

      if (fsSync.existsSync(metadataCacheDir)) {
        await fs.rm(metadataCacheDir, { recursive: true, force: true });
      }
      await fs.mkdir(metadataCacheDir, { recursive: true });

      if (fsSync.existsSync(thumbnailCacheDir)) {
        await fs.rm(thumbnailCacheDir, { recursive: true, force: true });
      }
      await fs.mkdir(thumbnailCacheDir, { recursive: true });
      clearThumbnailManifestState(rootPath);

      if (fsSync.existsSync(smartLibraryCacheDir)) {
        await fs.rm(smartLibraryCacheDir, { recursive: true, force: true });
      }

      try {
        const files = await fs.readdir(rootPath);
        const cacheRecordFiles = [];
        for (const file of files) {
          if (!file.endsWith('.json') || ['settings.json', 'settings.json.bak', 'settings.json.tmp'].includes(file)) {
            continue;
          }

          const filePath = path.join(rootPath, file);
          try {
            const parsed = JSON.parse(await fs.readFile(filePath, 'utf-8'));
            if (
              parsed &&
              typeof parsed === 'object' &&
              (
                typeof parsed.parserVersion === 'number' ||
                (typeof parsed.schemaVersion === 'number' && typeof parsed.librarySignature === 'string')
              )
            ) {
              cacheRecordFiles.push(filePath);
            }
          } catch (error) {
            console.warn(`Skipping non-cache JSON while clearing library cache: ${file}`, error?.message);
          }
        }

        await Promise.all(
          cacheRecordFiles.map(filePath => fs.unlink(filePath).catch(error => {
              if (error.code !== 'ENOENT') throw error;
            }))
        );
      } catch (error) {
        if (error.code !== 'ENOENT') {
          throw error;
        }
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('read-smart-library-cache', async (event, { cacheId, kind } = {}) => {
    try {
      const cachePath = await getSmartLibraryCachePath(cacheId, kind);
      const data = await fs.readFile(cachePath, 'utf-8');
      return { success: true, data };
    } catch (error) {
      if (error.code === 'ENOENT') {
        return { success: false, error: 'Cache file not found.', errorCode: error.code };
      }
      return { success: false, error: error.message, errorCode: error.code };
    }
  });

  ipcMain.handle('write-smart-library-cache', async (event, { cacheId, kind, data } = {}) => {
    try {
      const cachePath = await getSmartLibraryCachePath(cacheId, kind);
      const tempPath = `${cachePath}.tmp`;
      const payload = typeof data === 'string' ? data : JSON.stringify(data, null, 2);

      await fs.writeFile(tempPath, payload, 'utf-8');
      await fs.rename(tempPath, cachePath);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message, errorCode: error.code };
    }
  });

  ipcMain.handle('delete-smart-library-cache', async (event, { cacheId, kind } = {}) => {
    try {
      const cachePath = await getSmartLibraryCachePath(cacheId, kind);
      await fs.unlink(cachePath).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message, errorCode: error.code };
    }
  });

  // Delete all cache files and folders (but not userData itself, as app is using it)
  ipcMain.handle('delete-cache-folder', async (event, options = {}) => {
    try {
      const userDataDir = app.getPath('userData');
      if (options?.preserveLicense === true) {
        // Commit the licensing-only settings before removing cache files, so an
        // interrupted reset cannot delete trial history or a notice dismissal.
        await queueSettingsUpdate((settings) => settings.license ? { license: settings.license } : {});
        const preservedFileNames = new Set([
          ...licenseManager.getPreservedStateFileNames(),
          path.basename(settingsPath),
          path.basename(settingsBackupPath),
        ]);
        await resetUserDataContents({ userDataDir, preservedFileNames });
      } else {
        await resetUserDataContents({ userDataDir });
      }

      return { success: true, needsRestart: true };
    } catch (error) {
      console.error('Error deleting cache folder:', error);
      return { success: false, error: error.message, needsRestart: false };
    }
  });

  // Restart the application (used after cache reset)
  ipcMain.handle('restart-app', async () => {
    try {
      console.log('🔄 Restarting application...');
      if (desktopRuntime.isPortable) {
        if (!desktopRuntime.portableExecutableFile) {
          throw new Error('Portable launcher path is unavailable.');
        }
        app.relaunch({ execPath: desktopRuntime.portableExecutableFile });
      } else {
        app.relaunch();
      }
      app.quit();
      return { success: true };
    } catch (error) {
      console.error('Error restarting app:', error);
      return { success: false, error: error.message };
    }
  });

  // --- End Thumbnail Cache IPC Handlers ---
  // --- End Cache IPC Handlers ---


  // Handle updating the set of allowed directories for file operations
  ipcMain.handle('update-allowed-paths', (event, paths) => {
    try {
      if (!Array.isArray(paths)) {
        return { success: false, error: 'Invalid paths provided. Must be an array.' };
      }
      allowedDirectoryPaths.clear();
      for (const p of paths) {
        const normalized = normalizeAllowedPath(p);
        allowedDirectoryPaths.add(normalized);
        console.log('[Main] Added allowed directory:', normalized);
      }
      console.log('[Main] Total allowed directories:', allowedDirectoryPaths.size);
      return { success: true };
    } catch (error) {
      console.error('Error updating allowed paths:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.on('start-file-drag', (event, payload) => {
    try {
      const directoryPath = payload?.directoryPath;
      const relativePath = payload?.relativePath;
      if (!directoryPath || !relativePath) {
        return;
      }

      const fullPath = path.resolve(directoryPath, relativePath);
      if (!isPathAllowed(fullPath)) {
        console.error('SECURITY VIOLATION: Attempted to drag file outside of allowed directories.');
        return;
      }

      const fileIcon = nativeImage.createFromPath(fullPath);
      const dragIcon = fileIcon && !fileIcon.isEmpty()
        ? fileIcon
        : nativeImage.createFromPath(getIconPath());

      if (payload.source !== 'gallery' && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('native-file-drag-started', {
          directoryPath,
          relativePath,
          imageId: typeof payload?.imageId === 'string' ? payload.imageId : undefined,
        });
      }
      event.sender.startDrag({ file: fullPath, icon: dragIcon });
    } catch (error) {
      console.error('Error starting file drag:', error);
    }
  });

  // Handle directory selection for Electron
  ipcMain.handle('show-directory-dialog', async () => {
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        properties: ['openDirectory']
      });
      
      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, canceled: true };
      }
      
      const selectedPath = result.filePaths[0];
      registerApprovedWriteRoot(selectedPath);
      // NOTE: Don't update currentDirectoryPath here - this is for export destination selection
      // currentDirectoryPath should remain as the source directory
      
      return { 
        success: true, 
        path: selectedPath,
        name: path.basename(selectedPath)
      };
    } catch (error) {
      console.error('Error showing directory dialog:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('model-manager-set-enabled', (event, enabled) => {
    if (!isPrimaryWindowSender(event) || typeof enabled !== 'boolean') return { success: false };
    modelManagerEnabled = enabled;
    if (!enabled) {
      for (const controller of modelRemoteTasks.values()) controller.abort();
      if (modelInspectorWindow && !modelInspectorWindow.isDestroyed()) modelInspectorWindow.close();
    }
    return { success: true };
  });
  ipcMain.handle('model-manager-store-media', async (event, value) => {
    if (!isPrimaryWindowSender(event)) return { success: false, error: 'Unauthorized model image storage.' };
    try { return { success: true, reference: await storeModelMedia(path.join(app.getPath('userData'), 'model-manager-user-data', 'media'), value) }; }
    catch (error) { return { success: false, error: error.message }; }
  });
  ipcMain.handle('model-manager-load-preferences', async (event) => {
    if (!isPrimaryWindowSender(event)) return null;
    try {
      const { hfWatchState, ...preferences } = JSON.parse(await fs.readFile(path.join(app.getPath('userData'), 'model-manager-user-data', 'preferences.json'), 'utf8'));
      return hfWatchState ? { ...preferences, hfWatches: unpackHuggingFaceWatches(hfWatchState) } : preferences;
    }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  });
  ipcMain.handle('model-manager-publish', async (event, state) => {
    if (!isPrimaryWindowSender(event)) return { success: false };
    const { hfWatchState, ...received } = state;
    state = { ...received, hfWatches: hfWatchState ? unpackHuggingFaceWatches(hfWatchState) : received.hfWatches };
    state = { ...state, catalog: { ...state.catalog, locations: state.catalog.locations.filter((location) => !removedModelLocationIds.has(location.id)), managedModels: undefined } };
    modelManagerState = state;
    if (modelInspectorWindow && !modelInspectorWindow.isDestroyed()) {
      modelInspectorWindow.webContents.send('model-manager-state', state);
      if (modelInspectorSnapshot) updateModelInspectorSnapshot((current) => reconcileModelInspectorCatalog(current, state));
    }
    if (state.loading) return { success: true };
    // Keep version bindings/identity even when reconstructible caches are cleared.
    const identities = { version: 1, updatedAt: 0, locations: state.catalog.locations.map(({ fileMetadata, metadataError, ...location }) => location) };
    const durable = { sources: state.sources, localMetadata: state.localMetadata, watches: state.watches, hfWatchState: hfWatchState ?? packHuggingFaceWatches(state.hfWatches ?? {}), intervalHours: state.intervalHours, identities };
    const directory = path.join(app.getPath('userData'), 'model-manager-user-data');
    const serialized = JSON.stringify(durable);
    if (serialized === modelManagerDurableJson) {
      try { await modelManagerVaultWrites; return { success: true }; }
      catch (error) { return { success: false, error: error.message }; }
    }
    modelManagerDurableJson = serialized;
    const write = modelManagerVaultWrites.catch(() => {}).then(async () => {
      await fs.mkdir(directory, { recursive: true });
      const temporary = path.join(directory, 'preferences.tmp');
      await fs.writeFile(temporary, serialized, 'utf8');
      await fs.rename(temporary, path.join(directory, 'preferences.json'));
    });
    modelManagerVaultWrites = write;
    try { await write; return { success: true }; } catch (error) { modelManagerDurableJson = ''; return { success: false, error: error.message }; }
  });
  ipcMain.handle('model-manager-state', (event) => isModelLibraryRendererSender(event) ? modelManagerState : null);
  ipcMain.handle('model-manager-command', (event, command) => {
    if (!modelManagerEnabled || !isModelInspectorSender(event) || !mainWindow || mainWindow.isDestroyed()) return { success: false, error: 'Models workspace is unavailable.' };
    const hfCommand = ['lookupHF', 'bindHF', 'unbindHF', 'verifyHF', 'configureHF'].includes(command?.type);
    if (hfCommand && !isInspectorHuggingFaceLocation(modelInspectorSnapshot, modelManagerState?.catalog, command.locationId)) return { success: false, error: 'Unknown model.' };
    if (!hfCommand && command?.locationId && !modelInspectorSnapshot?.items.some((item) => item.location.id === command.locationId)) return { success: false, error: 'Unknown model.' };
    if (!['identify', 'hash', 'check', 'unbind', 'bind', 'lookupHF', 'bindHF', 'unbindHF', 'verifyHF', 'configureHF', 'hfEventAction', 'saveLocal', 'importMedia', 'libraryMedia', 'chooseLibrary', 'openImage', 'viewLibrary', 'remove', 'examples', 'example', 'cover', 'seen', 'versionAction', 'cancel'].includes(command?.type)) return { success: false, error: 'Unknown action.' };
    if (command?.type === 'hfEventAction' && !modelManagerState?.catalog.locations.some((location) => location.huggingFace && huggingFaceWatchId(location.huggingFace) === command.watchId && isInspectorHuggingFaceLocation(modelInspectorSnapshot, modelManagerState.catalog, location.id))) return { success: false, error: 'Unknown Hugging Face watch.' };
    if (['seen', 'versionAction'].includes(command?.type) && !modelInspectorSnapshot?.items.some((item) => item.location.civitai?.modelId === command.modelId)) return { success: false, error: 'Unknown remote model.' };
    const requestId = crypto.randomUUID();
    return new Promise((resolve) => {
      const timer = setTimeout(() => { modelManagerCommands.delete(requestId); resolve({ success: false, error: 'Model action timed out.' }); }, 15 * 60 * 1000);
      modelManagerCommands.set(requestId, { resolve, timer, focusLibrary: ['viewLibrary', 'remove'].includes(command.type) });
      mainWindow.webContents.send('model-manager-command', { requestId, command });
    });
  });
  ipcMain.handle('model-manager-command-result', (event, requestId, result) => {
    if (!isPrimaryWindowSender(event)) return;
    const pending = modelManagerCommands.get(requestId);
    if (pending) {
      clearTimeout(pending.timer); modelManagerCommands.delete(requestId); pending.resolve(result);
      if (pending.focusLibrary && result?.success && mainWindow && !mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show(); mainWindow.focus();
      }
    }
  });
  ipcMain.handle('model-manager-cancel-remote', (event, requestId) => {
    if (isPrimaryWindowSender(event)) modelRemoteTasks.get(requestId)?.abort();
  });
  ipcMain.handle('model-manager-hugging-face', async (event, args = {}) => {
    if (!isPrimaryWindowSender(event) || !modelManagerEnabled) return { success: false, error: 'Model Manager requires Pro or an active trial.' };
    if (modelStorage.isRemoving()) return { success: false, error: 'Model file removal is in progress.' };
    if (typeof args.requestId !== 'string' || !args.requestId || args.requestId.length > 128 || modelRemoteTasks.has(args.requestId)) return { success: false, error: 'Invalid Hugging Face request.' };
    const controller = new AbortController();
    modelRemoteTasks.set(args.requestId, controller);
    try { return { success: true, lookup: await lookupHuggingFaceModel(args, { signal: controller.signal }) }; }
    catch (error) { return { success: false, error: error.name === 'TimeoutError' ? 'Hugging Face request timed out.' : error.message, cancelled: controller.signal.aborted, retryAfterMs: error.retryAfterMs }; }
    finally { modelRemoteTasks.delete(args.requestId); }
  });
  ipcMain.handle('model-manager-hugging-face-watch', async (event, args = {}) => {
    if (!isPrimaryWindowSender(event) || !modelManagerEnabled) return { success: false, error: 'Model Manager requires Pro or an active trial.' };
    if (modelStorage.isRemoving()) return { success: false, error: 'Model file removal is in progress.' };
    if (typeof args.requestId !== 'string' || !args.requestId || args.requestId.length > 128 || modelRemoteTasks.has(args.requestId)) return { success: false, error: 'Invalid Hugging Face request.' };
    const controller = new AbortController(); modelRemoteTasks.set(args.requestId, controller);
    try { return { success: true, snapshot: await snapshotHuggingFaceModels(args, { signal: controller.signal }) }; }
    catch (error) { return { success: false, error: error.name === 'TimeoutError' ? 'Hugging Face request timed out.' : error.message, cancelled: controller.signal.aborted, retryAfterMs: error.retryAfterMs }; }
    finally { modelRemoteTasks.delete(args.requestId); }
  });
  ipcMain.handle('model-manager-remote', async (event, { kind, id, requestId } = {}) => {
    if (modelStorage.isRemoving()) return { success: false, error: 'Model file removal is in progress.' };
    if (!modelManagerEnabled) return { success: false, error: 'Model Manager requires Pro or an active trial.' };
    const validId = kind === 'hash' ? typeof id === 'string' && /^[0-9a-f]{64}$/i.test(id) : Number.isSafeInteger(id) && id > 0;
    if (!isPrimaryWindowSender(event) || !['model', 'version', 'examples', 'hash', 'cover'].includes(kind) || !validId || typeof requestId !== 'string') return { success: false, error: 'Invalid Civitai request.' };
    const controller = new AbortController();
    modelRemoteTasks.set(requestId, controller);
    const timer = setTimeout(() => controller.abort(), kind === 'examples' ? 120000 : 20000);
    try {
      const data = await fetchCivitaiJson(kind === 'model' ? `models/${id}` : kind === 'hash' ? `model-versions/by-hash/${id}` : `model-versions/${id}`, controller.signal);
      if (kind === 'model') {
        if (data.id !== id || !Array.isArray(data.modelVersions)) throw new Error('Invalid Civitai model response.');
        return { success: true, modelName: typeof data.name === 'string' ? data.name : String(id), versions: data.modelVersions.filter((version) => !version.status || version.status === 'Published').map((version) => normalizeRemoteVersion(version, id)) };
      }
      if ((kind !== 'hash' && data.id !== id) || !Number.isSafeInteger(data.id) || !Number.isSafeInteger(data.modelId) || data.modelId <= 0) throw new Error('Invalid Civitai version response.');
      if (kind === 'examples') {
        const examples = [];
        for (const [index, image] of (Array.isArray(data.images) ? data.images.slice(0, 60) : []).entries()) {
          if (controller.signal.aborted) throw new Error('Cancelled.');
          try {
            const bytes = await fetchCivitaiImage(image.url, controller.signal);
            const decoded = nativeImage.createFromBuffer(bytes);
            if (decoded.isEmpty()) continue;
            const preview = decoded.resize({ width: 768 }).toJPEG(85).toString('base64');
            examples.push({ id: `civitai:${id}:${image.id ?? index}`, origin: 'civitai', preview: await storeModelMedia(path.join(app.getPath('userData'), 'model-manager-user-data', 'media'), `data:image/jpeg;base64,${preview}`), caption: '', versionId: id });
          } catch (error) { if (controller.signal.aborted) throw error; }
        }
        return { success: true, examples };
      }
      const version = normalizeRemoteVersion(data, data.modelId);
      let coverImage;
      if (kind === 'cover') {
        const candidate = (Array.isArray(data.images) ? data.images : []).find((image) => image.url && (!image.type || image.type === 'image'));
        if (!candidate) throw new Error('This Civitai version has no available cover image.');
        const image = nativeImage.createFromBuffer(await fetchCivitaiImage(candidate.url, controller.signal));
        if (image.isEmpty()) throw new Error('Unable to decode the Civitai cover image.');
        coverImage = await storeModelMedia(path.join(app.getPath('userData'), 'model-manager-user-data', 'media'), `data:image/jpeg;base64,${image.resize({ width: 768 }).toJPEG(85).toString('base64')}`);
      }
      return { success: true, metadata: { modelId: data.modelId, versionId: data.id, modelName: typeof data.model?.name === 'string' ? data.model.name : '', versionName: version.name, baseModel: version.baseModel, description: version.description, publishedAt: version.publishedAt, createdAt: version.createdAt, trainedWords: Array.isArray(data.trainedWords) ? data.trainedWords.filter((word) => typeof word === 'string') : [], url: version.url, fetchedAt: Date.now(), coverImage, binding: kind === 'hash' ? 'hash' : 'manual' } };
    } catch (error) { return { success: false, error: error.message, retryAfterMs: error.retryAfterMs, notFound: error.status === 404, cancelled: controller.signal.aborted }; }
    finally { clearTimeout(timer); modelRemoteTasks.delete(requestId); }
  });
  ipcMain.handle('model-manager-import-media', async (event) => {
    if (!isPrimaryWindowSender(event)) return { success: false, error: 'Unauthorized media import.' };
    const result = await dialog.showOpenDialog(mainWindow, { title: 'Import model cover or example', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (result.canceled || !result.filePaths[0]) return { success: false, cancelled: true };
    try {
      const filePath = result.filePaths[0];
      if (!/\.(png|jpe?g|webp)$/i.test(filePath)) throw new Error('Choose a PNG, JPEG or WebP image.');
      if ((await fs.stat(filePath)).size > 32 * 1024 * 1024) throw new Error('Image exceeds the 32 MB import limit.');
      const image = nativeImage.createFromBuffer(await fs.readFile(filePath));
      if (image.isEmpty()) throw new Error('Unable to decode this image.');
      const size = image.getSize();
      const reduced = Math.max(size.width, size.height) > 768 ? image.resize(size.width >= size.height ? { width: 768 } : { height: 768 }) : image;
      return { success: true, preview: await storeModelMedia(path.join(app.getPath('userData'), 'model-manager-user-data', 'media'), `data:image/jpeg;base64,${reduced.toJPEG(85).toString('base64')}`), name: path.basename(filePath) };
    } catch (error) { return { success: false, error: error.message }; }
  });

  ipcMain.handle('model-library-set-roots', async (event, roots) => {
    if (!isPrimaryWindowSender(event)) return { success: false, error: 'Unauthorized sender.' };
    if (modelStorage.isRemoving() || modelManagerState?.progress?.kind === 'removal') return { success: false, error: 'File removal is in progress.' };
    modelStorage.invalidate();
    modelLibraryRootPaths.clear();
    for (const rootPath of Array.isArray(roots) ? roots : []) {
      if (typeof rootPath === 'string' && rootPath.trim()) modelLibraryRootPaths.add(normalizeAllowedPath(rootPath));
    }
    return { success: true };
  });

  ipcMain.handle('model-library-scan', async (event, sources) => {
    if (!isPrimaryWindowSender(event)) return { success: false, error: 'Unauthorized sender.' };
    try { return await modelStorage.runJob(async () => {
      modelStorage.invalidate();
      const requestedSources = Array.isArray(sources) ? sources.slice(0, 128) : [];
      const results = [];
      for (const source of requestedSources) results.push(await scanModelLibrarySource(source));
      for (const result of results) if (!result.error) for (const location of result.locations) {
        const relative = process.platform === 'win32' ? location.relativePath.toLowerCase() : location.relativePath;
        removedModelLocationIds.delete(`${result.sourceId}:${relative}`);
      }
      return { success: true, results };
    }); } catch (error) { return { success: false, error: error.message }; }
  });

  ipcMain.handle('model-library-read-metadata', async (event, filePath) => {
    if (!isModelLibraryRendererSender(event)) return { success: false, error: 'Unauthorized sender.' };
    try { return await modelStorage.runJob(async () => ({ success: true, metadata: await readModelLibrarySafetensorsMetadata(filePath) })); }
    catch (error) { return { success: false, error: error?.message || 'Unable to read safetensors metadata.' }; }
  });

  ipcMain.handle('model-library-hash', async (event, { filePath, requestId } = {}) => {
    if (!isModelLibraryRendererSender(event) || typeof requestId !== 'string' || !requestId) return { success: false, error: 'Invalid hash request.' };
    try { return await modelStorage.runJob(async () => ({ success: true, ...(await hashModelLibraryFile(filePath, requestId, event.sender)) })); }
    catch (error) { return { success: false, error: error?.message || 'Unable to hash model file.' }; }
  });

  ipcMain.handle('model-library-cancel-hash', async (event, requestId) => {
    if (!isModelLibraryRendererSender(event) || typeof requestId !== 'string') return { success: false, error: 'Invalid hash request.' };
    const task = modelLibraryHashTasks.get(requestId);
    if (task) task.cancelled = true;
    return { success: true };
  });

  ipcMain.handle('model-library-reveal-location', async (event, filePath) => {
    if (!isModelLibraryRendererSender(event) || !isModelLibraryPathAllowed(filePath)) return { success: false, error: 'This file is not in an approved model source.' };
    try { shell.showItemInFolder(path.resolve(filePath)); return { success: true }; }
    catch (error) { return { success: false, error: error?.message || 'Unable to reveal this file.' }; }
  });

  for (const [channel, operation, field] of [
    ['model-storage-overview', () => modelStorage.overview(), 'data'],
    ['prepare-model-removal', (args) => modelStorage.prepare(args), 'plan'],
    ['execute-model-removal', (args) => modelStorage.execute(args), 'result'],
  ]) ipcMain.handle(channel, async (event, args) => {
    if (!isPrimaryWindowSender(event) || !modelManagerEnabled) return { success: false, error: 'Model Manager requires Pro or an active trial in the main window.' };
    try { return { success: true, [field]: await operation(args) }; }
    catch (error) { return { success: false, error: error.message }; }
  });

  ipcMain.handle('show-save-dialog', async (event, options = {}) => {
    try {
      const parentWindow = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
      const result = parentWindow
        ? await dialog.showSaveDialog(parentWindow, options)
        : await dialog.showSaveDialog(options);
      if (result.canceled) {
        return { success: true, canceled: true };
      }
      if (result.filePath) {
        registerApprovedWriteFilePath(result.filePath);
      }
      return { success: true, canceled: false, path: result.filePath };
    } catch (error) {
      console.error('Error showing save dialog:', error);
      return { success: false, error: error.message };
    }
  });

  // Handle file deletion (move to trash)
  ipcMain.handle('trash-file', async (event, filePath, userDataContext = null) => {
    let trashAttempted = false;
    try {
      if (!isPathAllowed(filePath)) {
        console.error('SECURITY VIOLATION: Attempted to trash file outside of allowed directories.');
        return { success: false, error: 'Access denied: Cannot trash files outside of the allowed directories.' };
      }

      console.log('Attempting to trash file:', filePath);
      const coordinated = await executeWithStableIdentity({
        kind: 'delete',
        sourcePath: filePath,
        userDataContext: stableFileUserDataContext({
          legacyImageId: userDataContext?.legacyImageId,
          sourcePath: filePath,
        }),
        perform: async () => {
          if (isModel3DFileName(filePath)) {
            await trashModel3DWithSidecar(
              fs,
              (targetPath) => shell.trashItem(targetPath),
              filePath,
            );
          } else {
            trashAttempted = true;
            await shell.trashItem(filePath);
          }
        },
      });
      return { success: true, provenance: coordinated.provenance };
    } catch (error) {
      console.error('Error trashing file:', error);
      if (!trashAttempted && error?.trashAttempted !== true) {
        return { success: false, error: error.message };
      }
      const remainingPaths = Array.isArray(error?.remainingPaths)
        ? error.remainingPaths
        : [filePath];
      const safeRemainingPaths = remainingPaths.filter((targetPath) => isPathAllowed(targetPath));
      if (safeRemainingPaths.length !== remainingPaths.length || safeRemainingPaths.length === 0) {
        return { success: false, error: error.message };
      }
      let targetFiles;
      try {
        targetFiles = await Promise.all(safeRemainingPaths.map(async (targetPath) => {
          const stats = await fs.lstat(targetPath);
          return { path: targetPath, dev: stats.dev, ino: stats.ino };
        }));
      } catch (identityError) {
        return {
          success: false,
          error: `${error.message}. The preserved file scope could not be verified (${identityError.message}).`,
        };
      }
      const permanentDeleteToken = permanentDeleteGrants.issue(
        event.sender.id,
        filePath,
        targetFiles,
        error?.primaryDeleted === true,
        error?.provenanceOperationId ?? null,
      );
      return {
        success: false,
        error: error.message,
        permanentDeleteToken,
        primaryDeleted: error?.primaryDeleted === true,
        remainingFileCount: safeRemainingPaths.length,
      };
    }
  });

  ipcMain.handle('confirm-permanent-delete', async (event, { tokens } = {}) => {
    try {
      const grants = permanentDeleteGrants.inspect(tokens, event.sender.id);
      const targetPaths = [...new Set(grants.flatMap(
        (grant) => grant.targetFiles.map((target) => target.path),
      ))];
      if (targetPaths.some((targetPath) => !isPathAllowed(targetPath))) {
        throw new Error('Permanent-delete scope is no longer allowed');
      }
      const scopeLabel = grants.length === 1
        ? path.basename(grants[0].requestedPath)
        : `${grants.length} selected items (${targetPaths.length} files)`;
      const parentWindow = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
      const showMessageBox = (options) => parentWindow
        ? dialog.showMessageBox(parentWindow, options)
        : dialog.showMessageBox(options);
      const confirmed = await requestPermanentDeleteConfirmation(showMessageBox, {
        itemCount: grants.length,
        fileCount: targetPaths.length,
        scopeLabel,
      });
      if (!confirmed) {
        return { success: false, cancelled: true, deletedTokens: [], failedTokens: [] };
      }

      const authorizedGrants = permanentDeleteGrants.consume(tokens, event.sender.id);
      const deletedTokens = [];
      const failedTokens = [];
      const errors = [];
      for (const grant of authorizedGrants) {
        const coordinated = await continuePendingStableIdentityDelete({
          operationId: grant.provenanceOperationId,
          sourcePath: grant.requestedPath,
          perform: () => permanentlyDeleteGrantedFiles(fs, grant),
        });
        const result = coordinated.value;
        errors.push(...result.failures.map(
          (failure) => `${path.basename(failure.path)}: ${failure.error.message}`,
        ));
        const primaryStillPresent = result.failures.length > 0 && !result.primaryDeleted;
        (primaryStillPresent ? failedTokens : deletedTokens).push(grant.token);
      }
      if (errors.length > 0) {
        const partialFailureMessage = authorizedGrants.length === 1
          ? 'The item was deleted, but an associated file could not be permanently deleted.'
          : 'The selected items were deleted, but associated files could not be permanently deleted.';
        await showMessageBox({
          type: 'error',
          title: 'Permanent deletion failed',
          message: failedTokens.length === 0
            ? partialFailureMessage
            : failedTokens.length === 1
            ? 'One item could not be permanently deleted.'
            : `${failedTokens.length} items could not be permanently deleted.`,
          detail: `Files that could not be deleted were preserved.\n\n${errors.join('\n')}`,
          buttons: ['OK'],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        });
      }
      return {
        success: failedTokens.length === 0,
        cancelled: false,
        deletedTokens,
        failedTokens,
        error: errors.length > 0 ? errors.join('; ') : undefined,
      };
    } catch (error) {
      return {
        success: false,
        cancelled: false,
        deletedTokens: [],
        failedTokens: Array.isArray(tokens) ? tokens : [],
        error: error.message,
      };
    }
  });

  // Handle file renaming
  ipcMain.handle('rename-file', async (event, oldPath, newPath, userDataContext = null) => {
    try {
      if (!isAllowedOrInternal(oldPath) || !isRenameTargetAllowed(oldPath, newPath)) {
        console.error('SECURITY VIOLATION: Attempted to rename file outside of allowed directories.');
        return { success: false, error: 'Access denied: Cannot rename files outside of the allowed directories.' };
      }
      
      console.log('Attempting to rename file:', oldPath, 'to', newPath);
      if (
        path.normalize(oldPath) !== path.normalize(newPath)
        && isExternalResourceModel3DFileName(oldPath)
      ) {
        return {
          success: false,
          error: 'Renaming GLTF, OBJ, and FBX files is not available because these models can depend on sibling files.',
        };
      }
      const oldStats = await fs.lstat(oldPath);
      try {
        const targetStats = await fs.lstat(newPath);
        const isSameFile = oldStats.dev === targetStats.dev && oldStats.ino === targetStats.ino;
        if (!isSameFile) {
          return { success: false, error: 'A file with that name already exists.' };
        }
      } catch (error) {
        if (error?.code !== 'ENOENT') {
          throw error;
        }
      }

      const coordinated = await executeWithStableIdentity({
        kind: 'rename',
        sourcePath: oldPath,
        destinationPath: newPath,
        userDataContext: stableFileUserDataContext({
          legacyImageId: userDataContext?.legacyImageId,
          sourcePath: oldPath,
          destinationPath: newPath,
        }),
        perform: async () => {
          if (isModel3DFileName(oldPath)) {
            await renameModel3DWithSidecar(fs, oldPath, newPath);
          } else {
            await fs.rename(oldPath, newPath);
          }
        },
      });

      const normalizedOldAllowedPath = normalizeAllowedPath(oldPath);
      if (allowedDirectoryPaths.has(normalizedOldAllowedPath)) {
        allowedDirectoryPaths.delete(normalizedOldAllowedPath);
        allowedDirectoryPaths.add(normalizeAllowedPath(newPath));
      }

      return { success: true, provenance: coordinated.provenance };
    } catch (error) {
      console.error('Error renaming file:', error);
      return { success: false, error: error.message };
    }
  });

  // Handle show item in folder
  ipcMain.handle('show-item-in-folder', async (event, filePath) => {
    try {
      // Allow opening any folder/file that the user has access to via the OS dialogs
      // We removed the isPathAllowed check here because export destinations can be anywhere
      
      const normalizedFilePath = path.normalize(filePath);
      console.log('📂 Attempting to show item in folder:', normalizedFilePath);

      // Verify the path exists before trying to open or show it
      let stats;
      try {
        stats = await fs.stat(normalizedFilePath);
        console.log('✅ Path exists:', normalizedFilePath);
      } catch (accessError) {
        console.error('❌ Path does not exist:', normalizedFilePath, accessError);
        return { success: false, error: `Path does not exist: ${normalizedFilePath}` };
      }

      if (stats.isDirectory()) {
        const openError = await shell.openPath(normalizedFilePath);
        if (openError) {
          console.error('❌ shell.openPath failed for:', normalizedFilePath, openError);
          return { success: false, error: openError };
        }

        console.log('✅ shell.openPath called for directory:', normalizedFilePath);
        return { success: true };
      }

      shell.showItemInFolder(normalizedFilePath);
      console.log('✅ shell.showItemInFolder called for file:', normalizedFilePath);

      return { success: true };
    } catch (error) {
      console.error('❌ Error showing item in folder:', error);
      return { success: false, error: error.message };
    }
  });

  // Resolve the configured cache root in the trusted main process.
  ipcMain.handle('open-cache-location', async () => {
    try {
      const normalizedCachePath = await openAuthorizedCacheDirectory({
        getCacheRootPath,
        fsApi: fs,
        shellApi: shell,
      });
      console.log('📂 Opened cache directory:', normalizedCachePath);
      return { success: true };
    } catch (error) {
      console.error('❌ Error opening cache location:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('list-subfolders', async (event, folderPath) => {
    try {
      if (!isPathAllowed(folderPath)) {
        console.error('SECURITY VIOLATION: Attempted to list subfolders outside of allowed directories.');
        return { success: false, error: 'Access denied: Cannot list subfolders outside of the allowed directories.' };
      }

      const normalizedPath = path.normalize(folderPath);
      console.log('📂 Listing subfolders for:', normalizedPath);

      // Verify the folder exists
      try {
        const stats = await fs.stat(normalizedPath);
        if (!stats.isDirectory()) {
          console.error('❌ Path is not a directory:', normalizedPath);
          return { success: false, error: 'Path is not a directory' };
        }
      } catch (accessError) {
        console.error('❌ Folder does not exist:', normalizedPath, accessError);
        return { success: false, error: `Folder does not exist: ${normalizedPath}` };
      }

      // Read directory and include real directories plus symlinks/aliases that resolve to directories.
      const entries = await fs.readdir(normalizedPath, { withFileTypes: true });
      const subfolders = [];

      for (const entry of entries) {
        const entryPath = path.join(normalizedPath, entry.name);
        let isDirectory = entry.isDirectory();
        let realPath = entryPath;

        if (!isDirectory && entry.isSymbolicLink()) {
          try {
            const stats = await fs.stat(entryPath);
            isDirectory = stats.isDirectory();
            realPath = await fs.realpath(entryPath);
          } catch (error) {
            console.warn('Skipping inaccessible symlink while listing subfolders:', entryPath, error.message);
          }
        } else if (isDirectory) {
          try {
            realPath = await fs.realpath(entryPath);
          } catch {
            realPath = entryPath;
          }
        }

        if (isDirectory) {
          subfolders.push({
            name: entry.name,
            path: entryPath,
            realPath
          });
        }
      }

      console.log(`✅ Found ${subfolders.length} subfolders in ${normalizedPath}`);
      return { success: true, subfolders };
    } catch (error) {
      console.error('❌ Error listing subfolders:', error);
      return { success: false, error: error.message };
    }
  });

  // Create a new subfolder under an already-indexed root/subfolder. Used by the
  // "Create New Folder" action in the Move/Copy To panel. Validation mirrors
  // utils/folderName.ts; kept inline here because the main process cannot import
  // the renderer TS helper.
  ipcMain.handle('create-subfolder', async (event, { parentPath, folderName } = {}) => {
    try {
      if (typeof parentPath !== 'string' || typeof folderName !== 'string') {
        return { success: false, error: 'Invalid arguments.' };
      }

      if (!isPathAllowed(parentPath)) {
        console.error('SECURITY VIOLATION: Attempted to create a folder outside of allowed directories.');
        return { success: false, error: 'Access denied: Cannot create folders outside of the allowed directories.' };
      }

      const name = folderName.trim();
      const RESERVED = new Set([
        'con', 'prn', 'aux', 'nul',
        'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9',
        'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9',
      ]);
      // eslint-disable-next-line no-control-regex
      const illegal = new RegExp('[<>:"/\\\\|?*\\x00-\\x1f]');
      if (
        !name ||
        name === '.' ||
        name === '..' ||
        illegal.test(name) ||
        /[. ]$/.test(name) ||
        RESERVED.has(name.toLowerCase()) ||
        name.length > 255
      ) {
        return { success: false, error: 'Invalid folder name.' };
      }

      const normalizedParent = path.normalize(parentPath);

      // Verify the parent exists and is a directory.
      try {
        const stats = await fs.stat(normalizedParent);
        if (!stats.isDirectory()) {
          return { success: false, error: 'Parent path is not a directory.' };
        }
      } catch {
        return { success: false, error: 'Parent folder does not exist.' };
      }

      // The parent may be a symlink/alias (list-subfolders surfaces those as
      // selectable destinations, and an indexed root can itself be a symlink).
      // Validate by comparing the resolved parent against the resolved allowed
      // roots: this rejects a symlink that escapes the library's real tree while
      // still permitting a legitimately symlinked root whose target is not in the
      // textual allowlist.
      if (!(await isResolvedPathWithinAllowed(normalizedParent))) {
        console.error('SECURITY VIOLATION: Resolved parent folder is outside allowed directories.');
        return { success: false, error: 'Access denied: Cannot create folders outside of the allowed directories.' };
      }

      // Create under the parent as the user selected it (symlink-preserving, like
      // list-subfolders); the OS follows the link to the real target.
      const targetPath = path.join(normalizedParent, name);

      // Defense in depth: the target must stay directly inside the parent.
      const relative = path.relative(normalizedParent, targetPath);
      if (relative !== name || relative.startsWith('..') || path.isAbsolute(relative)) {
        return { success: false, error: 'Invalid folder name.' };
      }

      // Refuse to reuse an existing folder so the user gets clear feedback.
      try {
        await fs.access(targetPath);
        return { success: false, error: 'A folder with that name already exists.' };
      } catch {
        // Does not exist — good, proceed.
      }

      await fs.mkdir(targetPath);

      let realPath = targetPath;
      try {
        realPath = await fs.realpath(targetPath);
      } catch {
        realPath = targetPath;
      }

      console.log('📁 Created subfolder:', targetPath);
      return { success: true, folder: { name, path: targetPath, realPath } };
    } catch (error) {
      console.error('❌ Error creating subfolder:', error);
      return { success: false, error: error.message };
    }
  });

  // Handle manual update check
  ipcMain.handle('check-for-updates', async () => {
    if (!desktopRuntime.autoUpdateSupported) {
      return {
        success: false,
        errorCode: PORTABLE_UPDATE_ERROR,
        error: 'Portable builds must be updated manually from GitHub Releases.',
      };
    }
    if (!autoUpdater) {
      return { success: false, error: 'Auto-updater not available' };
    }
    try {
      console.log('Manual update check requested');
      isManualUpdateCheck = true;
      const result = await autoUpdater.checkForUpdates();
      // Reset the flag if successful, as 'update-available' or 'update-not-available' will handle UI
      // If it throws, the error handler will catch and reset the flag
      return { success: true, updateInfo: result.updateInfo };
    } catch (error) {
      console.error('Error checking for updates:', error);
      isManualUpdateCheck = false; // Reset on immediate error
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('download-update', async () => {
    if (process.platform === 'darwin') {
      try {
        await shell.openExternal(LATEST_RELEASE_URL);
        return { success: true, openedExternal: true };
      } catch (error) {
        return { success: false, error: error.message };
      }
    }
    if (!desktopRuntime.autoUpdateSupported) {
      return {
        success: false,
        errorCode: PORTABLE_UPDATE_ERROR,
        error: 'Portable builds must be updated manually from GitHub Releases.',
      };
    }
    if (!autoUpdater) {
      return { success: false, error: 'Auto-updater not available' };
    }

    try {
      console.log('User accepted update download - starting download...');
      isManualUpdateCheck = true;
      await autoUpdater.downloadUpdate();
      return { success: true };
    } catch (error) {
      console.error('Error downloading update:', error);
      isManualUpdateCheck = false;
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('install-update', async () => {
    if (process.platform === 'darwin') {
      return { success: false, error: 'macOS updates must be installed manually from GitHub Releases.' };
    }
    if (!desktopRuntime.autoUpdateSupported) {
      return {
        success: false,
        errorCode: PORTABLE_UPDATE_ERROR,
        error: 'Portable builds must be updated manually from GitHub Releases.',
      };
    }
    if (!autoUpdater) {
      return { success: false, error: 'Auto-updater not available' };
    }

    try {
      console.log('User chose to restart and install update');
      autoUpdater.quitAndInstall();
      return { success: true };
    } catch (error) {
      console.error('Error installing update:', error);
      return { success: false, error: error.message };
    }
  });

  // TEST ONLY: Simulate update available dialog
  ipcMain.handle('test-update-dialog', async () => {
    if (!isDev) {
      return { success: false, error: 'test-update-dialog is only available in development.' };
    }

    if (!mainWindow) {
      return { success: false, error: 'Main window not available' };
    }
    
    // Simulate update info
    const mockUpdateInfo = {
  version: '0.14.0',
      releaseNotes: `## [0.13.2] - Release

### Major Performance Improvements
- **3-5x Faster Loading**: Batch IPC operations reduce 1000+ calls to a single batch
- **40-60% Fewer Re-renders**: Granular Zustand selectors optimize component updates
- **Phase B Optimizations**: Metadata enrichment now ~13ms per file (down from ~30ms)
- **Smoother Navigation**: Bounded thumbnail queue with stale request cancellation

### New Features
- **Comparison Modes**: Slider and hover modes for side-by-side image comparison
- **Component Memoization**: Sidebar and preview components prevent unnecessary re-renders
- **Optimized Rendering**: Improved grid and table view performance for large datasets`
    };

    mainWindow.webContents.send('update-available-notification', buildUpdateNotificationPayload(mockUpdateInfo));

    return { success: true };
  });

  // Handle listing directory files
  ipcMain.handle('list-directory-files', async (event, { dirPath, recursive = false, provenanceRootPath = dirPath }) => {
    const scanStart = Date.now();
    try {
      if (!dirPath) {
        return { success: false, error: 'No directory path provided' };
      }
      const provenanceScanToken = provenanceIndexingEnabled && stableIdentityIndexer
        ? stableIdentityIndexer.beginScan(provenanceRootPath)
        : null;

      let imageFiles = [];
      let scanComplete = true;

      if (recursive) {
        const recursiveResult = await getFilesRecursively(dirPath, dirPath);
        imageFiles = recursiveResult.files;
        scanComplete = recursiveResult.complete;
      } else {
        const files = await fs.readdir(dirPath, { withFileTypes: true });
        imageFiles = await statMediaEntries(dirPath, files, dirPath);
      }

      console.log(`[list-directory-files] ${dirPath} (${recursive ? 'recursive' : 'flat'}) -> ${imageFiles.length} files in ${((Date.now() - scanStart) / 1000).toFixed(2)}s`);
      logMainPerf('list-directory-files:complete', {
        dirPath,
        recursive,
        files: imageFiles.length,
        durationMs: elapsedMs(scanStart),
      });

      if (provenanceIndexingEnabled && stableIdentityIndexer) {
        setImmediate(() => {
          void stableIdentityIndexer.indexScan({
            rootPath: provenanceRootPath,
            scanPath: dirPath,
            files: imageFiles,
            scanComplete,
            recursive,
            scanToken: provenanceScanToken,
            onBatch: (payload) => {
              if (!event.sender.isDestroyed()) event.sender.send('provenance-identities-assigned', payload);
            },
          }).catch((backfillError) => {
            console.warn('Provenance identity backfill failed; library indexing remains available.', backfillError);
          });
        });
      }

      return { success: true, files: imageFiles };
    } catch (error) {
      console.error('Error listing directory files:', error);
      logMainPerf('list-directory-files:error', {
        dirPath,
        recursive,
        errorCode: error.code,
        durationMs: elapsedMs(scanStart ?? Date.now()),
      });
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('provenance-backfill-control', (_event, action) => {
    if (!provenanceIndexingEnabled || !stableIdentityIndexer) return { success: false, enabled: false };
    if (action === 'pause') return { success: true, ...stableIdentityIndexer.pause() };
    if (action === 'resume') return { success: true, ...stableIdentityIndexer.resume() };
    return { success: false, enabled: true, error: 'Unsupported provenance backfill action.' };
  });

  const handleStableUserDataRequest = (operation) => {
    try {
      if (!stableIdentityUserDataService) throw new Error('Stable user-data service is unavailable.');
      return { success: true, value: operation(stableIdentityUserDataService) };
    } catch (error) {
      return {
        success: false,
        error: error?.message || String(error),
        code: error?.code || 'USER_DATA_OPERATION_FAILED',
        details: error?.details ?? null,
      };
    }
  };

  ipcMain.handle('stable-user-data-status', () => (
    stableIdentityUserDataService?.getStatus?.() ?? {
      initialized: false,
      authority: 'legacy',
      available: true,
      migrationEnabled: provenanceIndexingEnabled,
      indexingEnabled: provenanceIndexingEnabled,
    }
  ));
  ipcMain.handle('stable-user-data-sync', (_event, { entries } = {}) => (
    handleStableUserDataRequest((service) => service.syncLegacyBatch(entries))
  ));
  ipcMain.handle('stable-user-data-mutate', (_event, input) => (
    handleStableUserDataRequest((service) => service.mutate(input))
  ));
  ipcMain.handle('stable-user-data-reserve-legacy-mutation', (_event, input) => (
    handleStableUserDataRequest((service) => service.reserveLegacyMutation(input))
  ));
  ipcMain.handle('stable-user-data-finalize-legacy-mutation', (_event, input) => (
    handleStableUserDataRequest((service) => service.finalizeLegacyMutation(input))
  ));
  ipcMain.handle('stable-user-data-complete-legacy-scan', () => (
    handleStableUserDataRequest((service) => service.completeLegacyScan())
  ));
  ipcMain.handle('stable-user-data-global-tag-mutation', (_event, input) => (
    handleStableUserDataRequest((service) => service.mutateAnnotationTagGlobally(input))
  ));
  ipcMain.handle('stable-user-data-tag-counts', () => (
    handleStableUserDataRequest((service) => service.getTagCounts())
  ));

  const handleSavedPromptRequest = (operation) => {
    try {
      return { success: true, data: provenanceRepositoryLifecycle.run(operation) };
    } catch (error) {
      return {
        success: false,
        error: error?.message || String(error),
        errorCode: error?.code || 'SAVED_PROMPT_OPERATION_FAILED',
      };
    }
  };
  const notifySavedPromptsChanged = () => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send('saved-prompts:changed');
    }
  };

  registerComparisonIpc({ ipcMain, BrowserWindow, settingsWindows: comparisonSettingsWindows, getTitle: () => formatMessage(appLanguage, 'comparison.windowTitle'), getMainWindow: () => mainWindow, preloadPath: path.join(__dirname, 'preload.js'), indexPath: path.join(__dirname, 'dist', 'index.html'), isDev, configureNavigation: configureDetachedViewerNavigationHandlers });
  const readBoardMediaMetadata = async (filePath) => {
    try {
      const metadata = await readMediaMetadataWithFfprobe(filePath);
      return metadata;
    } catch (error) {
      const extension = typeof filePath === 'string' ? path.extname(filePath).toLowerCase() : '';
      if (extension === '.mp4' || extension === '.mov' || extension === '.m4v') {
        const basic = await readBasicMp4Metadata(filePath).catch(() => null);
        if (basic) {
          return {
            comment: basic.comment,
            prompt: basic.prompt,
            workflow: basic.workflow,
            video: {
              frame_rate: null,
              frame_count: null,
              duration_seconds: basic.duration_seconds,
              width: basic.width,
              height: basic.height,
              codec: null,
              format: 'mp4',
            },
            audio: null,
          };
        }
      }
      throw error;
    }
  };
  const generateBoardThumbnail = async ({ filePath, maxEdge = 320, quality = 82 }) => {
    let image;
    if (typeof nativeImage.createThumbnailFromPath === 'function') {
      image = await nativeImage.createThumbnailFromPath(filePath, { width: maxEdge, height: maxEdge });
    } else {
      image = nativeImage.createFromPath(filePath);
    }
    if (!image || image.isEmpty()) throw new Error('Failed to decode image for thumbnail generation.');
    const { width, height } = image.getSize();
    const safeWidth = Math.max(1, width || maxEdge);
    const safeHeight = Math.max(1, height || maxEdge);
    const scale = Math.min(1, maxEdge / Math.max(safeWidth, safeHeight));
    const resizedImage = scale < 1
      ? image.resize({ width: Math.max(1, Math.round(safeWidth * scale)), height: Math.max(1, Math.round(safeHeight * scale)), quality: 'better' })
      : image;
    const lowerExt = path.extname(filePath).toLowerCase();
    const preserveAlpha = lowerExt === '.png' || lowerExt === '.webp' || lowerExt === '.gif';
    if (preserveAlpha) return { data: resizedImage.toPNG(), mimeType: 'image/png' };
    const jpegQuality = Math.max(1, Math.min(100, Math.round(quality)));
    return { data: resizedImage.toJPEG(jpegQuality), mimeType: 'image/jpeg' };
  };
  boardPersistence = registerBoardIpc({
    ipcMain,
    app,
    dialog,
    BrowserWindow,
    clipboard: electron.clipboard,
    getMainWindow: () => mainWindow,
    externalAccess: boardExternalAccess,
    buildBoardMediaUrl: buildBoardMediaProtocolUrl,
    readMediaMetadata: readBoardMediaMetadata,
    readModel3DMetadata,
    generateThumbnail: generateBoardThumbnail,
    getExrRuntime: () => exrRuntime,
  });
  const isBoardMainSender = event => mainWindow && !mainWindow.isDestroyed()
    && event.sender === mainWindow.webContents && event.senderFrame === mainWindow.webContents.mainFrame;
  ipcMain.on('boards:dirty', (event, dirty) => {
    if (isBoardMainSender(event)) boardCloseCoordinator.markDirty(dirty);
  });
  ipcMain.on('boards:flush-acknowledged', (event, requestId, result) => {
    if (isBoardMainSender(event)) boardCloseCoordinator.acknowledge(requestId, result);
  });

  ipcMain.handle('saved-prompts:list', () => (
    handleSavedPromptRequest((repository) => repository.listSavedPrompts())
  ));
  ipcMain.handle('prompt-library:list', () => handleSavedPromptRequest((repository) => repository.listPromptLibrary()));
  ipcMain.handle('prompt-library:mutate', (_event, input) => {
    const result = handleSavedPromptRequest((repository) => repository.mutatePromptLibrary(input));
    if (result.success) notifySavedPromptsChanged();
    return result;
  });
  ipcMain.handle('prompt-library:resolve-preview', (_event, kind, id) => {
    const result = handleSavedPromptRequest((repository) => repository.resolvePromptLibraryPreview(kind, id));
    if (result.success && result.data.status === 'available') promptPreviewPaths.add(path.resolve(result.data.absolutePath));
    return result;
  });
  ipcMain.handle('prompt-library:choose-preview', async (event) => {
    try {
      const parent = BrowserWindow.fromWebContents(event.sender);
      const options = { title: 'Link prompt preview', properties: ['openFile'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'] }] };
      const choice = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
      if (choice.canceled || !choice.filePaths[0]) return { success: true, data: null };
      const filePath = choice.filePaths[0];
      const stat = await fs.stat(filePath);
      return { success: true, data: { kind: 'path', pathAtSave: { directoryPath: path.dirname(filePath), relativePath: path.basename(filePath), fileSize: stat.size, contentModifiedMs: stat.mtimeMs } } };
    } catch (error) { return { success: false, error: error.message }; }
  });
  ipcMain.handle('saved-prompts:save', (_event, input) => {
    const result = handleSavedPromptRequest((repository) => repository.savePrompt(input));
    if (result.success && result.data.status === 'saved') notifySavedPromptsChanged();
    return result;
  });
  ipcMain.handle('saved-prompts:remove', (_event, id) => {
    const result = handleSavedPromptRequest((repository) => repository.removeSavedPrompt(id));
    if (result.success && result.data.removed) notifySavedPromptsChanged();
    return result;
  });
  ipcMain.handle('saved-prompts:resolve-source', (_event, id) => (
    handleSavedPromptRequest((repository) => repository.resolveSavedPromptSource(id))
  ));

  // ============================================================
  // File Watching Handlers
  // ============================================================

  ipcMain.handle('start-watching-directory', async (event, args) => {
    const { directoryId, dirPath } = args;

    if (!directoryId || !dirPath) {
      return { success: false, error: 'Missing required parameters' };
    }

    // Validar se o path está permitido
    if (!isPathAllowed(dirPath)) {
      return { success: false, error: 'Path not allowed' };
    }

    const mainWindow = BrowserWindow.getAllWindows()[0];
    if (!mainWindow) {
      return { success: false, error: 'No window available' };
    }

    return fileWatcher.startWatching(directoryId, dirPath, mainWindow, {
      onFilesObserved: (payload) => stableIdentityFileOperationCoordinator?.observeWatcherFiles(payload),
      onPathsRemoved: (payload) => stableIdentityFileOperationCoordinator?.observeWatcherRemovals(payload),
    });
  });

  ipcMain.handle('stop-watching-directory', async (event, args) => {
    const { directoryId } = args;

    if (!directoryId) {
      return { success: false, error: 'Missing directoryId' };
    }

    return fileWatcher.stopWatching(directoryId);
  });

  ipcMain.handle('get-watcher-status', async (event, args) => {
    const { directoryId } = args;

    if (!directoryId) {
      return { success: false, active: false };
    }

    const status = fileWatcher.getWatcherStatus(directoryId);
    return { success: true, ...status };
  });

  ipcMain.on('log-media-playback-event', (_event, payload) => {
    logProcessEvent(sanitizeMediaPlaybackDiagnostics(payload));
  });

  // Handle reading file content
  ipcMain.handle('resolve-media-url', async (event, filePath) => {
    if (typeof filePath === 'string' && path.extname(filePath).toLowerCase() === '.exr') return { success: false, error: 'EXR files require the color-managed preview service.' };
    let safeDetails = { fileName: null, extension: null, mimeType: null, fileSize: null };
    try {
      if (!filePath) {
        logProcessEvent({
          kind: 'resolve-media-url',
          status: 'failed',
          errorType: 'MISSING_PATH',
        });
        return { success: false, error: 'No file path provided' };
      }

      const normalizedFilePath = path.resolve(filePath);
      safeDetails = await getSafeFileDetails(normalizedFilePath);
      if (!isReadPathAllowed(normalizedFilePath)) {
        console.error('SECURITY VIOLATION: Attempted to resolve media URL outside of allowed directories.');
        console.error('  [resolve-media-url] Requested path:', filePath);
        console.error('  [resolve-media-url] Normalized path:', normalizedFilePath);
        console.error('  [resolve-media-url] Allowed directories:', Array.from(allowedDirectoryPaths));
        logProcessEvent({
          kind: 'resolve-media-url',
          status: 'failed',
          errorType: 'PERMISSION_DENIED',
          ...safeDetails,
        });
        return { success: false, error: 'Access denied', errorType: 'PERMISSION_DENIED' };
      }

      await fs.access(normalizedFilePath);
      logProcessEvent({
        kind: 'resolve-media-url',
        status: 'success',
        ...safeDetails,
      });
      return { success: true, url: buildMediaProtocolUrl(normalizedFilePath) };
    } catch (error) {
      const isFileNotFound = error.code === 'ENOENT' || error.message?.includes('no such file');
      const isPermissionError = error.code === 'EACCES' || error.code === 'EPERM';

      if (!isFileNotFound) {
        console.error('Error resolving media URL:', filePath, error);
      }

      logProcessEvent({
        kind: 'resolve-media-url',
        status: 'failed',
        errorType: isFileNotFound ? 'FILE_NOT_FOUND' : (isPermissionError ? 'PERMISSION_ERROR' : 'UNKNOWN_ERROR'),
        errorCode: error.code,
        errorMessage: redactDiagnosticText(error.message),
        ...safeDetails,
      });

      return {
        success: false,
        error: error.message,
        errorType: isFileNotFound ? 'FILE_NOT_FOUND' : (isPermissionError ? 'PERMISSION_ERROR' : 'UNKNOWN_ERROR'),
        errorCode: error.code,
      };
    }
  });

  ipcMain.handle('read-file', async (event, filePath) => {
    if (typeof filePath === 'string' && path.extname(filePath).toLowerCase() === '.exr') return { success: false, error: 'EXR originals are not read into the renderer.' };
    try {
      if (!filePath) {
        return { success: false, error: 'No file path provided' };
      }

      if (!isReadPathAllowed(filePath)) {
        console.error('SECURITY VIOLATION: Attempted to read file outside of allowed directories.');
        console.error('  [read-file] Requested path:', filePath);
        console.error('  [read-file] Normalized path:', path.normalize(filePath));
        console.error('  [read-file] Allowed directories:', Array.from(allowedDirectoryPaths));
        return { success: false, error: 'Access denied', errorType: 'PERMISSION_DENIED' };
      }

      const data = await fs.readFile(filePath);
      // console.log('Read file:', filePath, 'Size:', data.length); // Commented out to reduce console noise

      return { success: true, data: data };
    } catch (error) {
      // Classify the error type for better handling in the frontend
      const isFileNotFound = error.code === 'ENOENT' || error.message?.includes('no such file');
      const isPermissionError = error.code === 'EACCES' || error.code === 'EPERM';

      // Only log non-ENOENT errors to avoid spam when cache is stale
      if (!isFileNotFound) {
        console.error('Error reading file:', filePath, error);
      }

      return {
        success: false,
        error: error.message,
        errorType: isFileNotFound ? 'FILE_NOT_FOUND' : (isPermissionError ? 'PERMISSION_ERROR' : 'UNKNOWN_ERROR'),
        errorCode: error.code
      };
    }
  });

  // Provenance fingerprints are deliberately on-demand. The main process streams
  // the selected file so large media files never cross into renderer memory.
  ipcMain.on('cancel-hash-file-sha256', (event, requestId) => {
    cancelFingerprintRequest(event.sender.id, requestId);
  });

  ipcMain.handle('hash-file-sha256', async (event, args) => {
    const filePath = args?.filePath;
    const requestId = args?.requestId;
    let controller;
    let requestKey;
    let abortOnDestroyed;
    try {
      if (!filePath || typeof requestId !== 'string' || !requestId) {
        return { success: false, error: 'Invalid fingerprint request' };
      }

      if (!isReadPathAllowed(filePath)) {
        return { success: false, error: 'Access denied', errorType: 'PERMISSION_DENIED' };
      }

      requestKey = fingerprintRequestKey(event.sender.id, requestId);
      activeFingerprintRequests.get(requestKey)?.abort();
      controller = new AbortController();
      activeFingerprintRequests.set(requestKey, controller);
      abortOnDestroyed = () => controller.abort();
      event.sender.once('destroyed', abortOnDestroyed);

      const sha256 = await hashFileSha256(filePath, { signal: controller.signal });
      return { success: true, sha256 };
    } catch (error) {
      const errorCode = error?.code;
      const errorType = error?.name === 'AbortError' || errorCode === 'ABORT_ERR'
        ? 'CANCELLED'
        : errorCode === 'ENOENT'
        ? 'FILE_NOT_FOUND'
        : (errorCode === 'EACCES' || errorCode === 'EPERM')
          ? 'PERMISSION_DENIED'
          : 'READ_ERROR';
      return { success: false, error: error?.message || 'Failed to calculate SHA-256.', errorType, errorCode };
    } finally {
      if (abortOnDestroyed && !event.sender.isDestroyed()) {
        event.sender.removeListener('destroyed', abortOnDestroyed);
      }
      if (requestKey && activeFingerprintRequests.get(requestKey) === controller) {
        activeFingerprintRequests.delete(requestKey);
      }
    }
  });

  const handleReadMediaMetadata = async (args) => {
    let filePath;
    try {
      filePath = args?.filePath;
      if (!filePath) {
        return { success: false, error: 'No file path provided' };
      }

      if (!isReadPathAllowed(filePath)) {
        console.error('SECURITY VIOLATION: Attempted to read file outside of allowed directories.');
        console.error('  [read-video-metadata] Requested path:', filePath);
        console.error('  [read-video-metadata] Normalized path:', path.normalize(filePath));
        console.error('  [read-video-metadata] Allowed directories:', Array.from(allowedDirectoryPaths));
        return { success: false, error: 'Access denied', errorType: 'PERMISSION_DENIED' };
      }

      const metadata = await readMediaMetadataWithFfprobe(filePath);
      return { success: true, ...metadata };
    } catch (error) {
      const isBinaryMissing = error?.code === 'ENOENT' || error?.message?.includes('ffprobe');
      const extension = typeof filePath === 'string' ? path.extname(filePath).toLowerCase() : '';
      if (extension === '.mp4' || extension === '.mov' || extension === '.m4v') {
        try {
          const basic = await readBasicMp4Metadata(filePath);
          if (basic) {
            return {
              success: true,
              comment: basic.comment,
              prompt: basic.prompt,
              workflow: basic.workflow,
              video: {
                frame_rate: null,
                frame_count: null,
                duration_seconds: basic.duration_seconds,
                width: basic.width,
                height: basic.height,
                codec: null,
                format: 'mp4',
              },
              audio: null,
            };
          }
        } catch {
          // Return the original ffprobe failure below.
        }
      }
      return {
        success: false,
        error: isBinaryMissing ? 'FFPROBE_NOT_FOUND' : (error?.message || String(error)),
      };
    }
  };

  ipcMain.handle('read-media-metadata', async (event, args) => handleReadMediaMetadata(args));
  ipcMain.handle('read-video-metadata', async (event, args) => handleReadMediaMetadata(args));
  ipcMain.handle('read-model3d-metadata', async (_event, { filePath }) => {
    try {
      const normalizedPath = path.resolve(filePath || '');
      if (!filePath || !isModel3DFileName(normalizedPath) || !isReadPathAllowed(normalizedPath)) {
        return { success: false, error: 'Access denied' };
      }
      const result = await readModel3DMetadata(normalizedPath);
      return { success: true, ...result };
    } catch (error) {
      return { success: false, error: error?.message || String(error) };
    }
  });

  // Handle getting skipped versions
  ipcMain.handle('get-skipped-versions', () => {
    return { success: true, skippedVersions: Array.from(skippedVersions) };
  });

  // Handle clearing skipped versions
  ipcMain.handle('clear-skipped-versions', () => {
    const count = skippedVersions.size;
    skippedVersions.clear();
    console.log('Cleared', count, 'skipped versions');
    return { success: true, clearedCount: count };
  });

  // Handle skipping a specific version
  ipcMain.handle('skip-version', (event, version) => {
    if (version) {
      skippedVersions.add(version);
      console.log('Manually skipped version:', version);
      return { success: true };
    }
    return { success: false, error: 'Version not provided' };
  });

  // Handle toggling fullscreen
  ipcMain.handle('toggle-fullscreen', (event) => {
    const targetWindow = BrowserWindow.fromWebContents(event.sender);
    if (targetWindow && !targetWindow.isDestroyed()) {
      targetWindow.setFullScreen(!targetWindow.isFullScreen());
      return { success: true, isFullscreen: targetWindow.isFullScreen() };
    }
    return { success: false, error: 'Main window not available' };
  });

  ipcMain.handle('get-fullscreen-state', (event) => {
    const targetWindow = BrowserWindow.fromWebContents(event.sender);
    if (targetWindow && !targetWindow.isDestroyed()) {
      return { success: true, isFullscreen: targetWindow.isFullScreen() };
    }
    return { success: false, error: 'Main window not available' };
  });

  ipcMain.handle('set-fullscreen', (event, isFullscreen) => {
    const targetWindow = BrowserWindow.fromWebContents(event.sender);
    if (targetWindow && !targetWindow.isDestroyed()) {
      const nextFullscreenState = Boolean(isFullscreen);
      if (targetWindow.isFullScreen() !== nextFullscreenState) {
        targetWindow.setFullScreen(nextFullscreenState);
      }
      return { success: true, isFullscreen: targetWindow.isFullScreen() };
    }
    return { success: false, error: 'Main window not available' };
  });

  const DEFAULT_FULL_READ_MAX_FILE_BYTES = 32 * 1024 * 1024;
  const DEFAULT_FULL_READ_MAX_TOTAL_BYTES = 96 * 1024 * 1024;

  // Handle reading multiple files in a batch
  ipcMain.handle('read-files-batch', async (event, batchArgs) => {
    try {
      const filePaths = Array.isArray(batchArgs)
        ? batchArgs
        : Array.isArray(batchArgs?.filePaths)
          ? batchArgs.filePaths
          : [];
      const maxFileBytes = Array.isArray(batchArgs)
        ? DEFAULT_FULL_READ_MAX_FILE_BYTES
        : Math.max(1, Math.floor(batchArgs?.maxFileBytes ?? DEFAULT_FULL_READ_MAX_FILE_BYTES));
      const maxTotalBytes = Array.isArray(batchArgs)
        ? Number.POSITIVE_INFINITY
        : Math.max(1, Math.floor(batchArgs?.maxTotalBytes ?? DEFAULT_FULL_READ_MAX_TOTAL_BYTES));
      const reason = Array.isArray(batchArgs) ? undefined : batchArgs?.reason;

      if (filePaths.length === 0) {
        return { success: false, error: 'No file paths provided' };
      }

      // --- SECURITY CHECK ---
      for (const filePath of filePaths) {
        if (!isPathAllowed(filePath)) {
          console.error('SECURITY VIOLATION: Attempted to read file outside of allowed directories.');
          console.error('  Requested path:', filePath);
          console.error('  Normalized path:', path.normalize(filePath));
          console.error('  Allowed directories:', Array.from(allowedDirectoryPaths));
          return { success: false, error: 'Access denied: Cannot read files outside of the allowed directories.' };
        }
      }
      // --- END SECURITY CHECK ---

      let scheduledBytes = 0;
      let skippedByLimit = 0;
      const limitedReadPlan = await Promise.all(filePaths.map(async (filePath) => {
        if (path.extname(filePath).toLowerCase() === '.exr') return { filePath, skip: { success: false, path: filePath, error: 'EXR requires native inspection.', errorType: 'UNSUPPORTED_FORMAT', errorCode: 'EXR_NATIVE_ONLY' } };
        try {
          const stats = await fs.stat(filePath);
          const fileSize = stats.size ?? 0;

          if (fileSize > maxFileBytes) {
            skippedByLimit += 1;
            return {
              filePath,
              skip: {
                success: false,
                path: filePath,
                error: 'Skipped full read: file too large for IPC batch',
                errorType: 'FILE_TOO_LARGE',
                errorCode: 'IPC_FULL_READ_LIMIT',
              },
            };
          }

          if (scheduledBytes + fileSize > maxTotalBytes) {
            skippedByLimit += 1;
            return {
              filePath,
              skip: {
                success: false,
                path: filePath,
                error: 'Skipped full read: batch byte budget exceeded',
                errorType: 'BATCH_BYTE_LIMIT',
                errorCode: 'IPC_FULL_READ_LIMIT',
              },
            };
          }

          scheduledBytes += fileSize;
          return { filePath };
        } catch (error) {
          return {
            filePath,
            skip: {
              success: false,
              path: filePath,
              error: error.message,
              errorType: error.code === 'ENOENT' ? 'FILE_NOT_FOUND' : 'UNKNOWN_ERROR',
              errorCode: error.code,
            },
          };
        }
      }));

      if (skippedByLimit > 0) {
        console.warn('[read-files-batch] skipped oversized full reads', {
          reason: reason ?? 'unspecified',
          requested: filePaths.length,
          skipped: skippedByLimit,
          maxFileBytes,
          maxTotalBytes: Number.isFinite(maxTotalBytes) ? maxTotalBytes : null,
        });
      }

      const promises = limitedReadPlan.map((entry) => (
        entry.skip ? Promise.resolve(entry.skip) : fs.readFile(entry.filePath)
      ));
      const results = await Promise.allSettled(promises);

      const data = results.map((result, index) => {
        const planEntry = limitedReadPlan[index];
        if (result.status === 'fulfilled') {
          if (planEntry.skip) {
            return result.value;
          }
          return { success: true, data: result.value, path: filePaths[index] };
        } else {
          if (!result.reason.message?.includes('ENOENT')) {
            console.error('Error reading file in batch:', filePaths[index], result.reason);
          }
          return { success: false, error: result.reason.message, path: filePaths[index] };
        }
      });

      return { success: true, files: data };
    } catch (error) {
      console.error('Error in read-files-batch handler:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('read-files-head-batch', async (event, { filePaths, maxBytes, asynchronous }) => {
    const start = performance.now();
    try {
      if (!Array.isArray(filePaths) || filePaths.length === 0) {
        return { success: false, error: 'No file paths provided' };
      }

      // --- SECURITY CHECK ---
      for (const filePath of filePaths) {
        if (!isPathAllowed(filePath)) {
          console.error('SECURITY VIOLATION: Attempted to read file outside of allowed directories.');
          console.error('  Requested path:', filePath);
          console.error('  Normalized path:', path.normalize(filePath));
          console.error('  Allowed directories:', Array.from(allowedDirectoryPaths));
          return { success: false, error: 'Access denied: Cannot read files outside of the allowed directories.' };
        }
      }
      // --- END SECURITY CHECK ---

      const FALLBACK_HEAD_BYTES = 256 * 1024;
      const MAX_HEAD_BYTES = 2 * 1024 * 1024;
      const requestedBytes = typeof maxBytes === 'number' ? maxBytes : FALLBACK_HEAD_BYTES;
      const safeBytes = Math.max(1, Math.min(requestedBytes, MAX_HEAD_BYTES));

      if (asynchronous === true) {
        const files = await mapWithConcurrency(filePaths, 4, async filePath => {
          try {
            const handle = await fs.open(filePath, 'r');
            try {
              const buffer = Buffer.allocUnsafe(safeBytes);
              const { bytesRead } = await handle.read(buffer, 0, safeBytes, 0);
              return { success: true, data: buffer.subarray(0, bytesRead), bytesRead, path: filePath };
            } finally {
              await handle.close();
            }
          } catch (error) {
            return { success: false, error: error.message, path: filePath };
          }
        });
        return { success: true, files };
      }

      // Use Synchronous operations to bypass UV Threadpool overhead
      // This emulates the performance characteristics of PowerShell/CMD
      const results = new Array(filePaths.length);
      
      let totalOpenTime = 0;
      let totalReadTime = 0;

      for (let i = 0; i < filePaths.length; i++) {
        const filePath = filePaths[i];
        
        // Yield every 5 files to prevent Main Process freeze
        if (i > 0 && i % 5 === 0) {
            await new Promise(resolve => setImmediate(resolve));
        }

        try {
            const t0 = performance.now();
            const fd = fsSync.openSync(filePath, 'r');
            const t1 = performance.now();
            totalOpenTime += (t1 - t0);

            try {
                const buffer = Buffer.allocUnsafe(safeBytes);
                // readSync returns bytesRead directly
                const bytesRead = fsSync.readSync(fd, buffer, 0, safeBytes, 0);
                const t2 = performance.now();
                totalReadTime += (t2 - t1);
                
                results[i] = { status: 'fulfilled', value: { success: true, data: buffer.subarray(0, bytesRead), bytesRead, path: filePath } };
            } finally {
                fsSync.closeSync(fd);
            }
        } catch (error) {
            results[i] = { status: 'rejected', reason: error };
        }
      }

      console.log(`[Main] Batch(${filePaths.length}) - Sync Open: ${totalOpenTime.toFixed(1)}ms, Sync Read: ${totalReadTime.toFixed(1)}ms`);

      const data = results.map((result, index) => {
        if (result.status === 'fulfilled') {
          return result.value;
        }
        if (!result.reason.message?.includes('ENOENT')) {
          console.error('Error reading file head in batch:', filePaths[index], result.reason);
        }
        return { success: false, error: result.reason.message, path: filePaths[index] };
      });

      const response = { 
        success: true, 
        files: data,
        debug: {
          totalTime: performance.now() - start,
          openTime: totalOpenTime,
          readTime: totalReadTime,
          avgPerFile: (totalOpenTime + totalReadTime) / filePaths.length,
          concurrency: 1
        }
      };
      
      return response;
    } catch (error) {
      console.error('Error in read-files-head-batch handler:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('read-files-tail-batch', async (event, { filePaths, maxBytes }) => {
    try {
      if (!Array.isArray(filePaths) || filePaths.length === 0) {
        return { success: false, error: 'No file paths provided' };
      }

      // --- SECURITY CHECK ---
      for (const filePath of filePaths) {
        if (!isPathAllowed(filePath)) {
          console.error('SECURITY VIOLATION: Attempted to read file outside of allowed directories.');
          console.error('  Requested path:', filePath);
          console.error('  Normalized path:', path.normalize(filePath));
          console.error('  Allowed directories:', Array.from(allowedDirectoryPaths));
          return { success: false, error: 'Access denied: Cannot read files outside of the allowed directories.' };
        }
      }
      // --- END SECURITY CHECK ---

      const FALLBACK_TAIL_BYTES = 256 * 1024;
      const MAX_TAIL_BYTES = 2 * 1024 * 1024;
      const requestedBytes = typeof maxBytes === 'number' ? maxBytes : FALLBACK_TAIL_BYTES;
      const safeBytes = Math.max(1, Math.min(requestedBytes, MAX_TAIL_BYTES));

      const promises = filePaths.map(async (filePath) => {
        const handle = await fs.open(filePath, 'r');
        try {
          const stats = await handle.stat();
          const fileSize = stats.size ?? 0;
          const readSize = Math.min(safeBytes, fileSize);
          const start = Math.max(0, fileSize - readSize);
          const buffer = Buffer.allocUnsafe(readSize);
          const { bytesRead } = await handle.read(buffer, 0, readSize, start);
          return { success: true, data: buffer.subarray(0, bytesRead), bytesRead, path: filePath };
        } finally {
          await handle.close();
        }
      });
      const results = await Promise.allSettled(promises);

      const data = results.map((result, index) => {
        if (result.status === 'fulfilled') {
          return result.value;
        }
        if (!result.reason.message?.includes('ENOENT')) {
          console.error('Error reading file tail in batch:', filePaths[index], result.reason);
        }
        return { success: false, error: result.reason.message, path: filePaths[index] };
      });

      return { success: true, files: data };
    } catch (error) {
      console.error('Error in read-files-tail-batch handler:', error);
      return { success: false, error: error.message };
    }
  });

  // Handle copying image to clipboard
  ipcMain.handle('copy-image-to-clipboard', async (event, filePath) => {
    try {
      if (!filePath) {
        return { success: false, error: 'No file path provided' };
      }

      // --- SECURITY CHECK ---
      if (!isPathAllowed(filePath)) {
        console.error('SECURITY VIOLATION: Attempted to copy file outside of allowed directories.');
        return { success: false, error: 'Access denied: Cannot copy files outside of the allowed directories.' };
      }
      // --- END SECURITY CHECK ---

      const image = nativeImage.createFromPath(filePath);
      if (image.isEmpty()) {
        return { success: false, error: 'Failed to load image from path' };
      }

      const png = new Blob([image.toPNG()], { type: 'image/png' });
      await electron.clipboard.write([new electron.ClipboardItem({ 'image/png': png })]);
      return { success: true };
    } catch (error) {
      console.error('Error copying image to clipboard:', error);
      return { success: false, error: error.message };
    }
  });

  // Handle copying text to clipboard (avoids the renderer's "Document is not focused" error)
  ipcMain.handle('copy-text-to-clipboard', async (event, text) => {
    try {
      if (typeof text !== 'string') {
        return { success: false, error: 'No text provided' };
      }

      await electron.clipboard.writeText(text);
      return { success: true };
    } catch (error) {
      console.error('Error copying text to clipboard:', error);
      return { success: false, error: error.message };
    }
  });

  // Handle getting file statistics (creation date, etc.)
  ipcMain.handle('get-file-stats', async (event, filePath) => {
    try {
      if (!filePath) {
        return { success: false, error: 'No file path provided' };
      }

      // --- SECURITY CHECK ---
      if (!isReadPathAllowed(filePath)) {
        console.error('SECURITY VIOLATION: Attempted to get stats for file outside of allowed directories.');
        return { success: false, error: 'Access denied: Cannot get stats for files outside of the selected directory.' };
      }
      // --- END SECURITY CHECK ---

      const stats = await fs.stat(filePath);
      return {
        success: true,
        stats: {
          size: stats.size,
          birthtime: stats.birthtime,
          birthtimeMs: stats.birthtimeMs,
          mtime: stats.mtime,
          mtimeMs: stats.mtimeMs,
          ctime: stats.ctime,
          ctimeMs: stats.ctimeMs
        }
      };
    } catch (error) {
      console.error('Error getting file stats:', error);
      return { success: false, error: error.message };
    }
  });

  // Handle path joining
  ipcMain.handle('join-paths', async (event, ...paths) => {
    try {
      if (!paths || paths.length === 0) {
        return { success: false, error: 'No paths provided to join' };
      }
      // Use path.resolve to ensure we get an absolute path
      const joinedPath = path.resolve(...paths);
      return { success: true, path: joinedPath };
    } catch (error) {
      console.error('Error joining paths:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('dirname', async (event, filePath) => {
    try {
      if (!filePath) {
        return { success: false, error: 'No path provided' };
      }
      return { success: true, path: path.dirname(String(filePath)) };
    } catch (error) {
      console.error('Error getting dirname:', error);
      return { success: false, error: error.message };
    }
  });

  // Handle batch path joining - optimized for processing multiple paths at once
  ipcMain.handle('join-paths-batch', async (event, { basePath, fileNames }) => {
    try {
      if (!basePath) {
        return { success: false, error: 'No base path provided' };
      }
      if (!Array.isArray(fileNames) || fileNames.length === 0) {
        return { success: false, error: 'No file names provided' };
      }

      // Process all paths in a single call
      const paths = fileNames.map(fileName => path.resolve(basePath, fileName));
      return { success: true, paths };
    } catch (error) {
      console.error('Error joining paths in batch:', error);
      return { success: false, error: error.message };
    }
  });

  // Handle writing file content
  ipcMain.handle('write-file', async (event, filePath, data, provenanceContext = null) => {
    try {
      if (!filePath) {
        return { success: false, error: 'No file path provided' };
      }

      if (!data) {
        return { success: false, error: 'No data provided' };
      }

      // --- SECURITY CHECK ---
      // For write operations, we need to be more careful about where files can be written
      // We'll allow writing to any directory the user has selected via the directory dialog
      // This is more permissive than read operations but still controlled
      const normalizedFilePath = path.normalize(filePath);

      if (!isAllowedOrInternal(normalizedFilePath) && !isApprovedWritePath(normalizedFilePath)) {
        console.error('SECURITY VIOLATION: Attempted to write file outside of approved directories.');
        return { success: false, error: 'Access denied: Cannot write files outside of approved directories.' };
      }

      console.log('Writing file to:', normalizedFilePath, 'Size:', data.length);

      if (provenanceContext?.kind === 'save_as' || provenanceContext?.kind === 'overwrite') {
        const expectedOutputSha256 = crypto.createHash('sha256').update(Buffer.from(data)).digest('hex');
        const coordinated = await executeWithStableIdentity({
          kind: provenanceContext.kind,
          sourcePath: provenanceContext.sourcePath || null,
          destinationPath: normalizedFilePath,
          expectedOutputSha256,
          userDataContext: stableFileUserDataContext({
            legacyImageId: provenanceContext.userDataContext?.legacyImageId,
            sourcePath: provenanceContext.sourcePath || normalizedFilePath,
            destinationPath: normalizedFilePath,
          }),
          perform: () => fs.writeFile(normalizedFilePath, data),
        });
        return { success: true, provenance: coordinated.provenance };
      }

      await fs.writeFile(normalizedFilePath, data);
      return { success: true };
    } catch (error) {
      console.error('Error writing file:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('write-model3d-export', async (_event, { filePath, modelData, sidecarData } = {}) => {
    try {
      if (!filePath || !modelData) {
        return { success: false, error: 'Model export path and data are required.' };
      }
      const normalizedFilePath = path.normalize(filePath);
      if (
        !isModel3DFileName(normalizedFilePath)
        || (!isAllowedOrInternal(normalizedFilePath) && !isApprovedWritePath(normalizedFilePath))
      ) {
        return { success: false, error: 'Access denied: Cannot write the 3D export outside approved directories.' };
      }
      const expectedOutputSha256 = crypto.createHash('sha256').update(Buffer.from(modelData)).digest('hex');
      const coordinated = await executeWithStableIdentity({
        kind: 'save_as',
        destinationPath: normalizedFilePath,
        expectedOutputSha256,
        perform: () => writeModel3DExportDataWithSidecar(fs, normalizedFilePath, modelData, sidecarData),
      });
      return { success: true, provenance: coordinated.provenance };
    } catch (error) {
      console.error('Error writing 3D model export:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('cancel-export-batch', async (event, { exportId } = {}) => {
    if (!exportId) {
      return { success: false, error: 'No export ID provided.' };
    }

    activeCanceledExportIds.add(String(exportId));
    return { success: true };
  });

  const confirmExportReplacement = async (event, filePath) => {
    if (!fsSync.existsSync(filePath)) return true;
    const parentWindow = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
    const options = {
      type: 'question',
      message: formatMessage(appLanguage, 'batchExport.replaceFile', { path: filePath }),
      buttons: [formatMessage(appLanguage, 'batchExport.cancel'), formatMessage(appLanguage, 'batchExport.replace')],
      defaultId: 0,
      cancelId: 0,
    };
    const confirmation = parentWindow
      ? await dialog.showMessageBox(parentWindow, options)
      : await dialog.showMessageBox(options);
    return confirmation.response === 1;
  };

  ipcMain.handle('export-images-batch', async (event, {
    files,
    destDir,
    destFilePath,
    overwriteConfirmed = false,
    exportId,
    metadataPolicy = 'preserve',
    targetFormat = 'original',
  } = {}) => {
    try {
      if (!Array.isArray(files) || files.length === 0) {
        return { success: false, error: formatMessage(appLanguage, 'batchExport.noFiles'), exportedCount: 0, failedCount: 0 };
      }
      if (files.some((file) => isExternalResourceModel3DFileName(file?.relativePath))) {
        return {
          success: false,
          error: formatMessage(appLanguage, 'batchExport.modelUnsupported'),
          exportedCount: 0,
          failedCount: files.length,
        };
      }

      const destination = resolveExportDestination({ files, destDir, destFilePath });
      if (destination.filePath) {
        await assertDistinctExportFile(path.resolve(files[0].directoryPath, files[0].relativePath), destination.filePath);
      }
      if (destination.filePath && !overwriteConfirmed && !await confirmExportReplacement(event, destination.filePath)) {
        return { success: false, exportedCount: 0, failedCount: 0, error: formatMessage(appLanguage, 'batchExport.canceled') };
      }
      await fs.mkdir(destination.directory, { recursive: true });
      const usedNames = new Set();
      let exportedCount = 0;
      let failedCount = 0;
      let processedCount = 0;
      let stage = 'copying';
      const totalCount = files.length;
      const progressId = exportId ? String(exportId) : null;
      const PROGRESS_THROTTLE_MS = 200;
      let lastProgressAt = 0;
      const sendProgress = (force = false) => {
        const now = Date.now();
        if (!force && now - lastProgressAt < PROGRESS_THROTTLE_MS && processedCount < totalCount) {
          return;
        }
        lastProgressAt = now;
        try {
          if (event.sender.isDestroyed()) {
            return;
          }
          event.sender.send('export-batch-progress', {
            exportId: progressId,
            mode: 'folder',
            total: totalCount,
            processed: processedCount,
            exportedCount,
            failedCount,
            stage,
          });
        } catch (error) {
          console.warn('[Electron] Failed to send export progress update', error);
        }
      };
      const isCanceled = () => progressId ? activeCanceledExportIds.has(progressId) : false;

      sendProgress(true);

      for (const file of files) {
        if (isCanceled()) {
          stage = 'canceled';
          sendProgress(true);
          break;
        }

        try {
          const sourcePath = path.resolve(file.directoryPath, file.relativePath);
          if (!isPathAllowed(sourcePath)) {
            failedCount += 1;
            continue;
          }

          const artifact = await createExportArtifact({
            sourcePath,
            relativePath: file.relativePath,
            metadataPolicy,
            targetFormat,
            effectiveMetadata: file.effectiveMetadata,
          });
          const uniqueName = getUniqueName(artifact.fileName, usedNames);
          const destPath = destination.filePath ?? path.resolve(destination.directory, uniqueName);
          if (destination.filePath) validateExportExtension(destPath, artifact.fileName);
          const expectedOutputSha256 = crypto.createHash('sha256').update(artifact.buffer).digest('hex');
          await executeWithStableIdentity({
            kind: 'copy',
            sourcePath,
            destinationPath: destPath,
            expectedOutputSha256,
            perform: async () => {
              if (destination.filePath) await assertDistinctExportFile(sourcePath, destPath);
              if (metadataPolicy === 'preserve' && isModel3DFileName(sourcePath)) {
                const sidecarPath = await getModel3DSidecarPathIfPresent(fs, sourcePath);
                await writeModel3DExportWithSidecar(fs, destPath, artifact.buffer, sidecarPath);
              } else {
                await fs.writeFile(destPath, artifact.buffer);
              }
            },
          });
          exportedCount += 1;
        } catch (error) {
          console.warn('[Electron] Failed to export file to folder:', file?.relativePath, error);
          failedCount += 1;
        } finally {
          processedCount += 1;
          sendProgress();
        }
      }

      const wasCanceled = isCanceled();
      stage = wasCanceled ? 'canceled' : 'done';
      sendProgress(true);
      if (progressId) {
        activeCanceledExportIds.delete(progressId);
      }

      if (wasCanceled) {
        return {
          success: false,
          exportedCount,
          failedCount,
          error: formatMessage(appLanguage, 'batchExport.canceled'),
        };
      }

      const success = exportedCount > 0;
      return {
        success,
        exportedCount,
        failedCount,
        error: success ? undefined : formatMessage(appLanguage, 'batchExport.noneExported'),
      };
    } catch (error) {
      if (exportId) {
        activeCanceledExportIds.delete(String(exportId));
      }
      console.error('Error exporting images in batch:', error);
      return { success: false, error: error.message, exportedCount: 0, failedCount: 0 };
    }
  });

  ipcMain.handle('export-images-zip', async (event, {
    files,
    destZipPath,
    overwriteConfirmed = false,
    exportId,
    metadataPolicy = 'preserve',
    targetFormat = 'original',
  } = {}) => {
    try {
      if (!Array.isArray(files) || files.length === 0) {
        return { success: false, error: formatMessage(appLanguage, 'batchExport.noFiles'), exportedCount: 0, failedCount: 0 };
      }
      if (!destZipPath) {
        return { success: false, error: formatMessage(appLanguage, 'batchExport.noZip'), exportedCount: 0, failedCount: 0 };
      }
      if (files.some((file) => isExternalResourceModel3DFileName(file?.relativePath))) {
        return {
          success: false,
          error: formatMessage(appLanguage, 'batchExport.modelUnsupported'),
          exportedCount: 0,
          failedCount: files.length,
        };
      }

      if (typeof destZipPath !== 'string' || !path.isAbsolute(destZipPath) || path.extname(destZipPath).toLowerCase() !== '.zip') {
        throw new Error('Choose an absolute destination path ending in .zip.');
      }
      if (!overwriteConfirmed && !await confirmExportReplacement(event, destZipPath)) {
        return { success: false, exportedCount: 0, failedCount: 0, error: formatMessage(appLanguage, 'batchExport.canceled') };
      }
      await fs.mkdir(path.dirname(destZipPath), { recursive: true });
      const usedNames = new Set();
      let exportedCount = 0;
      let failedCount = 0;
      let processedCount = 0;
      let stage = 'copying';
      const totalCount = files.length;
      const progressId = exportId ? String(exportId) : null;
      const PROGRESS_THROTTLE_MS = 200;
      let lastProgressAt = 0;
      const sendProgress = (force = false) => {
        const now = Date.now();
        if (!force && now - lastProgressAt < PROGRESS_THROTTLE_MS && processedCount < totalCount) {
          return;
        }
        lastProgressAt = now;
        try {
          if (event.sender.isDestroyed()) {
            return;
          }
          event.sender.send('export-batch-progress', {
            exportId: progressId,
            mode: 'zip',
            total: totalCount,
            processed: processedCount,
            exportedCount,
            failedCount,
            stage,
          });
        } catch (error) {
          console.warn('[Electron] Failed to send export progress update', error);
        }
      };
      const isCanceled = () => progressId ? activeCanceledExportIds.has(progressId) : false;

      const output = fsSync.createWriteStream(destZipPath);
      const archive = new ZipArchive({ zlib: { level: 9 } });

      const finalizePromise = new Promise((resolve, reject) => {
        output.on('close', resolve);
        output.on('error', reject);
        archive.on('error', reject);
      });

      archive.pipe(output);

      sendProgress(true);

      for (const file of files) {
        if (isCanceled()) {
          stage = 'canceled';
          sendProgress(true);
          archive.abort();
          output.destroy();
          break;
        }

        try {
          const sourcePath = path.resolve(file.directoryPath, file.relativePath);
          if (!isPathAllowed(sourcePath)) {
            failedCount += 1;
            continue;
          }

          // For preserved files, stream directly from disk to avoid buffering entire file in memory
          if (metadataPolicy === 'preserve') {
            const uniqueName = getUniqueName(path.basename(file.relativePath), usedNames);
            archive.file(sourcePath, { name: uniqueName });
            if (isModel3DFileName(sourcePath)) {
              const sidecarPath = await getModel3DSidecarPathIfPresent(fs, sourcePath);
              if (sidecarPath) {
                archive.file(sidecarPath, { name: `${uniqueName}.imagemetahub.json` });
              }
            }
          } else {
            // For rewritten artifacts (strip, metahub_standard), process through createExportArtifact
            const artifact = await createExportArtifact({
              sourcePath,
              relativePath: file.relativePath,
              metadataPolicy,
              targetFormat,
              effectiveMetadata: file.effectiveMetadata,
            });
            const uniqueName = getUniqueName(artifact.fileName, usedNames);
            archive.append(artifact.buffer, { name: uniqueName });
          }
          exportedCount += 1;
        } catch (error) {
          console.warn('[Electron] Failed to export file to ZIP:', file?.relativePath, error);
          failedCount += 1;
        } finally {
          processedCount += 1;
          sendProgress();
        }
      }

      const wasCanceled = isCanceled();
      if (wasCanceled) {
        try {
          await fs.rm(destZipPath, { force: true });
        } catch {
          // ignore error
        }
        if (progressId) {
          activeCanceledExportIds.delete(progressId);
        }
        return {
          success: false,
          exportedCount,
          failedCount,
          error: formatMessage(appLanguage, 'batchExport.canceled'),
        };
      }

      stage = 'finalizing';
      sendProgress(true);

      await archive.finalize();
      await finalizePromise;

      stage = 'done';
      sendProgress(true);
      if (progressId) {
        activeCanceledExportIds.delete(progressId);
      }

      const success = exportedCount > 0;
      return {
        success,
        exportedCount,
        failedCount,
        error: success ? undefined : formatMessage(appLanguage, 'batchExport.noneExported'),
      };
    } catch (error) {
      if (exportId) {
        activeCanceledExportIds.delete(String(exportId));
      }
      console.error('Error exporting images to ZIP:', error);
      return { success: false, error: error.message, exportedCount: 0, failedCount: 0 };
    }
  });

  ipcMain.handle('transfer-indexed-images', async (event, { files, destDir, mode, transferId } = {}) => {
    try {
      if (!Array.isArray(files) || files.length === 0) {
        return { success: false, transferred: [], failedCount: 0, error: 'No files provided for transfer.' };
      }
      if (!destDir) {
        return { success: false, transferred: [], failedCount: 0, error: 'No destination directory provided.' };
      }
      if (mode !== 'copy' && mode !== 'move') {
        return { success: false, transferred: [], failedCount: 0, error: 'Invalid transfer mode.' };
      }
      if (files.some((file) => isExternalResourceModel3DFileName(file?.relativePath))) {
        return {
          success: false,
          transferred: [],
          failedCount: files.length,
          error: 'GLTF, OBJ, and FBX transfers are not available because these models can depend on sibling files. Move or copy the containing folder instead.',
        };
      }
      if (!isPathAllowed(destDir)) {
        return { success: false, transferred: [], failedCount: 0, error: 'Access denied: Destination must be an indexed folder.' };
      }

      await fs.mkdir(destDir, { recursive: true });

      const transferred = [];
      let failedCount = 0;
      const usedNames = new Set();
      let processed = 0;
      const total = files.length;
      const TRANSFER_CONCURRENCY = mode === 'move' ? 6 : 4;
      const progressTransferId = transferId ? String(transferId) : null;
      const sendProgress = (stage = 'copying', statusText) => {
        try {
          if (event.sender.isDestroyed()) {
            return;
          }
          event.sender.send('transfer-indexed-images-progress', {
            transferId: progressTransferId,
            mode,
            total,
            processed,
            transferredCount: transferred.length,
            failedCount,
            stage,
            statusText,
          });
        } catch (error) {
          console.warn('[Electron] Failed to send transfer progress update', error);
        }
      };

      sendProgress('copying', mode === 'move' ? 'Moving files...' : 'Copying files...');

      const plannedTransfers = [];

      for (const file of files) {
        try {
          const sourcePath = path.resolve(file.directoryPath, file.relativePath);
          if (!isPathAllowed(sourcePath)) {
            failedCount += 1;
            processed += 1;
            sendProgress('copying', `${mode === 'move' ? 'Moving' : 'Copying'} ${processed} of ${total}...`);
            continue;
          }

          if (path.normalize(file.directoryPath) === path.normalize(destDir)) {
            failedCount += 1;
            processed += 1;
            sendProgress('copying', `${mode === 'move' ? 'Moving' : 'Copying'} ${processed} of ${total}...`);
            continue;
          }

          const baseName = path.basename(file.relativePath);
          const { candidate, candidatePath } = await getUniqueDestinationPath(destDir, baseName, usedNames);

          if (path.normalize(sourcePath) === path.normalize(candidatePath)) {
            failedCount += 1;
            processed += 1;
            sendProgress('copying', `${mode === 'move' ? 'Moving' : 'Copying'} ${processed} of ${total}...`);
            continue;
          }

          plannedTransfers.push({
            sourceDirectoryPath: file.directoryPath,
            sourceRelativePath: file.relativePath,
            sourceAbsolutePath: sourcePath,
            destinationDirectoryPath: destDir,
            destinationRelativePath: candidate,
            destinationAbsolutePath: candidatePath,
            fileName: candidate,
            legacyImageId: typeof file.legacyImageId === 'string' ? file.legacyImageId : null,
          });
        } catch {
          failedCount += 1;
          processed += 1;
          sendProgress(
            'copying',
            `${mode === 'move' ? 'Preparing move' : 'Preparing copy'} ${processed} of ${total}...`,
          );
        }
      }

      let nextTaskIndex = 0;
      const workerCount = Math.max(1, Math.min(TRANSFER_CONCURRENCY, plannedTransfers.length));

      const executeTransfer = async (task) => {
        const transferPath = async (sourcePath, destinationPath) => {
          if (mode === 'move') {
            try {
              await fs.rename(sourcePath, destinationPath);
            } catch (error) {
              if (error?.code === 'EXDEV') {
                await copyFilePreservingTimestamps(fs, sourcePath, destinationPath);
                await fs.unlink(sourcePath);
              } else {
                throw error;
              }
            }
          } else {
            await copyFilePreservingTimestamps(fs, sourcePath, destinationPath);
          }
        };

        const coordinated = await executeWithStableIdentity({
          kind: mode,
          sourcePath: task.sourceAbsolutePath,
          destinationPath: task.destinationAbsolutePath,
          userDataContext: stableFileUserDataContext({
            legacyImageId: task.legacyImageId,
            sourcePath: task.sourceAbsolutePath,
            destinationPath: task.destinationAbsolutePath,
            copyUserData: mode === 'copy',
          }),
          perform: async () => {
            if (isModel3DFileName(task.sourceAbsolutePath)) {
              await transferModel3DWithSidecar(
                fs,
                task.sourceAbsolutePath,
                task.destinationAbsolutePath,
                mode,
              );
            } else {
              await transferPath(task.sourceAbsolutePath, task.destinationAbsolutePath);
            }
          },
        });

        const stats = await fs.stat(task.destinationAbsolutePath);
        transferred.push({
          sourceDirectoryPath: task.sourceDirectoryPath,
          sourceRelativePath: task.sourceRelativePath,
          destinationDirectoryPath: task.destinationDirectoryPath,
          destinationRelativePath: task.destinationRelativePath,
          destinationAbsolutePath: task.destinationAbsolutePath,
          fileName: task.fileName,
          size: stats.size,
          lastModified: stats.mtimeMs,
          birthtimeMs: normalizeBirthtimeMs(stats.birthtimeMs),
          type: getMimeTypeFromName(task.fileName),
          provenance: coordinated.provenance,
        });
      };

      await Promise.all(
        Array.from({ length: workerCount }, async () => {
          while (true) {
            const currentIndex = nextTaskIndex;
            nextTaskIndex += 1;
            if (currentIndex >= plannedTransfers.length) {
              return;
            }

            const task = plannedTransfers[currentIndex];
            try {
              await executeTransfer(task);
            } catch {
              failedCount += 1;
            } finally {
              processed += 1;
              sendProgress(
                processed >= total ? 'finalizing' : 'copying',
                processed >= total
                  ? 'Finalizing transfer...'
                  : `${mode === 'move' ? 'Moving' : 'Copying'} ${processed} of ${total}...`,
              );
            }
          }
        })
      );

      sendProgress('done', 'Transfer complete.');

      return {
        success: transferred.length > 0,
        transferred,
        failedCount,
        error: transferred.length > 0 ? undefined : `No files were ${mode === 'move' ? 'moved' : 'copied'}.`,
      };
    } catch (error) {
      console.error('Error transferring indexed images:', error);
      return { success: false, transferred: [], failedCount: 0, error: error.message };
    }
  });

  ipcMain.handle('delete-file', async (event, filePath) => {
    try {
      if (!isInternalPath(filePath)) {
        console.error('SECURITY VIOLATION: Attempted to delete file outside userData.');
        return { success: false, error: 'Access denied: Cannot delete files outside userData.' };
      }
      await fs.unlink(filePath);
      return { success: true };
    } catch (error) {
      if (error.code === 'ENOENT') {
        return { success: true };
      }
      console.error('Error deleting file:', error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle('ensure-directory', async (event, dirPath) => {
    try {
      if (!isAllowedOrInternal(dirPath)) {
        console.error('SECURITY VIOLATION: Attempted to create directory outside allowed paths.');
        return { success: false, error: 'Access denied: Cannot create directories outside allowed paths.' };
      }
      await fs.mkdir(dirPath, { recursive: true });
      return { success: true };
    } catch (error) {
      console.error('Error ensuring directory:', error);
      return { success: false, error: error.message };
    }
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

let flushingViewerPlacementForQuit = false;
let resumingQuitAfterViewerPlacement = false;

async function flushViewerPlacementForQuit() {
  let placement;
  do {
    placement = detachedViewerPlacement.latest;
    await detachedViewerPlacement.flush();
  } while (placement !== detachedViewerPlacement.latest);
}

app.on('before-quit', event => {
  if (boardPersistence?.isBusy()) boardCloseCoordinator.markDirty(true);
  if (boardCloseCoordinator.beforeClose(event, () => app.quit())) return;
  for (const viewerWindow of detachedImageViewerWindows.values()) queueDetachedViewerStatePersist(viewerWindow);
  if (flushingViewerPlacementForQuit) {
    event.preventDefault();
    return;
  }
  if (!resumingQuitAfterViewerPlacement && detachedViewerPlacement.pending) {
    event.preventDefault();
    flushingViewerPlacementForQuit = true;
    void flushViewerPlacementForQuit().finally(() => {
      flushingViewerPlacementForQuit = false;
      resumingQuitAfterViewerPlacement = true;
      app.quit();
    });
    return;
  }
  resumingQuitAfterViewerPlacement = false;
  appIsQuitting = true;
  disposeMainWindowRecovery?.();
  // Stop all file watchers before quitting
  fileWatcher.stopAllWatchers();
  licenseManager?.dispose?.();
  stableIdentityIndexer?.stop();
  stableIdentityFileOperationCoordinator = null;
  stableIdentityUserDataService = null;
  provenanceRepositoryLifecycle?.close();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow().catch((error) => {
      console.error('Failed to recreate main window:', error);
    });
  }
});

// Error handling
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
