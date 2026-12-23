import { transferAutoTagOverrides } from './autoTagGeneration';
import { processFiles } from './fileIndexer';
import { bulkTransferImagePersistence } from './imageAnnotationsStorage';
import { createBoardReferenceRemap } from './boards/assetResolver';
import { queueBoardReferenceRemaps, flushReferenceRemaps } from './boards/referenceSync';
import {
  getUserDataPersistenceStatus,
  prepareUserDataForImages,
  registerStableUserDataImages,
} from './userDataPersistenceAdapter';
import { useImageStore } from '../store/useImageStore';
import type {
  Directory,
  IndexedImage,
  IndexedImageTransferMode,
  IndexedImageTransferResultItem,
} from '../types';
import { inferMimeTypeFromName } from '../utils/mediaTypes.js';
import { getUnsupportedModel3DTransferError } from '../utils/model3DTransfer';

interface TransferIndexedImagesParams {
  images: IndexedImage[];
  destinationDirectory: Directory & {
    rootDirectoryPath?: string;
    destinationRelativePath?: string;
    displayName?: string;
  };
  mode: IndexedImageTransferMode;
  onStatus?: (status: string) => void;
}

interface TransferIndexedImagesResult {
  success: boolean;
  transferredCount: number;
  failedCount: number;
  error?: string;
}

interface ElectronFileHandle extends FileSystemFileHandle {
  _filePath?: string;
}

function getRelativeImagePath(image: IndexedImage): string {
  if (!image?.id) {
    return image?.name ?? '';
  }

  const [, relativePath = ''] = image.id.split('::');
  return relativePath || image.name;
}

function createMockFileHandle(
  fileName: string,
  absolutePath: string,
  lastModified?: number,
): FileSystemFileHandle {
  return {
    name: fileName,
    kind: 'file',
    _filePath: absolutePath,
    getFile: async () => {
      const fileResult = await window.electronAPI!.readFile(absolutePath);
      if (!fileResult.success || !fileResult.data) {
        throw new Error(fileResult.error || `Failed to read file: ${fileName}`);
      }

      const freshData = new Uint8Array(fileResult.data);
      return new File([freshData as any], fileName, {
        type: inferMimeTypeFromName(fileName),
        lastModified: lastModified ?? Date.now(),
      });
    },
  } as ElectronFileHandle as FileSystemFileHandle;
}

function buildTransferredEntry(item: IndexedImageTransferResultItem) {
  return {
    handle: createMockFileHandle(item.fileName, item.destinationAbsolutePath, item.lastModified),
    path: item.destinationRelativePath,
    lastModified: item.lastModified ?? Date.now(),
    size: item.size,
    type: item.type,
    birthtimeMs: item.birthtimeMs ?? item.lastModified ?? Date.now(),
  };
}

