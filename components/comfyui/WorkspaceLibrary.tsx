import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AutoSizer from 'react-virtualized-auto-sizer';
import { FixedSizeList, type ListChildComponentProps } from 'react-window';
import { Bookmark, CheckSquare, Copy, Download, Folder, GitCompare, Heart, ImageIcon, Info, Package, Pin, RotateCcw, Square, Star, Tag, Trash2, Workflow, X } from 'lucide-react';
import type { BaseMetadata, Directory, ImageRating, IndexedImage } from '../../types';
import { translatePresentationMessage } from '../../i18n/presentationMessages';
import { useTranslation } from '../../i18n/useTranslation';
import { useResolvedThumbnail } from '../../hooks/useResolvedThumbnail';
import { useThumbnail } from '../../hooks/useThumbnail';
import { useSavePrompt } from '../../hooks/useSavePrompt';
import { useImageStore } from '../../store/useImageStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { FileOperations } from '../../services/fileOperations';
import { formatImageForComfyUI } from '../../utils/comfyUIFormatter';
import { copyTextToClipboard } from '../../utils/imageUtils';
import { buildCatalogSearchText, buildCompactSearchText } from '../../utils/imageSearchText';
import TagManagerModal from '../TagManagerModal';
import WorkspaceImagePreview, { type PreviewPointer } from './WorkspaceImagePreview';
import WorkspaceSearch, { workspaceCardClass, workspaceFieldClass } from './WorkspaceSearch';

const ASSET_CONTEXT_MENU_WIDTH = 224;
const ASSET_CONTEXT_MENU_HEIGHT = 360;
const PREVIEW_OPEN_DELAY = 250;
const PREVIEW_CLOSE_DELAY = 180;
const INLINE_DELETE_DELAY_MS = 5000;
const OPEN_BATCH_EXPORT_EVENT = 'imagemetahub:open-batch-export';

const getImageDimensionsLabel = (image: IndexedImage): string => {
  const metadata = image.metadata?.normalizedMetadata as BaseMetadata | undefined;
  const width = Number(metadata?.width);
  const height = Number(metadata?.height);
  if (Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
    return `${Math.round(width)}x${Math.round(height)}`;
  }

  const dimensions = typeof image.dimensions === 'string' ? image.dimensions.trim() : '';
  if (dimensions) {
    return dimensions.replace(/\s+/g, '');
  }

  return '';
};

const getImagePrompt = (image: IndexedImage): string => {
  const metadata = image.metadata?.normalizedMetadata as BaseMetadata | undefined;
  return (metadata?.prompt || image.prompt || '').trim();
};

const WorkspaceThumbnailButton: React.FC<{
  image: IndexedImage;
  isActive: boolean;
  isSelected: boolean;
  isPendingDelete: boolean;
  directoryPath?: string;
  large: boolean;
  onPreviewEnter: (anchor: HTMLButtonElement, pointer?: PreviewPointer) => void;
  onPreviewLeave: () => void;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onDoubleClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  onToggleSelected: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onToggleFavorite: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onDelete: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onUndoDelete: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onContextMenu: (event: React.MouseEvent<HTMLButtonElement>) => void;
  onDragStart: (event: React.DragEvent<HTMLElement>, image: IndexedImage, directoryPath?: string) => void;
}> = ({ image, isActive, isSelected, isPendingDelete, directoryPath, onClick, onDoubleClick, onKeyDown, onToggleSelected, onToggleFavorite, onDelete, onUndoDelete, onContextMenu, onDragStart, large, onPreviewEnter, onPreviewLeave }) => {
  const { t: tr } = useTranslation();

  useThumbnail(image);
  const thumbnail = useResolvedThumbnail(image);
  const dimensionsLabel = getImageDimensionsLabel(image);

  return (
    <div className={`group flex h-full min-w-0 items-center gap-1 rounded border px-1 ${isPendingDelete ? 'border-red-500/40 bg-red-950/20' : isSelected ? 'border-accent/60 bg-accent/10' : isActive ? 'border-accent/40 bg-gray-800' : 'border-gray-800 hover:bg-gray-800/60'}`}>
      <button type="button" onClick={onToggleSelected} disabled={isPendingDelete}
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded hover:bg-gray-800 focus-visible:outline focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-30 ${isSelected ? 'text-accent' : 'text-gray-400'}`}
        aria-pressed={isSelected} title={isSelected ? tr('libraryGallery.deselectImage') : tr('libraryGallery.selectImage')}
        aria-label={tr(isSelected ? 'integrations.workspace.deselectNamed' : 'integrations.workspace.selectNamed', { name: image.name })}>
        {isSelected ? <CheckSquare size={14} /> : <Square size={14} />}
      </button>
      <button
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        onKeyDown={onKeyDown}
        onContextMenu={onContextMenu}
        disabled={isPendingDelete}
        className={`flex h-full min-w-0 flex-1 items-center gap-2 rounded text-left focus-visible:outline focus-visible:outline-accent ${isPendingDelete ? 'pointer-events-none opacity-45' : ''}`}
        onPointerEnter={event => {
          if (event.pointerType !== 'touch' && !isPendingDelete) onPreviewEnter(event.currentTarget, event);
        }}
        onPointerLeave={onPreviewLeave}
        onFocus={event => {
          if (event.currentTarget.matches(':focus-visible') && !isPendingDelete) onPreviewEnter(event.currentTarget);
        }}
        onBlur={onPreviewLeave}
        aria-label={tr('integrations.workspace.inspectImageAria', { name: image.name })}
        aria-current={isActive || undefined}
        draggable={!isPendingDelete && Boolean(directoryPath && window.electronAPI?.startFileDrag)}
        onDragStart={event => onDragStart(event, image, directoryPath)}
      >
        <div className={(large ? 'h-[72px] w-[72px]' : 'h-12 w-12') + ' flex shrink-0 items-center justify-center overflow-hidden rounded bg-gray-950 text-gray-500'}>
          {thumbnail?.thumbnailUrl ? (
            <img src={thumbnail.thumbnailUrl} alt="" draggable={false} className="h-full w-full object-cover image-alpha-grid" />
          ) : <ImageIcon size={16} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className={`truncate text-xs text-gray-100 ${isPendingDelete ? 'line-through' : ''}`}>{image.name}</div>
          {dimensionsLabel && <div className="mt-0.5 text-[11px] tabular-nums text-gray-400">{dimensionsLabel}</div>}
        </div>
      </button>
      {isPendingDelete ? (
        <button
          type="button"
          onClick={onUndoDelete}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded border border-red-500/40 bg-red-500/15 px-2 text-xs font-medium text-red-200 hover:bg-red-500/25 focus-visible:outline focus-visible:outline-accent light:text-red-900"
          title={tr('settings.native.undo')}
          aria-label={`${tr('settings.native.undo')} ${image.name}`}
        >
          <RotateCcw size={12} />
          <span>{tr('settings.native.undo')}</span>
        </button>
      ) : (
        <>
          <button type="button" onClick={onToggleFavorite}
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded hover:bg-gray-800 focus-visible:outline focus-visible:outline-accent ${image.isFavorite ? 'text-pink-400 light:text-pink-700' : 'text-gray-400'}`}
            aria-pressed={Boolean(image.isFavorite)} title={image.isFavorite ? tr('libraryGallery.removeFromFavorites') : tr('libraryGallery.addToFavorites')}
            aria-label={tr(image.isFavorite ? 'integrations.workspace.unfavoriteNamed' : 'integrations.workspace.favoriteNamed', { name: image.name })}>
            <Heart size={14} fill={image.isFavorite ? 'currentColor' : 'none'} />
          </button>
          <button type="button" onClick={onDelete}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-gray-500 opacity-0 transition-opacity hover:bg-gray-800 hover:text-red-400 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-accent group-hover:opacity-100 light:hover:text-red-700"
            title={tr('libraryGallery.delete')}
            aria-label={`${tr('libraryGallery.delete')} ${image.name}`}>
            <Trash2 size={14} />
          </button>
        </>
      )}
    </div>
  );
};

