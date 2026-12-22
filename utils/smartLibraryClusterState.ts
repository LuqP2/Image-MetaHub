import type { ImageCluster, IndexedImage } from '../types';
import { CLUSTERING_FREE_TIER_LIMIT, CLUSTERING_PREVIEW_LIMIT } from '../hooks/useFeatureAccess';

export const LIBRARY_CLUSTER_SNAPSHOT_KEY = 'image-metahub-library';

export interface SmartLibraryClusteringMetadata {
  processedCount: number;
  remainingCount: number;
  isLimited: boolean;
  lockedImageIds: Set<string>;
}

export interface ClusterCacheCompatibilityInput {
  canUseFullClustering: boolean;
  processedImageCount?: number;
  sourceImageCount?: number;
}

export interface ClusterCacheSourceInput {
  clusters: ImageCluster[];
  sourceSignature: string;
  sourceImageCount: number;
  lastGenerated: number;
  clusterCacheVersion?: number;
}

const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

const updateHash = (hash: number, value: string): number => {
  let nextHash = hash;
  for (let index = 0; index < value.length; index += 1) {
    nextHash ^= value.charCodeAt(index);
    nextHash = Math.imul(nextHash, FNV_PRIME);
  }
  return nextHash;
};

const toHashString = (hash: number): string => (hash >>> 0).toString(16).padStart(8, '0');

export const getPromptImagesForClustering = (images: IndexedImage[]): IndexedImage[] =>
  images.filter((image) => image.prompt && image.prompt.trim().length > 0);

export const getClusterProcessingLimit = (canUseFullClustering: boolean): number =>
  canUseFullClustering ? Infinity : CLUSTERING_PREVIEW_LIMIT;

const hashClusterSourceImages = (promptImages: IndexedImage[]): number => {
  let hash = updateHash(FNV_OFFSET, `${promptImages.length}`);
  for (const image of promptImages) {
    hash = updateHash(hash, '\u0000');
    hash = updateHash(hash, image.id);
    hash = updateHash(hash, '\u0001');
    hash = updateHash(hash, String(image.lastModified ?? 0));
    hash = updateHash(hash, '\u0001');
    hash = updateHash(hash, image.prompt?.trim() ?? '');
  }
  return hash;
};

// Caches written before clusterCacheVersion was added used the incoming image order.
export const buildLegacyClusterSourceSignature = (images: IndexedImage[]): string => {
  const promptImages = getPromptImagesForClustering(images);
  return `${promptImages.length}:${toHashString(hashClusterSourceImages(promptImages))}`;
};

