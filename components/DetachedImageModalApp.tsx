import { initializeSavedPromptSynchronization } from '../store/useSavedPromptStore';
import { useTranslation, type MessageKey } from '../i18n/useTranslation';
import { formatMessage } from '../i18n/messages.mjs';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import ImageModal from './ImageModal';
import ProOnlyModal from './ProOnlyModal';
import { useFeatureAccess } from '../hooks/useFeatureAccess';
import { useImageStore } from '../store/useImageStore';
import type { IndexedImage } from '../types';
import type { ImageViewerCommand, ImageViewerSnapshot } from '../services/imageViewerContracts';
import { useSettingsStore } from '../store/useSettingsStore';
import { resolveTheme } from '../src/theme/themeRegistry';
import { useLicenseStore } from '../store/useLicenseStore';

const getSessionId = () => new URLSearchParams(window.location.search).get('sessionId') || '';

const asIndexedImage = (image: ImageViewerSnapshot['image']): IndexedImage => image as IndexedImage;

const translateViewer = (key: MessageKey) => formatMessage(useSettingsStore.getState().language, key);

const DetachedImageModalApp: React.FC = () => {
  const { t } = useTranslation();
  const sessionIdRef = useRef(getSessionId());
  const latestRevisionRef = useRef(-1);
  const appliedSnapshotRef = useRef<{ sessionId: string; revision: number } | null>(null);
  const [snapshot, setSnapshot] = useState<ImageViewerSnapshot | null>(null);
  const [isAlwaysOnTop, setIsAlwaysOnTop] = useState(false);
  const theme = useSettingsStore((state) => state.theme);

  // ImageModal gates Pro features by writing to the renderer-local pro-modal
  // store. The main window's ProOnlyModal cannot observe this renderer, so
  // without mounting it here every Pro-gated action would silently do nothing.
  const {
    proModalOpen,
    proModalFeature,
    closeProModal,
    isTrialActive,
    trialDaysRemaining,
    canStartTrial,
    isExpired,
    isPro,
  } = useFeatureAccess();

  useEffect(() => {
    let active = true;
    const applyTheme = (systemShouldUseDark: boolean) => {
      const resolved = resolveTheme(theme, systemShouldUseDark);
      document.documentElement.classList.toggle('dark', resolved.dark);
      document.documentElement.setAttribute('data-theme', resolved.id);
    };
    const api = window.electronAPI;
    if (!api) return;
    void api.getTheme().then(({ shouldUseDarkColors }) => {
      if (active) applyTheme(shouldUseDarkColors);
    });
    const unsubscribe = api.onThemeUpdated(({ shouldUseDarkColors }) => {
      if (active) applyTheme(shouldUseDarkColors);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [theme]);

  useEffect(() => {
    void Promise.resolve(useLicenseStore.persist.rehydrate())
      .then(() => useLicenseStore.getState().checkLicenseStatus());
  }, []);

  useEffect(() => initializeSavedPromptSynchronization(), []);

  const sendCommand = useCallback(async (
    command: ImageViewerCommand,
  ): ReturnType<NonNullable<typeof window.electronAPI>['imageViewerCommand']> => {
    const api = window.electronAPI;
    if (!api?.imageViewerCommand) return { success: false, error: translateViewer('imageViewer.bridgeUnavailable') };
    return api.imageViewerCommand({ sessionId: sessionIdRef.current, command });
  }, []);

  const startTrialFromDetachedViewer = useCallback(async () => {
    const activated = await useLicenseStore.getState().activateTrial();
    if (activated) closeProModal();
    return activated;
  }, [closeProModal]);

  useEffect(() => {
    const api = window.electronAPI;
    const sessionId = sessionIdRef.current;
    if (!api?.imageViewerReady || !api.onImageViewerSnapshot || !sessionId) return;

    const applySnapshot = (next: ImageViewerSnapshot | null) => {
      if (!next) {
        document.querySelectorAll('audio, video').forEach((media) => {
          (media as HTMLMediaElement).pause();
        });
        sessionIdRef.current = '';
        latestRevisionRef.current = -1;
        appliedSnapshotRef.current = null;
        setSnapshot(null);
        return;
      }
      if (next.sessionId !== sessionIdRef.current) {
        sessionIdRef.current = next.sessionId;
        latestRevisionRef.current = -1;
        appliedSnapshotRef.current = null;
        setIsAlwaysOnTop(false);
      }
      if (next.revision <= latestRevisionRef.current) {
        // A delivery or acknowledgment can be lost during startup/rebinding.
        // Re-acknowledge only a snapshot that has actually committed to React.
        const applied = appliedSnapshotRef.current;
        if (applied?.sessionId === next.sessionId && applied.revision === next.revision) {
          void api.imageViewerReady(next.sessionId, next.revision);
        }
        return;
      }
      latestRevisionRef.current = next.revision;
      const previousImage = next.previousImage ? asIndexedImage(next.previousImage) : null;
      const current = asIndexedImage(next.image);
      const nextImage = next.nextImage ? asIndexedImage(next.nextImage) : null;
      const navigationImages = [previousImage, current, nextImage]
        .filter((candidate): candidate is IndexedImage => Boolean(candidate));
      const lineageImages = (next.lineage?.images || []).map(asIndexedImage);
      const images = Array.from(
        new Map([...navigationImages, ...lineageImages].map((candidate) => [candidate.id, candidate])).values()
      );
      useImageStore.setState({
        images,
        filteredImages: images,
        selectedImage: current,
        recentTags: next.recentTags,
        comparisonImages: next.comparisonImages.map(asIndexedImage),
        collections: next.collections,
        // Keeps bulk actions (apply metadata to selected) available in the viewer.
        selectedImages: new Set(next.selectedImageIds ?? []),
        lineageResolvedByImageId: next.lineage?.resolvedByImageId ?? {},
        lineageDerivedIdsBySourceId: next.lineage?.derivedIdsBySourceId ?? {},
        directories: [{
          id: current.directoryId || next.directoryPath,
          name: next.directoryPath.split(/[\\/]/).filter(Boolean).pop() || next.directoryPath,
          path: next.directoryPath,
        }] as never,
      });
      setSnapshot(next);
      void useSettingsStore.persist.rehydrate();
      void useLicenseStore.persist.rehydrate();
    };

    const unsubscribe = api.onImageViewerSnapshot(applySnapshot);
    void api.imageViewerReady(sessionId);

    useImageStore.setState({
      toggleFavorite: async (imageId: string) => {
        const result = await sendCommand({ type: 'toggle-favorite', imageId });
        if (!result.success) throw new Error(result.error || translateViewer('imageViewer.favoriteNotSaved'));
        const isFavorite = result.isFavorite;
        if (typeof isFavorite !== 'boolean') return;
        useImageStore.setState((state) => ({ images: state.images.map((entry) =>
          entry.id === imageId ? { ...entry, isFavorite } : entry) }));
      },
      setImageRating: async (imageId: string, rating) => {
        const result = await sendCommand({ type: 'set-rating', imageId, rating });
        if (!result.success) throw new Error(result.error || translateViewer('imageViewer.ratingNotSaved'));
        useImageStore.setState((state) => ({ images: state.images.map((entry) =>
          entry.id === imageId ? { ...entry, rating } : entry) }));
      },
      addTagToImage: async (imageId: string, tag: string) => {
        const normalized = tag.trim().toLowerCase();
        const result = await sendCommand({ type: 'add-tag', imageId, tag });
        if (!result.success) throw new Error(result.error || translateViewer('imageViewer.tagNotSaved'));
        useImageStore.setState((state) => ({ images: state.images.map((entry) =>
          entry.id === imageId && normalized && !entry.tags?.includes(normalized)
            ? { ...entry, tags: [...(entry.tags || []), normalized] }
            : entry) }));
      },
      removeTagFromImage: async (imageId: string, tag: string) => {
        const result = await sendCommand({ type: 'remove-tag', imageId, tag });
        if (!result.success) throw new Error(result.error || translateViewer('imageViewer.tagNotRemoved'));
        useImageStore.setState((state) => ({ images: state.images.map((entry) =>
          entry.id === imageId ? { ...entry, tags: (entry.tags || []).filter((value) => value !== tag) } : entry) }));
      },
      removeAutoTagFromImage: (imageId: string, tag: string) => {
        useImageStore.setState((state) => ({ images: state.images.map((entry) =>
          entry.id === imageId ? { ...entry, autoTags: (entry.autoTags || []).filter((value) => value !== tag) } : entry) }));
        void sendCommand({ type: 'remove-auto-tag', imageId, tag });
      },
      setSearchQuery: (query: string) => {
        void sendCommand({ type: 'set-search', query });
      },
      addImageToComparison: (image: IndexedImage) => {
        useImageStore.setState((state) => ({ comparisonImages: [...state.comparisonImages, image] }));
        void sendCommand({ type: 'add-comparison', imageId: image.id });
      },
      openComparisonModal: () => undefined,
      addImagesToCollection: async (collectionId: string, imageIds: string[]) => {
        const result = await sendCommand({ type: 'add-to-collection', collectionId, imageIds });
        return (result.collection || null) as never;
      },
      createCollection: async (collection: Record<string, unknown>) => {
        const result = await sendCommand({ type: 'create-collection', collection });
        return result.collection as never;
      },
    } as never);

    return unsubscribe;
  }, [sendCommand]);

  useEffect(() => {
    if (!snapshot) return;
    appliedSnapshotRef.current = { sessionId: snapshot.sessionId, revision: snapshot.revision };
    void window.electronAPI?.imageViewerReady(snapshot.sessionId, snapshot.revision);
  }, [snapshot]);

  if (!snapshot) {
    return <div className="flex h-screen items-center justify-center bg-gray-950 text-sm text-gray-400">{t('imageViewer.opening')}</div>;
  }

  const image = asIndexedImage(snapshot.image);
  const prefetchPrevious = snapshot.previousImage && snapshot.previousDirectoryPath
    ? { image: asIndexedImage(snapshot.previousImage), directoryPath: snapshot.previousDirectoryPath }
    : null;
  const prefetchNext = snapshot.nextImage && snapshot.nextDirectoryPath
    ? { image: asIndexedImage(snapshot.nextImage), directoryPath: snapshot.nextDirectoryPath }
    : null;
  const navigate = (direction: 'next' | 'previous' | 'random', wrap = false) => {
    void sendCommand({ type: 'navigate', direction, wrap });
  };
  const acknowledgeSlideshowStart = () => {
    void sendCommand({ type: 'slideshow-started' });
  };
  const toggleAlwaysOnTop = async () => {
    const result = await window.electronAPI?.imageViewerWindowAction({
      sessionId: snapshot.sessionId,
      action: 'toggle-always-on-top',
    });
    if (result?.success) setIsAlwaysOnTop(Boolean(result.isAlwaysOnTop));
  };

  return (
    <>
    <ImageModal
      key={snapshot.sessionId}
      hostMode="native-window"
      isAlwaysOnTop={isAlwaysOnTop}
      onToggleAlwaysOnTop={() => void toggleAlwaysOnTop()}
      modalId={snapshot.sessionId}
      image={image}
      textureMaps={(snapshot.textureMaps ?? []).map(({ image: map, role }) => ({ image: asIndexedImage(map), role }))}
      onOpenTextureMap={(map) => void sendCommand({ type: 'open-texture-map', imageId: map.id })}
      onOpenLineageImage={(target) => void sendCommand({ type: 'open-lineage-image', imageId: target.id })}
      prefetchPrevious={prefetchPrevious}
      prefetchNext={prefetchNext}
      onOpenSavedPrompt={async (promptId) => {
        const result = await sendCommand({ type: 'open-saved-prompt', promptId });
        if (!result.success) throw new Error(result.error);
        await window.electronAPI?.imageViewerWindowAction({ sessionId: snapshot.sessionId, action: 'close' });
      }}
      onClose={() => void window.electronAPI?.imageViewerWindowAction({ sessionId: snapshot.sessionId, action: 'close' })}
      onImageDeleted={(imageId) => void sendCommand({ type: 'image-deleted', imageId })}
      onImageRenamed={(oldImageId, newImageId, newRelativePath) => void sendCommand({ type: 'image-renamed', oldImageId, newImageId, newRelativePath })}
      onRequestDelete={(imageId) => sendCommand({ type: 'delete-image', imageId })}
      onRequestRename={async (imageId, newName) => {
        const result = await sendCommand({ type: 'rename-image', imageId, newName });
        return {
          success: result.success,
          error: result.error,
          newImageId: typeof result.newImageId === 'string' ? result.newImageId : undefined,
          newRelativePath: typeof result.newRelativePath === 'string' ? result.newRelativePath : undefined,
        };
      }}
      onRequestReparse={(imageId) => sendCommand({ type: 'reparse-image', imageId })}
      onRemoveAutoTags={(imageId, tag) => sendCommand({ type: 'remove-auto-tag', imageId, tag })}
      onRequestAutoTag={(imageId) => sendCommand({ type: 'auto-tag-image', imageId })}
      onRequestGenerate={(request) => sendCommand({ type: 'generate', request })}
      onRequestBatchExport={(imageId) => sendCommand({ type: 'open-batch-export', imageId })}
      onImageSaved={async (request) => {
        const result = await sendCommand({ type: 'image-saved', request });
        return {
          success: result.success,
          error: result.error,
          savedImageName: typeof result.savedImageName === 'string' ? result.savedImageName : undefined,
        };
      }}
      onRequestTagSuggestions={async (query) => {
        const result = await sendCommand({ type: 'get-tag-suggestions', query });
        return Array.isArray(result.suggestions) ? result.suggestions as never : [];
      }}
      currentIndex={snapshot.currentIndex}
      totalImages={snapshot.totalImages}
      onNavigateNext={() => navigate('next')}
      onNavigatePrevious={() => navigate('previous')}
      onNavigateToIndex={(index) => { void sendCommand({ type: 'navigate-to-index', index }); }}
      onNavigateNextWrapping={() => navigate('next', true)}
      onNavigateRandom={() => navigate('random')}
      directoryPath={snapshot.directoryPath}
      isIndexing={snapshot.isIndexing}
      isActive
      startSlideshow={snapshot.startSlideshow}
      closeOnSlideshowExit={snapshot.closeOnSlideshowExit}
      onSlideshowStartAcknowledged={acknowledgeSlideshowStart}
      onFindRelated={(target, mode) => void sendCommand({ type: 'find-related', imageId: target.id, mode })}
      onFindSimilar={(target) => void sendCommand({ type: 'find-similar', imageId: target.id })}
      onOpenComfyUIWorkflow={(target) => void sendCommand({ type: 'open-comfyui', imageId: target.id })}
      onOpenImageEditor={(target) => void sendCommand({ type: 'open-editor', imageId: target.id })}
    />
    <ProOnlyModal
      isOpen={proModalOpen}
      onClose={closeProModal}
      feature={proModalFeature}
      isTrialActive={isTrialActive}
      daysRemaining={trialDaysRemaining}
      canStartTrial={canStartTrial}
      onStartTrial={startTrialFromDetachedViewer}
      isExpired={isExpired}
      isPro={isPro}
    />
    </>
  );
};

export default DetachedImageModalApp;