type LibraryRowData = {
  images: IndexedImage[];
  activeId?: string;
  large: boolean;
  onPreviewEnter: (image: IndexedImage, anchor: HTMLButtonElement, pointer?: PreviewPointer) => void;
  onPreviewLeave: () => void;
  directories: Record<string, string>;
  selected: Set<string>;
  pendingDeleteIds: Set<string>;
  onClick: (event: React.MouseEvent<HTMLButtonElement>, image: IndexedImage, index: number) => void;
  onDoubleClick: (event: React.MouseEvent<HTMLButtonElement>, image: IndexedImage) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>, image: IndexedImage) => void;
  onToggleSelected: (event: React.MouseEvent<HTMLButtonElement>, image: IndexedImage, index: number) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (image: IndexedImage) => void;
  onUndoDelete: (id: string) => void;
  onContextMenu: (event: React.MouseEvent<HTMLButtonElement>, image: IndexedImage) => void;
  onDragStart: (event: React.DragEvent<HTMLElement>, image: IndexedImage, directoryPath?: string) => void;
};

function LibraryRow({ index, style, data }: ListChildComponentProps<LibraryRowData>) {
  const image = data.images[index];
  return <div style={style} className="px-2 py-1">
    <WorkspaceThumbnailButton
      image={image}
      large={data.large}
      onPreviewEnter={(anchor, pointer) => data.onPreviewEnter(image, anchor, pointer)}
      onPreviewLeave={data.onPreviewLeave}
      isActive={image.id === data.activeId}
      isSelected={data.selected.has(image.id)}
      isPendingDelete={data.pendingDeleteIds.has(image.id)}
      directoryPath={data.directories[image.id]}
      onClick={event => data.onClick(event, image, index)}
      onDoubleClick={event => data.onDoubleClick(event, image)}
      onKeyDown={event => data.onKeyDown(event, image)}
      onToggleSelected={event => data.onToggleSelected(event, image, index)}
      onToggleFavorite={event => {
        event.stopPropagation();
        data.onToggleFavorite(image.id);
      }}
      onDelete={event => {
        event.stopPropagation();
        data.onDelete(image);
      }}
      onUndoDelete={event => {
        event.stopPropagation();
        data.onUndoDelete(image.id);
      }}
      onContextMenu={event => data.onContextMenu(event, image)}
      onDragStart={data.onDragStart}
    />
  </div>;
}

type WorkspaceAssetContextMenu = {
  image: IndexedImage;
  anchor: HTMLButtonElement;
  x: number;
  y: number;
  above: boolean;
} | null;

interface WorkspaceLibraryProps {
  side: 'left' | 'right';
  visible: boolean;
  image: IndexedImage | null;
  directoryPath?: string;
  directoryPathByImageId: Record<string, string>;
  navigationImages: IndexedImage[];
  filteredImages?: IndexedImage[];
  directories: Directory[];
  initialDirectoryId?: string;
  initialApplyLibraryFilters?: boolean;
  onSelectDirectory?: (directoryId: string | null) => void;
  onApplyLibraryFiltersChange?: (applyFilters: boolean) => void;
  onInspectImage?: (image: IndexedImage) => void;
  onViewFullMetadata?: (image: IndexedImage, navigationImages: IndexedImage[]) => void;
  onOpenCompare?: (images: IndexedImage[]) => void;
  onOpenWorkflow: (image: IndexedImage) => Promise<void>;
}