export const buildClusterSourceSignatures = (images: IndexedImage[], processingLimit = Infinity): { full: string; limited: string } => {
  const promptImages = getPromptImagesForClustering(images);
  // Library hydration and sorting can return the same files in a different order.
  let hash = hashClusterSourceImages([...promptImages].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const full = `${promptImages.length}:${toHashString(hash)}`;

  // A limited clustering run only processes the first N images. Record that
  // subset as well, so a reordered library cannot restore incomplete clusters.
  if (promptImages.length > processingLimit) {
    hash = updateHash(hash, '\u0002');
    for (const id of promptImages.slice(0, processingLimit).map((image) => image.id).sort()) {
      hash = updateHash(hash, id);
      hash = updateHash(hash, '\u0000');
    }
  }

  return { full, limited: `${promptImages.length}:${toHashString(hash)}` };
};

export const buildClusterSourceSignature = (images: IndexedImage[], processingLimit = Infinity): string =>
  buildClusterSourceSignatures(images, processingLimit).limited;

// Images written after the cache was generated can be omitted to reconstruct
// the saved source signature. If any older image changed, the signature differs
// and the saved clusters are not restored.
export const canRestoreClusterCacheSource = (
  cache: ClusterCacheSourceInput,
  images: IndexedImage[],
  acceptedSignatures: string[],
  processingLimit: number,
): boolean => {
  if (acceptedSignatures.includes(cache.sourceSignature)) {
    return true;
  }
  const promptImages = getPromptImagesForClustering(images);
  if (promptImages.length <= cache.sourceImageCount || !Number.isFinite(cache.lastGenerated) ||
      promptImages.some((image) => !Number.isFinite(image.lastModified))) {
    return false;
  }
  const originalImages = promptImages.filter((image) => image.lastModified <= cache.lastGenerated);
  if (originalImages.length !== cache.sourceImageCount) {
    return false;
  }
  const originalSignatures = buildClusterSourceSignatures(originalImages, processingLimit);
  const matchesOriginal = cache.sourceSignature === originalSignatures.limited ||
    cache.sourceSignature === originalSignatures.full ||
    (cache.clusterCacheVersion == null && cache.sourceSignature === buildLegacyClusterSourceSignature(originalImages));
  if (!matchesOriginal) {
    return false;
  }
  const originalIds = new Set(originalImages.map((image) => image.id));
  return cache.clusters.every((cluster) => cluster.imageIds.every((id) => originalIds.has(id)));
};

export const buildClusteringMetadata = (
  images: IndexedImage[],
  canUseFullClustering: boolean,
): SmartLibraryClusteringMetadata => {
  const promptImages = getPromptImagesForClustering(images);
  const processingLimit = getClusterProcessingLimit(canUseFullClustering);
  const limitedImages = promptImages.slice(0, processingLimit);
  const lockedImageIds = new Set<string>();

  if (!canUseFullClustering && promptImages.length > CLUSTERING_FREE_TIER_LIMIT) {
    promptImages
      .slice(CLUSTERING_FREE_TIER_LIMIT, processingLimit)
      .forEach((image) => lockedImageIds.add(image.id));
  }

  return {
    processedCount: Math.min(limitedImages.length, CLUSTERING_FREE_TIER_LIMIT),
    remainingCount: Math.max(0, promptImages.length - processingLimit),
    isLimited: promptImages.length > processingLimit,
    lockedImageIds,
  };
};

export const limitClustersForAccess = (
  clusters: ImageCluster[],
  images: IndexedImage[],
  canUseFullClustering: boolean,
): ImageCluster[] => {
  const promptImages = getPromptImagesForClustering(images);
  const processingLimit = getClusterProcessingLimit(canUseFullClustering);
  const allowedImageIds = new Set(
    promptImages.slice(0, processingLimit).map((image) => image.id)
  );

  return clusters.flatMap((cluster) => {
    const imageIds = cluster.imageIds.filter((imageId) => allowedImageIds.has(imageId));
    if (imageIds.length === 0) {
      return [];
    }

    return [{
      ...cluster,
      imageIds,
      coverImageId: imageIds.includes(cluster.coverImageId) ? cluster.coverImageId : imageIds[0],
      size: imageIds.length,
    }];
  });
};

export const isClusterCacheCompatible = ({
  canUseFullClustering,
  processedImageCount,
  sourceImageCount,
}: ClusterCacheCompatibilityInput): boolean => {
  if (typeof processedImageCount !== 'number' || typeof sourceImageCount !== 'number') {
    return false;
  }

  return !canUseFullClustering || processedImageCount >= sourceImageCount;
};

export const buildClusterStateSignature = (
  clusters: ImageCluster[],
  metadata: SmartLibraryClusteringMetadata,
): string => {
  let hash = updateHash(FNV_OFFSET, `${clusters.length}`);

  for (const cluster of clusters) {
    hash = updateHash(hash, '\u0000');
    hash = updateHash(hash, cluster.id);
    hash = updateHash(hash, '\u0001');
    hash = updateHash(hash, cluster.imageIds.join(','));
    hash = updateHash(hash, '\u0001');
    hash = updateHash(hash, cluster.coverImageId);
  }

  hash = updateHash(hash, '\u0002');
  hash = updateHash(hash, String(metadata.processedCount));
  hash = updateHash(hash, '\u0001');
  hash = updateHash(hash, String(metadata.remainingCount));
  hash = updateHash(hash, '\u0001');
  hash = updateHash(hash, metadata.isLimited ? 'limited' : 'unlimited');
  hash = updateHash(hash, '\u0001');
  hash = updateHash(hash, Array.from(metadata.lockedImageIds).join(','));

  return toHashString(hash);
};