function joinRelativePath(prefix: string | undefined, fileName: string): string {
  const normalizedPrefix = (prefix ?? '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const normalizedFileName = fileName.replace(/\\/g, '/').replace(/^\/+/g, '');
  return normalizedPrefix ? `${normalizedPrefix}/${normalizedFileName}` : normalizedFileName;
}

export async function transferIndexedImages({
  images,
  destinationDirectory,
  mode,
  onStatus,
}: TransferIndexedImagesParams): Promise<TransferIndexedImagesResult> {
  const setError = useImageStore.getState().setError;
  const setTransferProgress = useImageStore.getState().setTransferProgress;
  const transferId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (!window.electronAPI) {
    const error = 'File transfer is only available in the desktop app version.';
    setError(error);
    return {
      success: false,
      transferredCount: 0,
      failedCount: 0,
      error,
    };
  }

  if (!images.length) {
    const error = 'No images selected for transfer.';
    setError(error);
    return {
      success: false,
      transferredCount: 0,
      failedCount: 0,
      error,
    };
  }

  const unsupportedModelError = getUnsupportedModel3DTransferError(images);
  if (unsupportedModelError) {
    setError(unsupportedModelError);
    return {
      success: false,
      transferredCount: 0,
      failedCount: images.length,
      error: unsupportedModelError,
    };
  }

  const sourceDescriptors = images
    .filter((image) => image.directoryId)
    .map((image) => {
      const directoryPath = image.directoryId!;
      const relativePath = getRelativeImagePath(image);

      return {
        image,
        directoryPath,
        relativePath,
        sourceKey: `${directoryPath}::${relativePath}`,
      };
    })
    .filter((entry) => entry.relativePath);

  try {
    await prepareUserDataForImages(sourceDescriptors.map(({ image }) => image));
  } catch (error) {
    const message = `Files were not transferred because their local user data could not be staged safely: ${error instanceof Error ? error.message : String(error)}`;
    setError(message);
    setTransferProgress(null);
    return {
      success: false,
      transferredCount: 0,
      failedCount: sourceDescriptors.length,
      error: message,
    };
  }
  const userDataStatus = await getUserDataPersistenceStatus();
  const usesStableUserData = userDataStatus.authority === 'sqlite';

  const sourceFiles = sourceDescriptors.map(({ image, directoryPath, relativePath }) => ({
    directoryPath,
    relativePath,
    legacyImageId: image.id,
    ...(image.assetId && image.revisionId && image.provenanceLocationId
      ? {
          stableReference: {
            assetId: image.assetId,
            revisionId: image.revisionId,
            locationId: image.provenanceLocationId,
          },
        }
      : {}),
  }));

  if (!sourceFiles.length) {
    const error = 'Selected images are missing source folder data.';
    setError(error);
    return {
      success: false,
      transferredCount: 0,
      failedCount: 0,
      error,
    };
  }

  const destinationRelativePrefix = destinationDirectory.destinationRelativePath ?? '';
  const transferResult = await window.electronAPI.transferIndexedImages({
    files: sourceFiles,
    destDir: destinationDirectory.path,
    mode,
    transferId,
  });

  if (!transferResult.success || transferResult.transferred.length === 0) {
    setError(transferResult.error || `Failed to ${mode} images.`);
    setTransferProgress(null);
    return {
      success: false,
      transferredCount: 0,
      failedCount: transferResult.failedCount ?? 0,
      error: transferResult.error || `Failed to ${mode} images.`,
    };
  }

  const transferredItems = transferResult.transferred.map((item) => ({
    ...item,
    destinationDirectoryPath: destinationDirectory.rootDirectoryPath ?? item.destinationDirectoryPath,
    destinationRelativePath: joinRelativePath(destinationRelativePrefix, item.destinationRelativePath),
  }));

  const sourceByPath = new Map<string, IndexedImage>();
  for (const { sourceKey, image } of sourceDescriptors) {
    sourceByPath.set(sourceKey, image);
  }
  const annotationsMap = new Map(useImageStore.getState().annotations);

  if (mode === 'move') {
    const remaps = transferredItems.flatMap(item => {
      const source = sourceByPath.get(`${item.sourceDirectoryPath}::${item.sourceRelativePath}`);
      if (!source) return [];
      const mapping = item.provenance?.operation?.result?.mapping;
      return [createBoardReferenceRemap(source, {
        imageId: `${destinationDirectory.id}::${item.destinationRelativePath}`,
        directoryPath: item.destinationDirectoryPath, relativePath: item.destinationRelativePath,
      }, useImageStore.getState().directories, mapping ? { assetId: mapping.assetId, revisionId: mapping.revisionId, locationId: mapping.locationId, rootId: mapping.rootId } : undefined)];
    });
    queueBoardReferenceRemaps(remaps);
    await flushReferenceRemaps().catch(() => {});
  }

  const persistenceTransfers: Array<{ sourceImageId: string; targetImageId: string }> = [];
  const uiTransfers: Array<{ sourceImageId: string; targetImageId: string }> = [];

  onStatus?.('Preserving tags and metadata...');
  for (const item of transferredItems) {
    const sourceImage = sourceByPath.get(`${item.sourceDirectoryPath}::${item.sourceRelativePath}`);
    if (!sourceImage) {
      continue;
    }

    const targetImageId = `${destinationDirectory.id}::${item.destinationRelativePath}`;
    uiTransfers.push({ sourceImageId: sourceImage.id, targetImageId });
    if (!usesStableUserData) {
      persistenceTransfers.push({ sourceImageId: sourceImage.id, targetImageId });
    }

    const sourceAnnotation = annotationsMap.get(sourceImage.id);
    if (sourceAnnotation) {
      const mapping = item.provenance?.operation?.result?.mapping;
      annotationsMap.set(targetImageId, {
        ...sourceAnnotation,
        imageId: targetImageId,
        ...(mode === 'copy'
          ? {
              assetId: mapping?.assetId,
              persistenceVersion: mapping ? 1 : undefined,
              updatedAt: Date.now(),
            }
          : {}),
      });
    }
  }

  await transferAutoTagOverrides(uiTransfers, mode);
  if (persistenceTransfers.length > 0) {
    await bulkTransferImagePersistence(persistenceTransfers, 'copy');
  }

  const transferredEntries = transferredItems.map(buildTransferredEntry);
  const fileStatsMap = new Map<string, { size?: number; type?: string; birthtimeMs?: number }>();
  for (const item of transferredItems) {
    fileStatsMap.set(item.destinationRelativePath, {
      size: item.size,
      type: item.type,
      birthtimeMs: item.birthtimeMs,
    });
  }

  const addImages = useImageStore.getState().addImages;
  const flushPendingImages = useImageStore.getState().flushPendingImages;
  const removeImages = useImageStore.getState().removeImages;
  const clearImageSelection = useImageStore.getState().clearImageSelection;
  const setSuccess = useImageStore.getState().setSuccess;
  const refreshAvailableTags = useImageStore.getState().refreshAvailableTags;

  if (mode === 'move') {
    for (const transfer of uiTransfers) {
      annotationsMap.delete(transfer.sourceImageId);
    }
  }

  useImageStore.setState({ annotations: annotationsMap });

  const transferredCount = transferResult.transferred.length;
  const failedCount = transferResult.failedCount ?? 0;
  const actionLabel = mode === 'move' ? 'Moved' : 'Copied';
  const shouldRelyOnWatcher = destinationDirectory.autoWatch === true;
  const destinationLabel = destinationDirectory.displayName ?? destinationDirectory.name;

  if (shouldRelyOnWatcher) {
    if (mode === 'move') {
      if (persistenceTransfers.length > 0) {
        await bulkTransferImagePersistence(persistenceTransfers, 'move');
      }
    }

    if (mode === 'move') {
      removeImages(images.map((image) => image.id));
    }

    clearImageSelection();
    void refreshAvailableTags();

    const statusMessage = failedCount > 0
      ? `${actionLabel} ${transferredCount} image${transferredCount === 1 ? '' : 's'} with ${failedCount} failure${failedCount === 1 ? '' : 's'}. Destination will refresh shortly.`
      : `${actionLabel} ${transferredCount} image${transferredCount === 1 ? '' : 's'} to ${destinationLabel}. Destination will refresh shortly.`;

    setSuccess(statusMessage);
    setTransferProgress({
      transferId,
      mode,
      total: transferredCount,
      processed: transferredCount,
      transferredCount,
      failedCount,
      stage: 'done',
      statusText: statusMessage,
    });

    return {
      success: transferredCount > 0,
      transferredCount,
      failedCount,
      error: transferResult.error,
    };
  }

  onStatus?.('Indexing transferred files...');
  const { phaseB } = await processFiles(
    transferredEntries,
    () => {},
    () => {},
    destinationDirectory.id,
    destinationDirectory.name,
    false,
    () => {},
    undefined,
    undefined,
    {
      fileStats: fileStatsMap,
      onEnrichmentBatch: (batch) => {
        const mappingByRelativePath = new Map(transferredItems.flatMap((item) => {
          const mapping = item.provenance?.operation?.result?.mapping;
          return mapping ? [[item.destinationRelativePath, mapping] as const] : [];
        }));
        const mappedBatch = batch.map((image) => {
          const mapping = mappingByRelativePath.get(getRelativeImagePath(image));
          return mapping ? {
            ...image,
            assetId: mapping.assetId,
            revisionId: mapping.revisionId,
            provenanceLocationId: mapping.locationId,
            provenanceRootId: mapping.rootId,
          } : image;
        });
        registerStableUserDataImages(mappedBatch);
        addImages(mappedBatch);
      },
    },
  );

  await phaseB;
  flushPendingImages();

  if (mode === 'move') {
    if (persistenceTransfers.length > 0) {
      await bulkTransferImagePersistence(persistenceTransfers, 'move');
    }
    removeImages(images.map((image) => image.id));
  }

  clearImageSelection();
  void refreshAvailableTags();
  const statusMessage = failedCount > 0
    ? `${actionLabel} ${transferredCount} image${transferredCount === 1 ? '' : 's'} with ${failedCount} failure${failedCount === 1 ? '' : 's'}.`
    : `${actionLabel} ${transferredCount} image${transferredCount === 1 ? '' : 's'} to ${destinationLabel}.`;

  if (transferredCount > 0) {
    setSuccess(statusMessage);
    setTransferProgress({
      transferId,
      mode,
      total: transferredCount,
      processed: transferredCount,
      transferredCount,
      failedCount,
      stage: 'done',
      statusText: statusMessage,
    });
  } else {
    setError(transferResult.error || `Failed to ${mode} images.`);
    setTransferProgress(null);
  }

  return {
    success: transferredCount > 0,
    transferredCount,
    failedCount,
    error: transferResult.error,
  };
}