export default function WorkspaceLibrary({
  side, visible, image, directoryPath, directoryPathByImageId, navigationImages, filteredImages, directories,
  initialDirectoryId = '', initialApplyLibraryFilters = false, onSelectDirectory, onApplyLibraryFiltersChange,
  onInspectImage, onViewFullMetadata, onOpenCompare, onOpenWorkflow,
}: WorkspaceLibraryProps) {
  const { t: tr } = useTranslation();
  const panelRef = useRef<HTMLDivElement>(null);
  const pinButtonRef = useRef<HTMLButtonElement>(null);
  const previewPointer = useRef<PreviewPointer>({ clientX: 0, clientY: 0 });
  const suppressPreviewFocus = useRef(false);
  const openTimer = useRef<ReturnType<typeof setTimeout>>();
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  const [preview, setPreview] = useState<{ imageId: string; anchor: HTMLButtonElement; pinned: boolean; followsPointer: boolean } | null>(null);
  const sizeKey = 'image-metahub-comfyui-workspace-thumbnail-size-' + side;
  const [large, setLarge] = useState(() => window.localStorage.getItem(sizeKey) === 'large');

  const cancelPreviewTimers = useCallback(() => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
  }, []);

  const closePreview = useCallback((includePinned = false) => {
    cancelPreviewTimers();
    setPreview(current => current?.pinned && !includePinned ? current : null);
  }, [cancelPreviewTimers]);

  const startPreview = (target: IndexedImage, anchor: HTMLButtonElement, pointer?: PreviewPointer) => {
    if (suppressPreviewFocus.current) return;
    cancelPreviewTimers();
    if (pointer) previewPointer.current = { clientX: pointer.clientX, clientY: pointer.clientY };
    if (preview?.pinned || (preview?.anchor === anchor && preview.followsPointer === Boolean(pointer))) return;
    openTimer.current = setTimeout(() => {
      if (anchor.isConnected) setPreview({ imageId: target.id, anchor, pinned: false, followsPointer: Boolean(pointer) });
    }, PREVIEW_OPEN_DELAY);
  };

  const leavePreview = () => {
    cancelPreviewTimers();
    if (preview?.followsPointer) {
      closePreview();
    } else if (preview && !preview.pinned) {
      closeTimer.current = setTimeout(() => closePreview(), PREVIEW_CLOSE_DELAY);
    }
  };

  useEffect(() => {
    if (!preview) return;
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) closePreview(true);
    };
    window.addEventListener('keydown', dismissOnEscape);
    return () => window.removeEventListener('keydown', dismissOnEscape);
  }, [preview, closePreview]);

  useEffect(() => cancelPreviewTimers, [cancelPreviewTimers]);

  const [selectedDirectoryId, setSelectedDirectoryId] = useState(initialDirectoryId);
  const filterKey = 'image-metahub-comfyui-workspace-apply-library-filters-right';
  const [applyLibraryFilters, setApplyLibraryFilters] = useState(() =>
    side === 'left' ? initialApplyLibraryFilters : window.localStorage.getItem(filterKey) === 'true',
  );

  useEffect(() => { setSelectedDirectoryId(initialDirectoryId); }, [initialDirectoryId]);
  useEffect(() => {
    if (side === 'left') setApplyLibraryFilters(initialApplyLibraryFilters);
  }, [side, initialApplyLibraryFilters]);
  useEffect(() => {
    if (selectedDirectoryId && directories.length > 0 && !directories.some(directory => directory.id === selectedDirectoryId)) {
      setSelectedDirectoryId('');
    }
  }, [directories, selectedDirectoryId]);

  const selectionAnchorRef = useRef<string | null>(null);
  const libraryListRef = useRef<FixedSizeList<LibraryRowData>>(null);
  const libraryScrollOffsetRef = useRef(0);
  const [librarySearch, setLibrarySearch] = useState('');
  const savePrompt = useSavePrompt();
  const [assetContextMenu, setAssetContextMenu] = useState<WorkspaceAssetContextMenu>(null);

  const [assetActionMessage, setAssetActionMessage] = useState<string>('');
  const [isTagManagerOpen, setIsTagManagerOpen] = useState(false);
  const [isRatingMenuOpen, setIsRatingMenuOpen] = useState(false);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<Set<string>>(() => new Set());
  const pendingDeleteTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const removeImages = useImageStore((state) => state.removeImages);
  const selectedImages = useImageStore((state) => state.selectedImages);
  const toggleImageSelection = useImageStore((state) => state.toggleImageSelection);
  const bulkToggleFavorite = useImageStore((state) => state.bulkToggleFavorite);
  const toggleFavorite = useImageStore((state) => state.toggleFavorite);
  const bulkSetImageRating = useImageStore((state) => state.bulkSetImageRating);

  const normalizedNavigationImages = useMemo(
    () => (navigationImages.length > 0 ? navigationImages : image ? [image] : []),
    [image, navigationImages],
  );
  const sourceImages = applyLibraryFilters && filteredImages ? filteredImages : normalizedNavigationImages;
  const scopedLibraryImages = useMemo(
    () => selectedDirectoryId ? sourceImages.filter(candidate => candidate.directoryId === selectedDirectoryId) : sourceImages,
    [sourceImages, selectedDirectoryId],
  );
  const visibleNavigationImages = useMemo(() => {
    const terms = librarySearch.toLowerCase().replace(/\\/g, '/').split(/\s+/).filter(Boolean);
    if (terms.length === 0) return scopedLibraryImages;

    return scopedLibraryImages.filter(candidate => {
      const catalog = buildCatalogSearchText(candidate);
      const metadata = buildCompactSearchText(candidate);
      return terms.every(term => catalog.includes(term) || metadata.includes(term));
    });
  }, [librarySearch, scopedLibraryImages]);

  useEffect(() => {
    selectionAnchorRef.current = null;
    libraryScrollOffsetRef.current = 0;
    libraryListRef.current?.scrollTo(0);
    closePreview(true);
  }, [librarySearch, selectedDirectoryId, applyLibraryFilters, closePreview]);

  useEffect(() => {
    if (!visible) {
      closePreview(true);
      setAssetContextMenu(null);
      setIsRatingMenuOpen(false);
      setIsTagManagerOpen(false);
    }
  }, [visible, closePreview]);

  const previewImage = preview && visibleNavigationImages.find(candidate => candidate.id === preview.imageId);

  useEffect(() => {
    if (preview && !previewImage) closePreview(true);
  }, [closePreview, preview, previewImage]);

  const selectedWorkspaceImages = useMemo(
    () => visibleNavigationImages.filter((candidate) => selectedImages.has(candidate.id)),
    [selectedImages, visibleNavigationImages],
  );
  const selectedWorkspaceIds = useMemo(
    () => selectedWorkspaceImages.map((candidate) => candidate.id),
    [selectedWorkspaceImages],
  );
  const selectedWorkspaceCount = selectedWorkspaceImages.length;
  const allSelectedWorkspaceFavorites = selectedWorkspaceCount > 0 && selectedWorkspaceImages.every((candidate) => candidate.isFavorite);
  useEffect(() => {
    if (!assetContextMenu) {
      return;
    }

    const close = () => setAssetContextMenu(null);
    window.addEventListener('click', close);
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('blur', close);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('blur', close);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [assetContextMenu]);

  const startImageFileDrag = useCallback((
    event: React.DragEvent<HTMLElement>,
    dragImage: IndexedImage,
    dragDirectoryPath?: string,
  ) => {
    closePreview();
    if (!dragDirectoryPath || !window.electronAPI?.startFileDrag) {
      return;
    }

    const [, relativeFromId] = dragImage.id.split('::');
    const relativePath = relativeFromId || dragImage.name;

    event.preventDefault();
    event.dataTransfer.effectAllowed = 'copy';
    window.electronAPI.startFileDrag({ directoryPath: dragDirectoryPath, relativePath, imageId: dragImage.id });
  }, [closePreview]);

  const copyAssetValue = useCallback((label: string, value: string) => {
    const text = value.trim();
    if (!text) {
      return;
    }

    copyTextToClipboard(text)
      .then((result) => {
        if (result.success) {
          setAssetActionMessage(tr('integrations.workspace.fieldCopied', { label: label }));
        } else {
          console.error(`Failed to copy ${label}:`, result.error);
          setAssetActionMessage(tr('imageViewer.actions.copyFailed', { label: label }));
        }
      });
  }, [tr]);

  const copyAssetPrompt = useCallback((contextImage: IndexedImage) => {
    const prompt = getImagePrompt(contextImage);
    setAssetContextMenu(null);
    copyAssetValue(tr('libraryGallery.prompt'), prompt);
  }, [copyAssetValue, tr]);

  const inspectWorkspaceImage = useCallback((nextImage: IndexedImage) => {
    onInspectImage?.(nextImage);
  }, [onInspectImage]);

  const updateThumbSelection = useCallback((event: React.MouseEvent, contextImage: IndexedImage, visibleIndex: number) => {
    event.preventDefault();
    event.stopPropagation();

    const anchor = event.shiftKey
      ? visibleNavigationImages.findIndex(candidate => candidate.id === selectionAnchorRef.current)
      : -1;
    if (anchor >= 0) {
      const start = Math.min(anchor, visibleIndex);
      const end = Math.max(anchor, visibleIndex);
      const rangeIds = visibleNavigationImages.slice(start, end + 1).map((candidate) => candidate.id);
      useImageStore.setState((state) => {
        const next = new Set(state.selectedImages);
        rangeIds.forEach((id) => next.add(id));
        return { selectedImages: next };
      });
    } else {
      toggleImageSelection(contextImage.id);
    }

    selectionAnchorRef.current = contextImage.id;
  }, [toggleImageSelection, visibleNavigationImages]);

  const handleThumbnailClick = useCallback((event: React.MouseEvent<HTMLButtonElement>, contextImage: IndexedImage, visibleIndex: number) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      updateThumbSelection(event, contextImage, visibleIndex);
      return;
    }

    inspectWorkspaceImage(contextImage);
  }, [inspectWorkspaceImage, updateThumbSelection]);

  const handleThumbnailDoubleClick = useCallback((event: React.MouseEvent<HTMLButtonElement>, contextImage: IndexedImage) => {
    event.preventDefault();
    event.stopPropagation();
    onViewFullMetadata?.(contextImage, visibleNavigationImages);
  }, [onViewFullMetadata, visibleNavigationImages]);

  const handleThumbnailKeyDown = useCallback((event: React.KeyboardEvent<HTMLButtonElement>, contextImage: IndexedImage) => {
    if (event.key === 'Tab' && !event.shiftKey && preview?.anchor === event.currentTarget && pinButtonRef.current) {
      event.preventDefault();
      pinButtonRef.current.focus();
      return;
    }
    if (event.key !== 'Enter' || event.repeat) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    onViewFullMetadata?.(contextImage, visibleNavigationImages);
  }, [onViewFullMetadata, preview?.anchor, visibleNavigationImages]);

  const getContextTargetImages = useCallback((contextImage?: IndexedImage | null) => {
    if (contextImage && selectedImages.has(contextImage.id) && selectedWorkspaceImages.length > 0) {
      return selectedWorkspaceImages;
    }
    return contextImage ? [contextImage] : selectedWorkspaceImages;
  }, [selectedImages, selectedWorkspaceImages]);

  const getCompareTargetImages = useCallback((contextImage?: IndexedImage | null) => {
    if (!contextImage) {
      return selectedWorkspaceImages;
    }
    if (selectedImages.has(contextImage.id)) {
      return selectedWorkspaceImages;
    }
    return [...selectedWorkspaceImages, contextImage];
  }, [selectedImages, selectedWorkspaceImages]);

  const openCompareMode = useCallback((targetImages: IndexedImage[]) => {
    if (targetImages.length < 2 || targetImages.length > 4) {
      setAssetActionMessage(tr('integrations.workspace.compareRangeError'));
      return;
    }
    onOpenCompare?.(targetImages);
    setAssetContextMenu(null);
  }, [onOpenCompare, tr]);

  const exportImages = useCallback((targetImages: IndexedImage[]) => {
    const imageIds = targetImages.map((candidate) => candidate.id);
    if (imageIds.length === 0) {
      return;
    }
    window.dispatchEvent(new CustomEvent(OPEN_BATCH_EXPORT_EVENT, {
      detail: {
        imageIds,
        preferredSource: 'selected',
      },
    }));
    setAssetContextMenu(null);
  }, []);

  const executeDeleteImages = useCallback(async (targetImages: IndexedImage[]) => {
    if (targetImages.length === 0) {
      return;
    }

    const results = await FileOperations.deleteFiles(targetImages);
    const deletedIds = targetImages
      .filter((_, index) => results[index]?.success)
      .map((candidate) => candidate.id);

    if (deletedIds.length > 0) {
      removeImages(deletedIds);
      useImageStore.setState((state) => ({
        selectedImages: new Set(Array.from(state.selectedImages).filter((id) => !deletedIds.includes(id))),
      }));
    }

    const failedCount = results.length - deletedIds.length;
    setAssetActionMessage(failedCount > 0 ? tr('integrations.workspace.deletedWithFailures', { deleted: deletedIds.length, failed: failedCount }) : tr('integrations.workspace.deletedImages', { count: deletedIds.length }));
    setAssetContextMenu(null);
  }, [removeImages, tr]);

  const deleteImages = useCallback(async (targetImages: IndexedImage[]) => {
    if (targetImages.length === 0) {
      return;
    }

    const { skipDeleteConfirmation } = useSettingsStore.getState();
    if (!skipDeleteConfirmation) {
      const confirmed = window.confirm(
        targetImages.length === 1
          ? tr('integrations.workspace.deleteSingleConfirm', { name: targetImages[0].name })
          : tr('integrations.workspace.deleteMultipleConfirm', { count: targetImages.length }),
      );
      if (!confirmed) {
        return;
      }
    }

    await executeDeleteImages(targetImages);
  }, [executeDeleteImages, tr]);

  const executeDeleteImagesRef = useRef(executeDeleteImages);
  executeDeleteImagesRef.current = executeDeleteImages;

  const scheduleInlineDelete = useCallback((targetImage: IndexedImage) => {
    if (pendingDeleteTimersRef.current.has(targetImage.id)) {
      return;
    }

    if (preview?.imageId === targetImage.id) {
      closePreview(true);
    }

    const timer = setTimeout(() => {
      pendingDeleteTimersRef.current.delete(targetImage.id);
      setPendingDeleteIds((current) => {
        const next = new Set(current);
        next.delete(targetImage.id);
        return next;
      });
      void executeDeleteImagesRef.current([targetImage]);
    }, INLINE_DELETE_DELAY_MS);

    pendingDeleteTimersRef.current.set(targetImage.id, timer);
    setPendingDeleteIds((current) => {
      const next = new Set(current);
      next.add(targetImage.id);
      return next;
    });
  }, [closePreview, preview?.imageId]);

  const cancelInlineDelete = useCallback((imageId: string) => {
    const timer = pendingDeleteTimersRef.current.get(imageId);
    if (timer) {
      clearTimeout(timer);
      pendingDeleteTimersRef.current.delete(imageId);
    }
    setPendingDeleteIds((current) => {
      if (!current.has(imageId)) return current;
      const next = new Set(current);
      next.delete(imageId);
      return next;
    });
  }, []);

  useEffect(() => () => {
    pendingDeleteTimersRef.current.forEach((timer) => clearTimeout(timer));
    pendingDeleteTimersRef.current.clear();
  }, []);

  const setSelectedRating = useCallback((rating: ImageRating | null) => {
    if (selectedWorkspaceIds.length === 0) {
      return;
    }
    void bulkSetImageRating(selectedWorkspaceIds, rating);
    setIsRatingMenuOpen(false);
  }, [bulkSetImageRating, selectedWorkspaceIds]);

  const showAssetContextMenu = useCallback((event: React.MouseEvent<HTMLButtonElement>, contextImage: IndexedImage) => {
    event.preventDefault();
    event.stopPropagation();
    closePreview(true);
    const thumbBounds = event.currentTarget.getBoundingClientRect();
    const panelBounds = panelRef.current?.getBoundingClientRect();
    const x = Math.max(panelBounds?.left ?? 0, Math.min(event.clientX || thumbBounds.left,
      (panelBounds?.right || window.innerWidth) - ASSET_CONTEXT_MENU_WIDTH));

    const cursorY = event.clientY || thumbBounds.bottom;
    const spaceBelow = window.innerHeight - cursorY;
    const above = cursorY >= ASSET_CONTEXT_MENU_HEIGHT + 8 ||
      (spaceBelow < ASSET_CONTEXT_MENU_HEIGHT + 8 && cursorY > spaceBelow);
    setAssetContextMenu({ image: contextImage, anchor: event.currentTarget, x, y: cursorY, above });
  }, [closePreview]);

  const inspectAsset = useCallback((contextImage: IndexedImage) => {
    setAssetContextMenu(null);
    onViewFullMetadata?.(contextImage, visibleNavigationImages);
  }, [onViewFullMetadata, visibleNavigationImages]);

  const exportAssetImage = useCallback((contextImage: IndexedImage) => {
    exportImages(getContextTargetImages(contextImage));
  }, [exportImages, getContextTargetImages]);

  const exportAssetWorkflow = useCallback(async (contextImage: IndexedImage) => {
    setAssetContextMenu(null);
    if (!window.electronAPI?.showSaveDialog || !window.electronAPI?.writeFile) {
      setAssetActionMessage(tr('integrations.workspace.exportWorkflowDesktopOnly'));
      return;
    }

    try {
      const defaultName = `${contextImage.name.replace(/\.[^.]+$/, '') || 'workflow'}.json`;
      const saveResult = await window.electronAPI.showSaveDialog({
        title: tr('integrations.workspace.exportWorkflowDialogTitle'),
        defaultPath: defaultName,
        filters: [{ name: tr('integrations.workspace.workflowFilterName'), extensions: ['json'] }],
      });
      if (!saveResult.success || saveResult.canceled || !saveResult.path) {
        return;
      }

      const workflowJson = formatImageForComfyUI(contextImage);
      const writeResult = await window.electronAPI.writeFile(saveResult.path, workflowJson);
      setAssetActionMessage(writeResult.success ? tr('integrations.workspace.workflowExported') : writeResult.error || tr('integrations.workspace.exportWorkflowFailed'));
    } catch (error) {
      setAssetActionMessage(error instanceof Error ? error.message : String(error));
    }
  }, [tr]);

  const deleteAsset = useCallback(async (contextImage: IndexedImage) => {
    await deleteImages(getContextTargetImages(contextImage));
  }, [deleteImages, getContextTargetImages]);

  const clearWorkspaceSelection = () => {
    useImageStore.setState(state => {
      const next = new Set(state.selectedImages);
      selectedWorkspaceIds.forEach(id => next.delete(id));
      return { selectedImages: next };
    });
    selectionAnchorRef.current = null;
  };

  const handleBulkFavorite = useCallback(() => {
    if (selectedWorkspaceIds.length === 0) {
      return;
    }
    void bulkToggleFavorite(selectedWorkspaceIds, !allSelectedWorkspaceFavorites);
  }, [allSelectedWorkspaceFavorites, bulkToggleFavorite, selectedWorkspaceIds]);

  const handleBulkTag = useCallback(() => {
    if (selectedWorkspaceIds.length > 0) {
      setIsTagManagerOpen(true);
    }
  }, [selectedWorkspaceIds.length]);

  const handleBulkExport = useCallback(() => {
    exportImages(selectedWorkspaceImages);
  }, [exportImages, selectedWorkspaceImages]);

  const handleBulkDelete = useCallback(() => {
    void deleteImages(selectedWorkspaceImages);
  }, [deleteImages, selectedWorkspaceImages]);

  const handleBulkCompare = useCallback(() => {
    openCompareMode(selectedWorkspaceImages);
  }, [openCompareMode, selectedWorkspaceImages]);

  return (
    <div ref={panelRef} className="relative flex h-full min-h-0 flex-col" onPointerMoveCapture={event => {
      if (!preview?.followsPointer && event.pointerType !== 'touch') {
        previewPointer.current = { clientX: event.clientX, clientY: event.clientY };
      }
    }} onKeyDown={event => {
      if (event.key !== 'Escape' || !preview) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.target instanceof Node && preview.anchor.isConnected &&
          pinButtonRef.current?.closest('[data-workspace-image-preview]')?.contains(event.target)) {
        suppressPreviewFocus.current = true;
        preview.anchor.focus();
        suppressPreviewFocus.current = false;
      }
      closePreview(true);
    }}>
      <div className="shrink-0 space-y-2 border-b border-gray-800 p-2">
        <WorkspaceSearch label={tr('integrations.workspace.searchLibrary')} query={librarySearch} onChange={setLibrarySearch} />
        <div className={workspaceFieldClass + ' flex items-center gap-1.5 focus-within:border-accent'}>
          <Folder size={14} className="shrink-0 text-gray-400" />
          <select
            value={selectedDirectoryId || ''}
            onChange={event => {
              const value = event.target.value;
              setSelectedDirectoryId(value);
              onSelectDirectory?.(value || null);
            }}
            className="min-w-0 flex-1 bg-transparent text-xs text-gray-200 outline-none"
            aria-label={tr('integrations.workspace.changeFolder')}
          >
            <option value="" className="bg-gray-900">{tr('canvas.allFolders')}</option>
            {directories.map(directory => (
              <option key={directory.id} value={directory.id} className="bg-gray-900">{directory.name}</option>
            ))}
          </select>
        </div>
        <label
          className={workspaceFieldClass + ' flex cursor-pointer items-center justify-between gap-2 text-gray-400 focus-within:border-accent'}
          title={tr('integrations.workspace.applyLibraryFiltersTooltip')}
        >
          <span className="truncate">{tr('integrations.workspace.applyLibraryFilters')}</span>
          <input
            type="checkbox"
            checked={applyLibraryFilters}
            onChange={event => {
              const value = event.target.checked;
              setApplyLibraryFilters(value);
              if (side === 'right') window.localStorage.setItem(filterKey, String(value));
              onApplyLibraryFiltersChange?.(value);
            }}
            className="h-3.5 w-3.5 accent-accent"
          />
        </label>
        <div className="flex min-h-7 flex-wrap items-center justify-between gap-1 text-xs tabular-nums text-gray-400">
          <span role="status">{tr('libraryGallery.imageCount', { count: visibleNavigationImages.length })}</span>
          {selectedWorkspaceCount > 0 && <span>{tr('libraryGallery.selectedCount', { count: selectedWorkspaceCount })}</span>}
          <button type="button"
            aria-pressed={large}
            className="rounded px-1.5 py-1 hover:bg-gray-800 focus-visible:outline focus-visible:outline-accent aria-pressed:text-accent"
            onClick={() => {
              const next = !large;
              closePreview(true);
              setLarge(next);
              window.localStorage.setItem(sizeKey, next ? 'large' : 'compact');
            }}
          >{tr('integrations.workspace.largeThumbnails')}</button>
        </div>
        {selectedWorkspaceCount > 0 && <div className="flex flex-wrap items-center gap-1" role="group" aria-label={tr('integrations.workspace.selectedImageActions')}>
          <button
            onClick={handleBulkExport}
            className="rounded p-1.5 text-gray-400 hover:bg-gray-800 hover:text-white disabled:cursor-not-allowed disabled:text-gray-700"
            title={tr('promptLibrary.exportSelected')}
            aria-label={tr('promptLibrary.exportSelected')}
          >
            <Package className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleBulkFavorite}
            className="rounded p-1.5 text-gray-400 hover:bg-gray-800 hover:text-pink-300 light:hover:text-pink-800 disabled:cursor-not-allowed disabled:text-gray-700"
            title={allSelectedWorkspaceFavorites ? tr('integrations.workspace.removeSelectedFavorites') : tr('integrations.workspace.favoriteSelected')}
            aria-label={allSelectedWorkspaceFavorites ? tr('integrations.workspace.removeSelectedFavorites') : tr('integrations.workspace.favoriteSelected')}
          >
            <Heart className={`h-3.5 w-3.5 ${allSelectedWorkspaceFavorites ? 'fill-current text-pink-300 light:text-pink-800' : ''}`} />
          </button>
          <button
            onClick={handleBulkTag}
            className="rounded p-1.5 text-gray-400 hover:bg-gray-800 hover:text-blue-300 light:hover:text-blue-800 disabled:cursor-not-allowed disabled:text-gray-700"
            title={tr('integrations.workspace.tagSelected')}
            aria-label={tr('integrations.workspace.tagSelected')}
          >
            <Tag className="h-3.5 w-3.5" />
          </button>
          <div className="relative">
            <button
              onClick={() => setIsRatingMenuOpen((open) => !open)}
              className="rounded p-1.5 text-gray-400 hover:bg-gray-800 hover:text-yellow-300 light:hover:text-yellow-800 disabled:cursor-not-allowed disabled:text-gray-700"
              title={tr('integrations.workspace.rateSelected')}
              aria-label={tr('integrations.workspace.rateSelected')}
            >
              <Star className="h-3.5 w-3.5" />
            </button>
            {isRatingMenuOpen && (
              <div className="absolute left-0 top-full z-[100] mt-1 w-24 overflow-hidden rounded-md border border-gray-700 bg-gray-900 py-1 shadow-xl">
                {[0, 1, 2, 3, 4, 5].map((rating) => (
                  <button
                    key={rating}
                    onClick={() => setSelectedRating(rating === 0 ? null : (rating as ImageRating))}
                    className="block w-full px-2 py-1 text-left text-xs text-gray-200 hover:bg-gray-800"
                  >
                    {rating === 0 ? tr('libraryGallery.clear') : tr('librarySearch.starCount', { count: rating })}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={handleBulkCompare}
            disabled={selectedWorkspaceCount < 2 || selectedWorkspaceCount > 4}
            className="rounded p-1.5 text-gray-400 hover:bg-gray-800 hover:text-purple-300 light:hover:text-purple-800 disabled:cursor-not-allowed disabled:text-gray-700"
            title={selectedWorkspaceCount < 2 ? tr('integrations.workspace.compareMinError') : selectedWorkspaceCount > 4 ? tr('integrations.workspace.compareMaxError') : tr('integrations.workspace.compareSelected')}
            aria-label={tr('integrations.workspace.compareSelected')}
          >
            <GitCompare className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleBulkDelete}
            className="rounded p-1.5 text-gray-400 hover:bg-gray-800 hover:text-red-300 light:hover:text-red-800 disabled:cursor-not-allowed disabled:text-gray-700"
            title={tr('integrations.workspace.deleteSelected')}
            aria-label={tr('integrations.workspace.deleteSelected')}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={clearWorkspaceSelection}
            className="rounded p-1.5 text-gray-400 hover:bg-gray-800 hover:text-white disabled:cursor-not-allowed disabled:text-gray-700"
            title={tr('libraryGallery.clearSelection')}
            aria-label={tr('libraryGallery.clearSelection')}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>}
        {assetActionMessage && <p role="status" className="text-xs text-gray-400">{translatePresentationMessage(assetActionMessage, tr)}</p>}
      </div>
      {visible && (visibleNavigationImages.length === 0 ? (
        <p className="p-3 text-xs text-gray-400">{librarySearch.trim() ? tr('promptLibrary.noMatchingImages') : tr('integrations.workspace.noImagesInView')}</p>
      ) : (
        <div className="min-h-0 flex-1">
          <AutoSizer disableWidth>{({ height }) => (
            <FixedSizeList<LibraryRowData>
              ref={libraryListRef}
              className="scrollbar-thin"
              height={height || 320}
              width="100%"
              itemCount={visibleNavigationImages.length}
              itemSize={large ? 88 : 64}
              itemKey={(index, data) => data.images[index].id}
              itemData={{
                images: visibleNavigationImages,
                activeId: image?.id,
                large,
                onPreviewEnter: startPreview,
                onPreviewLeave: leavePreview,
                selected: selectedImages,
                pendingDeleteIds,
                directories: directoryPathByImageId,
                onClick: handleThumbnailClick,
                onDoubleClick: handleThumbnailDoubleClick,
                onKeyDown: handleThumbnailKeyDown,
                onToggleSelected: updateThumbSelection,
                onToggleFavorite: toggleFavorite,
                onDelete: scheduleInlineDelete,
                onUndoDelete: cancelInlineDelete,
                onContextMenu: showAssetContextMenu,
                onDragStart: startImageFileDrag,
              }}
              initialScrollOffset={libraryScrollOffsetRef.current}
              onScroll={({ scrollOffset }) => {
                if (libraryScrollOffsetRef.current !== scrollOffset) closePreview();
                libraryScrollOffsetRef.current = scrollOffset;
              }}
            >
              {LibraryRow}
            </FixedSizeList>
          )}</AutoSizer>
        </div>
      ))}
      {visible && preview && previewImage && panelRef.current && (
        <WorkspaceImagePreview
          key={previewImage.id}
          image={previewImage}
          prompt={getImagePrompt(previewImage)}
          directoryPath={directoryPathByImageId[previewImage.id] ?? (image?.id === previewImage.id ? directoryPath : undefined)}
          panel={panelRef.current}
          anchor={preview.anchor}
          pointer={preview.followsPointer ? previewPointer : undefined}
          pinned={preview.pinned}
          pinButtonRef={pinButtonRef}
          onEnter={cancelPreviewTimers}
          onLeave={leavePreview}
          onTogglePin={() => setPreview(current => current && { ...current, pinned: !current.pinned })}
          onCopy={() => copyAssetValue(tr('libraryGallery.prompt'), getImagePrompt(previewImage))}
        />
      )}
      {visible && assetContextMenu && (
        <div
          className={workspaceCardClass + ' fixed z-[95] w-56 overflow-y-auto bg-gray-900 py-1 text-xs text-gray-100 shadow-xl'}
          style={{
            left: assetContextMenu.x,
            top: assetContextMenu.above ? undefined : assetContextMenu.y,
            bottom: assetContextMenu.above ? window.innerHeight - assetContextMenu.y : undefined,
            maxHeight: Math.max(0, (assetContextMenu.above ? assetContextMenu.y : window.innerHeight - assetContextMenu.y) - 8),
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <button
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-gray-800"
            onClick={() => inspectAsset(assetContextMenu.image)}
          >
            <Info className="h-3.5 w-3.5" />
            {tr('integrations.workspace.inspectAsset')}</button>
          <button
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-gray-800"
            onClick={() => {
              setPreview({ imageId: assetContextMenu.image.id, anchor: assetContextMenu.anchor, pinned: true, followsPointer: false });
              setAssetContextMenu(null);
            }}
          >
            <Pin className="h-3.5 w-3.5" />
            {tr('integrations.workspace.pinPreview')}</button>
          <button
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-gray-800"
            onClick={() => {
              setAssetContextMenu(null);
              void onOpenWorkflow(assetContextMenu.image);
            }}
          >
            <Workflow className="h-3.5 w-3.5" />
            {tr('imageViewer.details.openComfy')}</button>
          <button
            className={`flex w-full items-center gap-2 px-2.5 py-2 text-left ${
              getCompareTargetImages(assetContextMenu.image).length >= 2 && getCompareTargetImages(assetContextMenu.image).length <= 4
                ? 'hover:bg-gray-800'
                : 'cursor-not-allowed text-gray-500'
            }`}
            disabled={getCompareTargetImages(assetContextMenu.image).length < 2 || getCompareTargetImages(assetContextMenu.image).length > 4}
            onClick={() => openCompareMode(getCompareTargetImages(assetContextMenu.image))}
          >
            <GitCompare className="h-3.5 w-3.5" />
            {tr('integrations.workspace.compareMode')}</button>
          <button
            className={`flex w-full items-center gap-2 px-2.5 py-2 text-left ${
              getImagePrompt(assetContextMenu.image) ? 'hover:bg-gray-800' : 'cursor-not-allowed text-gray-500'
            }`}
            disabled={!getImagePrompt(assetContextMenu.image)}
            onClick={() => copyAssetPrompt(assetContextMenu.image)}
          >
            <Copy className="h-3.5 w-3.5" />
            {tr('libraryGallery.copyPrompt')}</button>
          <div className="my-1 border-t border-gray-700" />
          <button
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-gray-800"
            onClick={() => {
              const target = assetContextMenu.image;
              setAssetContextMenu(null);
              void savePrompt(target, {
                directoryPath: directoryPathByImageId[target.id] ?? (image?.id === target.id ? directoryPath : undefined),
                readAuthoritativeShadow: true,
              }).then(result => {
                setAssetActionMessage(result.status === 'already-saved' ? tr('integrations.workspace.promptAlreadySaved') : tr('integrations.inspector.promptSaved'));
              }).catch(error => {
                setAssetActionMessage(error instanceof Error ? error.message : tr('libraryGallery.couldNotSavePrompt'));
              });
            }}
          >
            <Bookmark size={14} />
            {tr('promptLibrary.savePrompt')}</button>
          <button
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-gray-800"
            onClick={() => exportAssetImage(assetContextMenu.image)}
          >
            <Download className="h-3.5 w-3.5" />
            {tr('libraryGallery.exportImage')}</button>
          <button
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-gray-800"
            onClick={() => exportAssetWorkflow(assetContextMenu.image)}
          >
            <Workflow className="h-3.5 w-3.5" />
            {tr('integrations.workspace.exportWorkflow')}</button>
          <button
            className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-red-300 hover:bg-red-950/40 light:text-red-800 light:hover:bg-red-500/10"
            onClick={() => deleteAsset(assetContextMenu.image)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            {tr('libraryGallery.delete')}</button>
        </div>
      )}
      <TagManagerModal
        isOpen={visible && isTagManagerOpen}
        onClose={() => setIsTagManagerOpen(false)}
        selectedImageIds={selectedWorkspaceIds}
      />
    </div>
  );
}
