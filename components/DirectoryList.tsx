import { useTranslation, type Translate } from '../i18n/useTranslation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Directory, IndexedImage } from '../types';
import { FolderOpen, RotateCcw, Trash2, ChevronDown, Folder, FolderTree, X, EyeOff, Eye, FolderPlus, Edit2, Clipboard } from 'lucide-react';
import { useImageStore } from '../store/useImageStore';
import { transferIndexedImages } from '../services/fileTransferService';
import { useFeatureAccess } from '../hooks/useFeatureAccess';
import { getActiveDragImageIds, clearActiveDragImageIds } from './ImageGrid';
import { clearInternalImageDragData, getInternalImageDragIds } from '../utils/internalImageDrag';
import { getFilesystemPathComparisonKey } from '../utils/filesystemPath';
import { getExcludedFolderAncestor, normalizeLibraryFolderPath as normalizePath } from '../utils/libraryFolderExclusion';

interface DirectoryListProps {
  directories: Directory[];
  onRemoveDirectory: (directoryId: string) => void;
  onUpdateDirectory: (directoryId: string, subPath?: string) => void;
  refreshingDirectories?: Set<string>;
  directoryProgress?: Record<string, { current: number; total: number; phase?: "loading-cache" | "checking" | "repairing" | "updating" | "saving" }>;
  onToggleFolderSelection?: (path: string, ctrlKey: boolean) => void;
  onClearFolderSelection?: () => void;
  isFolderSelected?: (path: string) => boolean;
  selectedFolders?: Set<string>;
  includeSubfolders?: boolean;
  onToggleIncludeSubfolders?: () => void;
  isIndexing?: boolean;
  scanSubfolders?: boolean;
  excludedFolders?: Set<string>;
  onExcludeFolder?: (path: string) => void;
  onIncludeFolder?: (path: string) => void;
  folderToReveal?: { path: string } | null;
  onFolderRevealHandled?: () => void;
}

interface SubfolderNode {
  name: string;
  path: string;
  relativePath: string;
  hasSubfolders?: boolean | null;
}

interface VisibleDirectoryNode {
  key: string;
  path: string;
  parentKey: string | null;
  depth: number;
  hasSubfolders: boolean;
  isExpanded: boolean;
  rootDirectory: Directory;
}

// Case-insensitive, natural ("2" before "10") ordering for folder names, matching how
// Finder / Windows Explorer sort. Fixes the macOS folder tree listing raw APFS order,
// where "A" sorted before "a" (#466).
const folderNameCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

const toForwardSlashes = (path: string) => normalizePath(path);
const makeNodeKey = (rootId: string, relativePath: string) => `${rootId}::${relativePath === '' ? '.' : relativePath}`;

const expandedFolderStorageKey = 'image-metahub-expanded-library-folders';

const readExpandedFolders = (): Set<string> => {
  try {
    const keys: unknown = JSON.parse(window.localStorage.getItem(expandedFolderStorageKey) ?? '[]');
    return new Set(Array.isArray(keys) ? keys.filter((key): key is string => typeof key === 'string') : []);
  } catch {
    return new Set();
  }
};

type NativeFileDragSource = { directoryPath: string; relativePath: string; imageId?: string };

const getBasename = (path: string) => path.replace(/\\/g, '/').split('/').filter(Boolean).pop() || '';

/**
 * A recorded native drag may only be applied to the drop it actually belongs to.
 * The drop must carry OS files, and one of them must be the exact file the drag
 * started with. Identity is the absolute path whenever the desktop bridge can
 * resolve it — matching on the filename alone would let an unrelated `image.png`
 * dragged in from Explorer/Finder move the recorded library image instead.
 */
export const dropMatchesNativeDragSource = (
  event: Pick<React.DragEvent, 'dataTransfer'>,
  source: NativeFileDragSource,
  options: {
    resolveDroppedFilePath?: (file: File) => string;
    /** Overridable for tests; defaults to the running platform. */
    platform?: string;
  } = {},
): boolean => {
  const resolveDroppedFilePath = options.resolveDroppedFilePath
    ?? ((file: File) => window.electronAPI?.getPathForFile?.(file) ?? '');

  const dataTransfer = event.dataTransfer;
  if (!dataTransfer) return false;
  if (!Array.from(dataTransfer.types || []).includes('Files')) return false;

  const droppedFiles = Array.from(dataTransfer.files || []);
  if (droppedFiles.length === 0) return false;

  // Case folding is platform-dependent: on a case-sensitive filesystem
  // /library/A/render.png and /library/a/render.png are different files, and
  // treating them as equal would move the wrong one.
  const comparisonKey = (value: string) => getFilesystemPathComparisonKey(value, options.platform);

  const expectedKey = comparisonKey(`${source.directoryPath}/${source.relativePath}`);
  const droppedKeys = droppedFiles
    .map((file) => {
      try {
        return resolveDroppedFilePath(file);
      } catch {
        return '';
      }
    })
    .filter((path): path is string => typeof path === 'string' && path.length > 0)
    .map(comparisonKey);

  if (droppedKeys.length > 0) {
    return droppedKeys.includes(expectedKey);
  }

  // No absolute path available (browser build, or the bridge could not resolve
  // it). Fall back to the filename, which is weaker but still rejects drops that
  // have nothing to do with the recorded drag.
  const expectedName = getBasename(source.relativePath);
  if (!expectedName) return false;
  const expectedNameKey = comparisonKey(expectedName);
  return droppedFiles.some((file) => comparisonKey(file.name) === expectedNameKey);
};

const getRelativePath = (rootPath: string, targetPath: string) => {
  const normalizedRoot = toForwardSlashes(rootPath);
  const normalizedTarget = toForwardSlashes(targetPath);
  if (!normalizedRoot) {
    return normalizedTarget;
  }
  if (normalizedRoot === normalizedTarget) {
    return '';
  }
  if (normalizedTarget.startsWith(`${normalizedRoot}/`)) {
    return normalizedTarget.slice(normalizedRoot.length + 1);
  }
  return normalizedTarget;
};

const findRootDirectoryForPath = (directories: Directory[], targetPath: string): Directory | undefined => {
  const normalizedTarget = toForwardSlashes(targetPath).toLowerCase();

  return directories
    .filter((directory) => {
      const normalizedRoot = toForwardSlashes(directory.path).toLowerCase();
      return normalizedTarget === normalizedRoot || normalizedTarget.startsWith(`${normalizedRoot}/`);
    })
    .sort((a, b) => b.path.length - a.path.length)[0];
};

const createTransferDestination = (directories: Directory[], destinationPath: string) => {
  const rootDirectory = findRootDirectoryForPath(directories, destinationPath);
  if (!rootDirectory) {
    return null;
  }

  const relativePath = getRelativePath(rootDirectory.path, destinationPath);

  return {
    ...rootDirectory,
    path: destinationPath,
    name: relativePath || rootDirectory.name,
    rootDirectoryPath: rootDirectory.path,
    destinationRelativePath: relativePath,
    displayName: relativePath ? `${rootDirectory.name}/${relativePath}` : rootDirectory.name,
  };
};

const joinElectronPath = async (t: Translate, ...paths: string[]): Promise<string | null> => {
  const result = await (window as any).electronAPI.joinPaths(...paths);
  if (typeof result === 'string') {
    return result;
  }
  if (result?.success && typeof result.path === 'string') {
    return result.path;
  }
  useImageStore.getState().setError(result?.error || t('libraryFolders.resolvePathFailed'));
  return null;
};

const getElectronDirname = async (t: Translate, filePath: string): Promise<string | null> => {
  const result = await window.electronAPI?.dirname(filePath);
  if (result?.success && typeof result.path === 'string') {
    return result.path;
  }
  useImageStore.getState().setError(result?.error || t('libraryFolders.resolveParentFailed'));
  return null;
};

const renameIndexedRootInStore = (oldPath: string, newPath: string, newName: string) => {
  const store = useImageStore.getState();
  const normalizedOldPath = normalizePath(oldPath);
  const normalizedNewPath = normalizePath(newPath);
  const isSameOrNestedPath = (targetPath: string) => {
    const normalizedTarget = normalizePath(targetPath);
    return normalizedTarget === normalizedOldPath || normalizedTarget.startsWith(`${normalizedOldPath}/`);
  };
  const remapPathPrefix = (targetPath: string) => {
    const normalizedTarget = normalizePath(targetPath);
    if (!isSameOrNestedPath(normalizedTarget)) {
      return targetPath;
    }
    return `${normalizedNewPath}${normalizedTarget.slice(normalizedOldPath.length)}`;
  };
  const replaceImageId = (imageId: string) => {
    const separatorIndex = imageId.indexOf('::');
    if (separatorIndex < 0) {
      return imageId;
    }

    const directoryId = imageId.slice(0, separatorIndex);
    const remappedDirectoryId = remapPathPrefix(directoryId);
    return remappedDirectoryId === directoryId
      ? imageId
      : `${remappedDirectoryId}${imageId.slice(separatorIndex)}`;
  };
  const remapImage = (image: IndexedImage | null): IndexedImage | null => (
    image?.directoryId && isSameOrNestedPath(image.directoryId)
      ? { ...image, id: replaceImageId(image.id), directoryId: remapPathPrefix(image.directoryId) }
      : image
  );
  const remapImageList = (images: IndexedImage[] | null): IndexedImage[] | null => (
    images ? images.map((image) => remapImage(image) ?? image) : null
  );

  const nextDirectories = store.directories.map((directory) =>
    isSameOrNestedPath(directory.path)
      ? {
          ...directory,
          id: remapPathPrefix(directory.id),
          path: remapPathPrefix(directory.path),
          name: normalizePath(directory.path) === normalizedOldPath ? newName : directory.name,
        }
      : directory
  );

  const nextImages = store.images.map((image) =>
    remapImage(image) ?? image
  );

  const nextSelectedImages = new Set<string>();
  for (const id of store.selectedImages) {
    nextSelectedImages.add(replaceImageId(id));
  }

  const nextClipboard = store.clipboard
    ? { ...store.clipboard, imageIds: store.clipboard.imageIds.map(replaceImageId) }
    : null;

  const nextSelectedFolders = new Set<string>();
  for (const folder of store.selectedFolders) {
    nextSelectedFolders.add(remapPathPrefix(folder));
  }

  const nextExcludedFolders = new Set<string>();
  for (const folder of store.excludedFolders) {
    nextExcludedFolders.add(remapPathPrefix(folder));
  }

  const nextAnnotations = new Map<string, any>();
  store.annotations.forEach((annotation, imageId) => {
    const nextImageId = replaceImageId(imageId);
    nextAnnotations.set(nextImageId, { ...annotation, imageId: nextImageId });
  });
  const nextFilteredImages = remapImageList(store.filteredImages) ?? [];
  // activeImageScope is a descriptor (model/cluster/collection id), not image references,
  // so a path remap leaves it untouched.
  const nextClusterNavigationContext = remapImageList(store.clusterNavigationContext);
  const nextComparisonImages = remapImageList(store.comparisonImages) ?? [];

  useImageStore.setState({
    directories: nextDirectories,
    images: nextImages,
    filteredImages: nextFilteredImages,
    selectedImage: remapImage(store.selectedImage),
    previewImage: remapImage(store.previewImage),
    clusterNavigationContext: nextClusterNavigationContext,
    comparisonImages: nextComparisonImages,
    selectedImages: nextSelectedImages,
    clipboard: nextClipboard,
    selectedFolders: nextSelectedFolders,
    excludedFolders: nextExcludedFolders,
    annotations: nextAnnotations,
  });

  const persistentDirectories = nextDirectories.filter((directory) => !directory.transient);
  localStorage.setItem(
    'image-metahub-directories',
    JSON.stringify(persistentDirectories.map((directory) => directory.path)),
  );
  localStorage.setItem(
    'image-metahub-directory-watchers',
    JSON.stringify(Object.fromEntries(persistentDirectories.map((directory) => [
      directory.id,
      { enabled: !!directory.autoWatch, path: directory.path },
    ]))),
  );

  return nextDirectories;
};

const rebindRootWatchers = async (t: Translate, watchers: Array<{ oldDirectoryId: string; newDirectoryId: string; newPath: string }>) => {
  if (typeof window === 'undefined' || !window.electronAPI) {
    return;
  }

  for (const watcher of watchers) {
    const stopResult = await window.electronAPI.stopWatchingDirectory?.({ directoryId: watcher.oldDirectoryId });
    if (stopResult && !stopResult.success) {
      console.warn('Failed to stop watcher for renamed folder:', (stopResult as { error?: string }).error);
    }

    const startResult = await window.electronAPI.startWatchingDirectory?.({
      directoryId: watcher.newDirectoryId,
      dirPath: watcher.newPath,
    });
    if (startResult && !startResult.success) {
      useImageStore.getState().setError(startResult.error || t('libraryFolders.restartWatcherFailed'));
    }
  }
};

export default function DirectoryList({
  directories,
  onRemoveDirectory,
  onUpdateDirectory,
  refreshingDirectories,
  directoryProgress,
  onToggleFolderSelection,
  onClearFolderSelection,
  isFolderSelected,
  selectedFolders = new Set<string>(),
  includeSubfolders = true,
  onToggleIncludeSubfolders,
  isIndexing = false,
  scanSubfolders = false,
  excludedFolders,
  onExcludeFolder,
  onIncludeFolder,
  folderToReveal,
  onFolderRevealHandled
}: DirectoryListProps) {
  const { t } = useTranslation();
  const [expandedNodes, setExpandedNodes] = useState(readExpandedFolders);
  const [subfolderCache, setSubfolderCache] = useState<Map<string, SubfolderNode[]>>(new Map());
  const [loadingNodes, setLoadingNodes] = useState<Set<string>>(new Set());
  const [autoMarkedNodes, setAutoMarkedNodes] = useState<Set<string>>(new Set());
  const [isExpanded, setIsExpanded] = useState(true);
  const attemptedSubfolderLoads = useRef(new Set<string>());
  const subfolderRequests = useRef(new Map<string, symbol>());
  const [dragOverPath, setDragOverPath] = useState<string | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const clipboard = useImageStore(state => state.clipboard);
  const { canUseFileManagement, showProModal } = useFeatureAccess();
  const [folderPrompt, setFolderPrompt] = useState<{
    mode: 'new' | 'rename';
    targetPath: string;
    defaultValue: string;
    onConfirm: (value: string) => void;
  } | null>(null);
  const [folderPromptValue, setFolderPromptValue] = useState('');
  const folderPromptInputRef = useRef<HTMLInputElement>(null);
  const [contextMenu, setContextMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    path: string;
  } | null>(null);
  const treeRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [pendingRevealKey, setPendingRevealKey] = useState<string | null>(null);
  const treeKeyboardActiveRef = useRef(false);
  const nativeFileDragSourceRef = useRef<NativeFileDragSource | null>(null);
  const nativeFileDragClearTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubscribe = window.electronAPI?.onNativeFileDragStarted?.((source) => {
      nativeFileDragSourceRef.current = source;
      if (nativeFileDragClearTimeoutRef.current !== null) {
        window.clearTimeout(nativeFileDragClearTimeoutRef.current);
      }
      nativeFileDragClearTimeoutRef.current = window.setTimeout(() => {
        nativeFileDragSourceRef.current = null;
        nativeFileDragClearTimeoutRef.current = null;
      }, 30_000);
    });

    return () => {
      unsubscribe?.();
      if (nativeFileDragClearTimeoutRef.current !== null) {
        window.clearTimeout(nativeFileDragClearTimeoutRef.current);
      }
    };
  }, []);

  // Focus input when prompt opens
  useEffect(() => {
    if (folderPrompt) {
      setFolderPromptValue(folderPrompt.defaultValue);
      setTimeout(() => folderPromptInputRef.current?.focus(), 50);
    }
  }, [folderPrompt]);

  const loadSubfolders = useCallback(async (
    nodeKey: string,
    nodePath: string,
    rootDirectory: Directory
  ) => {
    const request = Symbol();
    subfolderRequests.current.set(nodeKey, request);
    try {
      setLoadingNodes(prev => {
        const next = new Set(prev);
        next.add(nodeKey);
        return next;
      });

      if (window.electronAPI?.listSubfolders) {
        const result = await window.electronAPI.listSubfolders(nodePath, { includeChildPresence: true });
        if (subfolderRequests.current.get(nodeKey) !== request) return;

        if (result.success) {
          const subfolders: SubfolderNode[] = (result.subfolders || [])
            .map((subfolder) => ({
              ...subfolder,
              relativePath: getRelativePath(rootDirectory.path, subfolder.path)
            }))
            .sort((a: SubfolderNode, b: SubfolderNode) => folderNameCollator.compare(a.name, b.name));

          for (const child of subfolders) {
            attemptedSubfolderLoads.current.delete(makeNodeKey(rootDirectory.id, child.relativePath));
          }
          setSubfolderCache(prev => {
            const next = new Map(prev);
            next.set(nodeKey, subfolders);
            const relativePath = getRelativePath(rootDirectory.path, nodePath);
            if (relativePath) {
              const parentKey = makeNodeKey(rootDirectory.id, relativePath.split('/').slice(0, -1).join('/'));
              const siblings = next.get(parentKey);
              if (siblings) {
                next.set(parentKey, siblings.map((child) => child.relativePath === relativePath
                  ? { ...child, hasSubfolders: subfolders.length > 0 }
                  : child));
              }
            }
            for (const child of subfolders) {
              const childKey = makeNodeKey(rootDirectory.id, child.relativePath);
              const cached = next.get(childKey);
              if (cached && typeof child.hasSubfolders === 'boolean' && (cached.length > 0) !== child.hasSubfolders) {
                next.delete(childKey);
              }
            }
            return next;
          });
        } else {
          console.error('Failed to load subfolders:', result.error);
        }
      }
    } catch (error) {
      console.error('Error loading subfolders:', error);
    } finally {
      if (subfolderRequests.current.get(nodeKey) === request) {
        subfolderRequests.current.delete(nodeKey);
        setLoadingNodes(prev => {
          const next = new Set(prev);
          next.delete(nodeKey);
          return next;
        });
      }
    }
  }, []);

  const invalidateFolderTree = useCallback((nodeKey: string, descendantPrefix: string) => {
    const isInBranch = (key: string) => key === nodeKey || key.startsWith(descendantPrefix);
    for (const key of subfolderRequests.current.keys()) {
      if (isInBranch(key)) subfolderRequests.current.delete(key);
    }
    for (const key of attemptedSubfolderLoads.current) {
      if (isInBranch(key)) attemptedSubfolderLoads.current.delete(key);
    }
    setLoadingNodes((previous) => new Set([...previous].filter((key) => !isInBranch(key))));
    setSubfolderCache((previous) => new Map([...previous].filter(([key]) => !isInBranch(key))));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(expandedFolderStorageKey, JSON.stringify([...expandedNodes]));
    } catch (error) {
      console.warn('Failed to save expanded library folders:', error);
    }
  }, [expandedNodes]);

  const handleToggleNode = useCallback((nodeKey: string) => {
    // Reopening a folder allows a failed listing to be retried.
    attemptedSubfolderLoads.current.delete(nodeKey);
    setExpandedNodes(prev => {
      const next = new Set(prev);
      if (next.has(nodeKey)) {
        next.delete(nodeKey);
      } else {
        next.add(nodeKey);
      }
      return next;
    });
  }, []);

  const handleOpenInExplorer = async (path: string) => {
    try {
      const isElectron = typeof window !== 'undefined' && (window as any).electronAPI;
      if (isElectron && (window as any).electronAPI.showItemInFolder) {
        const result = await (window as any).electronAPI.showItemInFolder(path);
        if (!result.success) {
          console.error('Failed to open folder:', result.error);
          alert(result.error || t('libraryFolders.openFailed'));
        }
      } else {
        alert(t('libraryFolders.desktopRequired'));
      }
    } catch (error) {
      console.error('Error opening folder:', error);
      alert(t('libraryFolders.openFailed'));
    }
  };

  const handleFolderClick = useCallback((
    path: string,
    event: React.MouseEvent
  ) => {
    event.stopPropagation();
    treeKeyboardActiveRef.current = true;
    treeRef.current?.focus({ preventScroll: true });
    if (!onToggleFolderSelection) return;
    onToggleFolderSelection(path, event.ctrlKey || event.metaKey);
  }, [onToggleFolderSelection]);

  const registerNodeRef = useCallback((nodeKey: string) => (element: HTMLDivElement | null) => {
    if (element) {
      nodeRefs.current.set(nodeKey, element);
    } else {
      nodeRefs.current.delete(nodeKey);
    }
  }, []);

  const scrollNodeIntoView = useCallback((nodeKey: string) => {
    requestAnimationFrame(() => {
      const element = nodeRefs.current.get(nodeKey);
      element?.scrollIntoView?.({
        block: 'nearest',
        inline: 'nearest',
      });
    });
  }, []);

  const handleContextMenu = useCallback((
    event: React.MouseEvent,
    path: string
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setContextMenu({
      visible: true,
      x: event.clientX,
      y: event.clientY,
      path
    });
  }, []);

  // Click outside handler to close context menu
  useEffect(() => {
    const handleClickOutside = () => setContextMenu(null);
    if (contextMenu) {
      // Use bubble phase (not capture) so stopPropagation on the menu container works
      window.addEventListener('click', handleClickOutside);
      return () => window.removeEventListener('click', handleClickOutside);
    }
  }, [contextMenu]);

  const handleDragOver = useCallback((e: React.DragEvent, path: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      // Electron's native drag advertises copy. The transfer mode is chosen on drop.
      const isFileDrag = Array.from(e.dataTransfer.types || []).includes('Files');
      e.dataTransfer.dropEffect = isFileDrag || e.ctrlKey || e.altKey ? 'copy' : 'move';
    }
    setDragOverPath(normalizePath(path));
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverPath(null);
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent, destPath: string, rootDirId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverPath(null);

    if (!canUseFileManagement) {
      showProModal('file_management');
      return;
    }

    // The gallery's native drop resolves the selection after matching the OS file.
    let imageIds = getActiveDragImageIds();
    clearActiveDragImageIds();
    if (imageIds.length === 0) imageIds = getInternalImageDragIds(e.dataTransfer);
    clearInternalImageDragData();

    // Electron native drags (from the image viewer, including detached windows) arrive
    // as a plain OS file drop with no internal payload. The recorded drag source is only
    // trustworthy when the dropped file is actually the one that drag started with —
    // otherwise an unrelated file dropped from Explorer/Finder would move that image.
    if (imageIds.length === 0 && nativeFileDragSourceRef.current
      && dropMatchesNativeDragSource(e, nativeFileDragSourceRef.current)) {
      const source = nativeFileDragSourceRef.current;
      nativeFileDragSourceRef.current = null;
      // Same platform-aware comparison as the drag/drop match above: folding case
      // unconditionally would collide distinct files on a case-sensitive filesystem.
      const sourcePath = getFilesystemPathComparisonKey(`${source.directoryPath}/${source.relativePath}`);
      const indexedImages = useImageStore.getState().images;
      imageIds = source.imageId && indexedImages.some((image) => image.id === source.imageId)
        ? [source.imageId]
        : indexedImages.filter((image) => {
          const imageDirectoryPath = directories.find((directory) => directory.id === image.directoryId)?.path
            ?? image.directoryId;
          const relativePath = image.id.split('::').slice(1).join('::') || image.name;
          return getFilesystemPathComparisonKey(`${imageDirectoryPath}/${relativePath}`) === sourcePath;
        })
        .map((image) => image.id);
    }

    if (imageIds.length === 0) return;

    try {
      const imagesToTransfer = useImageStore.getState().images.filter(img => imageIds.includes(img.id));
      const destinationDirectory = createTransferDestination(directories, destPath);
      if (imagesToTransfer.length > 0 && destinationDirectory) {
        setIsTransferring(true);
        const result = await transferIndexedImages({
          images: imagesToTransfer,
          destinationDirectory,
          mode: e.ctrlKey || e.altKey ? 'copy' : 'move',
        });
        if (result.success) {
          onUpdateDirectory(destinationDirectory.id, destPath);
        }
      }
    } catch (err) {
      console.error('Drop transfer failed:', err);
    } finally {
      setIsTransferring(false);
    }
  }, [canUseFileManagement, showProModal, onUpdateDirectory, directories]);

  const canExpandFolder = useCallback((key: string, hasChildren?: boolean | null) => {
    const children = subfolderCache.get(key);
    return children ? children.length > 0 : hasChildren !== false;
  }, [subfolderCache]);

  const renderSubfolderList = useCallback((rootDirectory: Directory, parentKey: string): React.ReactNode => {
    const children = subfolderCache.get(parentKey) || [];

    return children.map(child => {
      const childKey = makeNodeKey(rootDirectory.id, child.relativePath);
      const isExpandedNode = expandedNodes.has(childKey);
      const isLoadingNode = loadingNodes.has(childKey);
      const grandchildren = subfolderCache.get(childKey) || [];
      const isSelected = isFolderSelected ? isFolderSelected(child.path) : false;

      const isDirectlyExcluded = excludedFolders?.has(normalizePath(child.path));
      const excludedAncestor = getExcludedFolderAncestor(child.path, excludedFolders);
      const isExcluded = isDirectlyExcluded || (excludedAncestor !== undefined);
      const hasSubfolders = canExpandFolder(childKey, child.hasSubfolders);

      return (
        <li key={childKey} className="py-1">
          <div
            ref={registerNodeRef(childKey)}
            tabIndex={-1}
            title={excludedAncestor !== undefined ? t('libraryFolders.excludedByFolder', { folder: getBasename(excludedAncestor) || '/' }) : undefined}
            className={`flex items-center cursor-pointer rounded px-2 py-1 transition-colors group ${
              isSelected
                ? 'bg-blue-500/15 ring-1 ring-blue-500/30 hover:bg-blue-500/20'
                : 'hover:bg-gray-700/50'
            } ${dragOverPath === normalizePath(child.path) ? 'ring-2 ring-blue-400 bg-blue-500/20' : ''}`}
            onClick={(e) => handleFolderClick(child.path, e)}
            onContextMenu={(e) => handleContextMenu(e, child.path)}
            onDragOver={(e) => handleDragOver(e, child.path)}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, child.path, rootDirectory.id)}
          >
            {hasSubfolders ? (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleNode(childKey);
                }}
                className="text-gray-500 hover:text-gray-300 transition-colors mr-1 flex-shrink-0"
                aria-expanded={isExpandedNode}
                title={isExpandedNode ? t('libraryFolders.hideSubfolders') : t('libraryFolders.showSubfolders')}
                aria-label={isExpandedNode ? t('libraryFolders.hideSubfolders') : t('libraryFolders.showSubfolders')}
              >
                <ChevronDown
                  className={`w-3 h-3 transition-transform ${isExpandedNode ? 'rotate-0' : '-rotate-90'}`}
                />
              </button>
            ) : (
              <div className="w-3 mr-1 flex-shrink-0" /> // Spacer
            )}
            
            <Folder className={`w-3 h-3 mr-2 ${isExcluded ? 'text-gray-600' : isSelected ? 'text-blue-300 light:text-gray-100' : 'text-gray-400'}`} />
            <span className={`text-sm truncate flex-1 ${isExcluded ? 'text-gray-400 light:text-gray-600' : isSelected ? 'text-blue-100 light:text-gray-100' : 'text-gray-300'} ${isDirectlyExcluded ? 'line-through' : ''}`}>{child.name}</span>
            
            {/* Action Buttons (Visible on Hover) */}
            <div className="flex items-center space-x-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity ml-2">
                {isExcluded ? (
                  isDirectlyExcluded && excludedAncestor === undefined && onIncludeFolder && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onIncludeFolder(normalizePath(child.path));
                        }}
                        disabled={isIndexing}
                        className={`p-1 rounded hover:bg-gray-600 transition-colors ${
                            isIndexing ? 'text-gray-600 cursor-not-allowed' : 'text-gray-400 hover:text-gray-100'
                        }`}
                        title={t('libraryFolders.includeFolder')}
                        aria-label={t('libraryFolders.includeFolder')}
                    >
                        <Eye className="w-3 h-3" />
                    </button>
                  )
                ) : (
                  <>
                     <button
                        onClick={(e) => {
                            e.stopPropagation();
                            // Refresh via parent, passing specific subpath
                            onUpdateDirectory(rootDirectory.id, child.path);
                            
                            // Also refresh subfolders for this specific node
                            invalidateFolderTree(childKey, `${childKey}/`);
                            // If it was expanded or has subfolders, reload them
                            // Even if it wasn't, checking again is good practice on refresh
                            void loadSubfolders(childKey, child.path, rootDirectory);
                        }}
                        disabled={isIndexing}
                        className={`p-1 rounded hover:bg-gray-600 transition-colors ${
                            isIndexing ? 'text-gray-600 cursor-not-allowed' : 'text-gray-400 hover:text-white'
                        }`}
                        title={t('libraryFolders.refreshFolder')}
                        aria-label={t('libraryFolders.refreshFolder')}
                    >
                        <RotateCcw className="w-3 h-3" />
                    </button>
                    {onExcludeFolder && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onExcludeFolder(normalizePath(child.path));
                            }}
                            disabled={isIndexing}
                            className={`p-1 rounded hover:bg-gray-600 transition-colors ${
                                isIndexing ? 'text-gray-600 cursor-not-allowed' : 'text-gray-400 hover:text-red-400'
                            }`}
                            title={t('libraryFolders.excludeFolder')}
                            aria-label={t('libraryFolders.excludeFolder')}
                        >
                            <EyeOff className="w-3 h-3" />
                        </button>
                    )}
                  </>
                )}
            </div>
          </div>
          {isExpandedNode && hasSubfolders && (
            <ul className="ml-4 mt-1 space-y-1 border-l border-gray-700 pl-2">
              {isLoadingNode ? (
                <li className="text-xs text-gray-500 italic py-1">{t('libraryFolders.loadingSubfolders')}</li>
              ) : grandchildren.length > 0 ? (
                renderSubfolderList(rootDirectory, childKey)
              ) : null}
            </ul>
          )}
        </li>
      );
    });
  }, [
    dragOverPath,
    expandedNodes,
    canExpandFolder,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    handleFolderClick,
    handleContextMenu,
    handleToggleNode,
    isFolderSelected,
    loadingNodes,
    subfolderCache,
    excludedFolders,
    onIncludeFolder,
    onExcludeFolder,
    t,
    isIndexing,
    onUpdateDirectory,
    loadSubfolders,
    invalidateFolderTree,
  ]);

  const visibleNodes = useMemo<VisibleDirectoryNode[]>(() => {
    const nodes: VisibleDirectoryNode[] = [];

    const appendChildren = (
      rootDirectory: Directory,
      parentKey: string,
      depth: number,
    ) => {
      const children = subfolderCache.get(parentKey) || [];

      for (const child of children) {
        const childKey = makeNodeKey(rootDirectory.id, child.relativePath);
        const hasSubfolders = canExpandFolder(childKey, child.hasSubfolders);
        const isExpandedNode = expandedNodes.has(childKey);

        nodes.push({
          key: childKey,
          path: child.path,
          parentKey,
          depth,
          hasSubfolders,
          isExpanded: isExpandedNode,
          rootDirectory,
        });

        if (isExpandedNode && hasSubfolders) {
          appendChildren(rootDirectory, childKey, depth + 1);
        }
      }
    };

    for (const dir of directories) {
      const rootKey = makeNodeKey(dir.id, '');
      const hasSubfolders = canExpandFolder(rootKey);
      const isExpandedNode = expandedNodes.has(rootKey);

      nodes.push({
        key: rootKey,
        path: dir.path,
        parentKey: null,
        depth: 0,
        hasSubfolders,
        isExpanded: isExpandedNode,
        rootDirectory: dir,
      });

      if (scanSubfolders && isExpandedNode && hasSubfolders) {
        appendChildren(dir, rootKey, 1);
      }
    }

    return nodes;
  }, [canExpandFolder, directories, expandedNodes, scanSubfolders, subfolderCache]);

  const revealFolder = useCallback((path: string) => {
    const rootDirectory = findRootDirectoryForPath(directories, path);
    if (!rootDirectory) return;

    const relativePath = getRelativePath(rootDirectory.path, path);
    setIsExpanded(true);
    if (relativePath) {
      const parts = relativePath.split('/');
      setExpandedNodes((previous) => {
        const next = new Set(previous);
        parts.forEach((_, index) => next.add(makeNodeKey(rootDirectory.id, parts.slice(0, index).join('/'))));
        return next;
      });
    }
    onToggleFolderSelection?.(path, false);
    setPendingRevealKey(makeNodeKey(rootDirectory.id, relativePath));
  }, [directories, onToggleFolderSelection]);

  const handledReveal = useRef<typeof folderToReveal>(null);
  useEffect(() => {
    if (!folderToReveal || handledReveal.current === folderToReveal) return;
    handledReveal.current = folderToReveal;
    revealFolder(folderToReveal.path);
    onFolderRevealHandled?.();
  }, [folderToReveal, onFolderRevealHandled, revealFolder]);

  useEffect(() => {
    if (!pendingRevealKey) return;
    const row = nodeRefs.current.get(pendingRevealKey);
    if (!row) return;
    treeKeyboardActiveRef.current = true;
    row.focus({ preventScroll: true });
    scrollNodeIntoView(pendingRevealKey);
    setPendingRevealKey(null);
  }, [isExpanded, pendingRevealKey, scrollNodeIntoView, visibleNodes]);

  useEffect(() => {
    if (!scanSubfolders || !isExpanded || !window.electronAPI?.listSubfolders) return;

    // Nested folders appear here after the listing for their parent comes back.
    const attempted = attemptedSubfolderLoads.current;
    for (const node of visibleNodes) {
      if (!node.isExpanded || !node.hasSubfolders || subfolderCache.has(node.key) || loadingNodes.has(node.key) || attempted.has(node.key)) {
        continue;
      }
      attempted.add(node.key);
      void loadSubfolders(node.key, node.path, node.rootDirectory);
    }
  }, [isExpanded, loadSubfolders, loadingNodes, scanSubfolders, subfolderCache, visibleNodes]);

  useEffect(() => {
    const handleGlobalPointerDown = (event: MouseEvent) => {
      if (!treeRef.current?.contains(event.target as Node)) {
        treeKeyboardActiveRef.current = false;
      }
    };

    const handleGlobalFocusIn = (event: FocusEvent) => {
      if (!treeRef.current?.contains(event.target as Node)) {
        treeKeyboardActiveRef.current = false;
      }
    };

    document.addEventListener('mousedown', handleGlobalPointerDown, true);
    document.addEventListener('focusin', handleGlobalFocusIn);

    return () => {
      document.removeEventListener('mousedown', handleGlobalPointerDown, true);
      document.removeEventListener('focusin', handleGlobalFocusIn);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!treeKeyboardActiveRef.current || !visibleNodes.length || !onToggleFolderSelection) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTyping = !!target?.closest('input, textarea, select, [contenteditable="true"]');
      const isInModal = document.querySelector('[role="dialog"]') !== null;
      if (isTyping || isInModal) {
        return;
      }

      const selectedPaths = Array.from(selectedFolders);
      const selectedIndex = visibleNodes.findIndex((node) =>
        selectedPaths.includes(normalizePath(node.path))
      );
      const currentIndex = selectedIndex >= 0 ? selectedIndex : 0;
      const currentNode = visibleNodes[currentIndex];
      const pageStep = Math.max(5, Math.min(12, visibleNodes.length > 20 ? 10 : 5));

      const selectNodeAt = (index: number) => {
        const safeIndex = Math.max(0, Math.min(visibleNodes.length - 1, index));
        const nextNode = visibleNodes[safeIndex];
        if (selectedIndex >= 0 && safeIndex === currentIndex) {
          treeRef.current?.focus({ preventScroll: true });
          scrollNodeIntoView(nextNode.key);
          return;
        }
        onToggleFolderSelection(nextNode.path, false);
        treeRef.current?.focus({ preventScroll: true });
        scrollNodeIntoView(nextNode.key);
      };

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        selectNodeAt(currentIndex + 1);
        return;
      }

      if (event.key === 'ArrowUp') {
        event.preventDefault();
        selectNodeAt(currentIndex - 1);
        return;
      }

      if (event.key === 'PageDown') {
        event.preventDefault();
        selectNodeAt(currentIndex + pageStep);
        return;
      }

      if (event.key === 'PageUp') {
        event.preventDefault();
        selectNodeAt(currentIndex - pageStep);
        return;
      }

      if (event.key === 'Home') {
        event.preventDefault();
        selectNodeAt(0);
        return;
      }

      if (event.key === 'End') {
        event.preventDefault();
        selectNodeAt(visibleNodes.length - 1);
        return;
      }

      if (event.key === 'ArrowRight' && scanSubfolders && currentNode.hasSubfolders) {
        event.preventDefault();
        if (!currentNode.isExpanded) {
          handleToggleNode(currentNode.key);
          return;
        }

        const nextNode = visibleNodes[currentIndex + 1];
        if (nextNode && nextNode.parentKey === currentNode.key) {
          selectNodeAt(currentIndex + 1);
        }
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (currentNode.isExpanded && currentNode.hasSubfolders) {
          handleToggleNode(currentNode.key);
          return;
        }

        if (currentNode.parentKey) {
          const parentIndex = visibleNodes.findIndex((node) => node.key === currentNode.parentKey);
          if (parentIndex >= 0) {
            selectNodeAt(parentIndex);
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleToggleNode, onToggleFolderSelection, scanSubfolders, selectedFolders, visibleNodes]);

  const contextExcludedAncestor = contextMenu ? getExcludedFolderAncestor(contextMenu.path, excludedFolders) : undefined;

  return (
    <div
      ref={treeRef}
      className="border-b border-gray-700 outline-none"
      data-sidebar-tree="true"
      tabIndex={0}
      onFocus={() => {
        treeKeyboardActiveRef.current = true;
      }}
      onMouseDownCapture={() => {
        treeKeyboardActiveRef.current = true;
      }}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsExpanded(!isExpanded)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setIsExpanded(prev => !prev);
          }
        }}
        className="w-full flex items-center justify-between p-4 hover:bg-gray-700/50 transition-colors"
        aria-expanded={isExpanded}
      >
        <div className="flex items-center space-x-2">
          <span className="text-gray-300 font-medium">{t('libraryFolders.folders')}</span>
          <span className="text-xs bg-gray-700 text-gray-400 px-2 py-0.5 rounded border border-gray-600">
            {directories.length}
          </span>
          {onToggleIncludeSubfolders && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleIncludeSubfolders();
              }}
              className={`p-1.5 rounded-md border transition-all ${
                includeSubfolders
                  ? 'bg-gray-800 border-gray-700 text-gray-200 hover:bg-gray-700'
                  : 'bg-transparent border-transparent text-gray-500 hover:text-gray-300 hover:bg-gray-700/50'
              }`}
              title={includeSubfolders ? t('libraryFolders.recursive') : t('libraryFolders.flat')}
              aria-label={includeSubfolders ? t('libraryFolders.recursive') : t('libraryFolders.flat')}
            >
              {includeSubfolders ? <FolderTree className="w-3.5 h-3.5" /> : <Folder className="w-3.5 h-3.5" />}
            </button>
          )}
          {selectedFolders.size > 0 && onClearFolderSelection && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClearFolderSelection();
              }}
              className="p-1 rounded-full text-gray-500 hover:text-red-400 hover:bg-gray-700/50 transition-colors"
              title={t('libraryFolders.clearSelection')}
              aria-label={t('libraryFolders.clearSelection')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 transform transition-transform ${isExpanded ? 'rotate-180' : ''}`}
        />
      </div>
      {isExpanded && (
        <div className="px-4 pb-4">
          <ul className="space-y-1">
            {directories.map((dir) => {
              const rootKey = makeNodeKey(dir.id, '');
              const isRootExpanded = expandedNodes.has(rootKey);
              const isRootLoading = loadingNodes.has(rootKey);
              const rootChildren = subfolderCache.get(rootKey) || [];
              const isRefreshing = refreshingDirectories?.has(dir.id) ?? false;
              const isRootSelected = isFolderSelected ? isFolderSelected(dir.path) : false;
              const progressEntry = directoryProgress?.[dir.id];
              const isScanning = !!progressEntry && progressEntry.total === 0;
              const phase = progressEntry?.phase;
              const phaseLabel = phase && t(({
                'loading-cache': 'libraryFolders.loadingCacheShort',
                checking: 'libraryFolders.checkingShort',
                repairing: 'libraryFolders.repairingShort',
                updating: 'libraryFolders.updatingShort',
                saving: 'libraryFolders.savingShort',
              } as const)[phase]);
              const progressPercent = progressEntry && progressEntry.total > 0
                ? Math.max(0, Math.min(100, (progressEntry.current / progressEntry.total) * 100))
                : 0;
              
              const hasSubfolders = canExpandFolder(rootKey);
              const isRootDirectlyExcluded = excludedFolders?.has(normalizePath(dir.path));
              const rootExcludedAncestor = getExcludedFolderAncestor(dir.path, excludedFolders);
              const isRootExcluded = isRootDirectlyExcluded || (rootExcludedAncestor !== undefined);

              return (
                <li key={dir.id}>
                  <div
                    ref={registerNodeRef(rootKey)}
                    tabIndex={-1}
                    className={`group relative flex min-h-8 cursor-pointer items-center justify-between rounded px-2 py-1 transition-colors ${
                      isRootSelected
                        ? 'bg-blue-500/15 ring-1 ring-blue-500/30 hover:bg-blue-500/20'
                        : 'hover:bg-gray-700/50 focus-within:bg-gray-700/50'
                    } ${dragOverPath === normalizePath(dir.path) ? 'ring-2 ring-blue-400 bg-blue-500/20' : ''}`}
                    onDragOver={(e) => handleDragOver(e, dir.path)}
                    onClick={(e) => handleFolderClick(dir.path, e)}
                    onContextMenu={(e) => handleContextMenu(e, dir.path)}
                    onDragLeave={handleDragLeave}
                    onDrop={(e) => handleDrop(e, dir.path, dir.id)}
                  >
                    {progressEntry && (
                      <div className="absolute inset-0 overflow-hidden rounded pointer-events-none">
                        {isScanning ? (
                          <div className="absolute inset-0 bg-blue-400/8 animate-pulse" />
                        ) : (
                          <div
                            className="absolute inset-y-0 left-0 bg-blue-400/12 transition-[width] duration-300 ease-out"
                            style={{ width: `${progressPercent}%` }}
                          />
                        )}
                      </div>
                    )}

                    <div className="relative z-10 flex items-center overflow-hidden flex-1 min-w-0">
                      {hasSubfolders ? (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleToggleNode(rootKey); }}
                          className="mr-1 text-gray-500 hover:text-gray-300 transition-colors flex-shrink-0"
                          aria-expanded={isRootExpanded && scanSubfolders}
                          title={isRootExpanded ? t('libraryFolders.hideSubfolders') : t('libraryFolders.showSubfolders')}
                          aria-label={isRootExpanded ? t('libraryFolders.hideSubfolders') : t('libraryFolders.showSubfolders')}
                        >
                          <ChevronDown
                            className={`w-3 h-3 transition-transform ${isRootExpanded ? 'rotate-0' : '-rotate-90'}`}
                          />
                        </button>
                      ) : (
                        <div className="w-3 mr-1 flex-shrink-0" /> // Spacer
                      )}
                      
                      <FolderOpen className={`w-3.5 h-3.5 mr-2 flex-shrink-0 ${isRootExcluded ? 'text-gray-500' : isRootSelected ? 'text-blue-300 light:text-gray-100' : 'text-gray-400'}`} />
                      <button
                        onClick={(e) => handleFolderClick(dir.path, e)}
                        className={`text-sm font-medium truncate text-left transition-colors flex-1 ${
                          isRootExcluded ? 'text-gray-400 light:text-gray-600' : isRootSelected ? 'text-blue-100 light:text-gray-100' : 'text-gray-300'
                        } ${isRootDirectlyExcluded ? 'line-through' : ''}`}
                        title={rootExcludedAncestor !== undefined
                          ? t('libraryFolders.excludedByFolder', { folder: getBasename(rootExcludedAncestor) || '/' })
                          : t('libraryFolders.selectPath', { path: dir.path })}
                      >
                        {dir.name}
                      </button>
                    </div>
                    <div className="relative z-10 flex items-center space-x-2 flex-shrink-0">
                      {progressEntry && (
                        <span
                          className="text-[10px] font-medium text-gray-300 tabular-nums"
                          title={isScanning ? t('libraryFolders.scanningFolder') : t('libraryFolders.loadProgress', { current: progressEntry.current, total: progressEntry.total })}
                        >
                          {phaseLabel && <span className="mr-1">{phaseLabel}</span>}
                          {isScanning ? (phaseLabel ? '' : t('libraryFolders.scanning')) : `${Math.round(progressPercent)}%`}
                        </span>
                      )}
                      <div className={`flex items-center space-x-2 transition-opacity ${
                        isRefreshing || progressEntry ? '' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                      }`}>
                        {isRootDirectlyExcluded && rootExcludedAncestor === undefined && onIncludeFolder && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); onIncludeFolder(dir.path); }}
                            disabled={isIndexing}
                            className="text-gray-400 hover:text-gray-100 disabled:opacity-50"
                            title={t('libraryFolders.includeFolder')}
                            aria-label={t('libraryFolders.includeFolder')}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                              e.stopPropagation();
                              onUpdateDirectory(dir.id);
                              // Also refresh subfolders
                              invalidateFolderTree(rootKey, `${dir.id}::`);
                              void loadSubfolders(rootKey, dir.path, dir);
                          }}
                          disabled={isIndexing || isRefreshing}
                          className={`transition-colors ${
                            isRefreshing
                              ? 'text-gray-200'
                              : isIndexing
                                ? 'text-gray-600 cursor-not-allowed'
                                : 'text-gray-400 hover:text-gray-50'
                          }`}
                          title={
                            isRefreshing
                              ? t('libraryFolders.refreshingFolder')
                              : isIndexing
                                ? t('libraryFolders.refreshBlockedIndexing')
                                : t('libraryFolders.refreshFolder')
                          }
                          aria-label={
                            isRefreshing
                              ? t('libraryFolders.refreshingFolder')
                              : isIndexing
                                ? t('libraryFolders.refreshBlockedIndexing')
                                : t('libraryFolders.refreshFolder')
                          }
                        >
                          <RotateCcw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); onRemoveDirectory(dir.id); }}
                          disabled={isIndexing || isRefreshing}
                          className={`transition-colors ${
                            isRefreshing || isIndexing
                              ? 'text-gray-600 cursor-not-allowed'
                              : 'text-gray-400 hover:text-red-500'
                          }`}
                          title={
                            isRefreshing
                              ? t('libraryFolders.removeBlockedRefreshing')
                              : isIndexing
                                ? t('libraryFolders.removeBlockedIndexing')
                                : t('libraryFolders.removeFolder')
                          }
                          aria-label={
                            isRefreshing || isIndexing
                              ? t('libraryFolders.removeBlocked')
                              : t('libraryFolders.removeFolder')
                          }
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {isRootExpanded && hasSubfolders && (
                    <div className="ml-4 mt-1 space-y-1 border-l border-gray-700 pl-2">
                      {scanSubfolders ? (
                        <>
                          <ul className="space-y-1">
                            {isRootLoading ? (
                              <li className="text-xs text-gray-500 italic py-1">{t('libraryFolders.loadingSubfolders')}</li>
                            ) : rootChildren.length > 0 ? (
                              renderSubfolderList(dir, rootKey)
                            ) : null}
                          </ul>
                        </>
                      ) : (
                        <div className="text-xs text-gray-500 italic py-1">
                          {t('libraryFolders.noSubfolders')}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Context Menu */}
      {contextMenu && (
        <div
          className="fixed bg-gray-800 border border-gray-600 rounded shadow-lg z-50 py-1 min-w-[180px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            className="w-full px-4 py-2 text-left text-sm text-gray-300 hover:bg-gray-700 flex items-center gap-2"
            onClick={() => {
              handleOpenInExplorer(contextMenu.path);
              setContextMenu(null);
            }}
          >
            <FolderOpen className="w-4 h-4" />
            {t('libraryFolders.openInExplorer')}
          </button>
          
          <button
            className="w-full px-4 py-2 text-left text-sm text-gray-300 hover:bg-gray-700 flex items-center gap-2"
            onClick={() => {
                // Find root directory for this path to trigger refresh
                const rootDir = directories.find(d => contextMenu.path.startsWith(d.path));
                if (rootDir) {
                    onUpdateDirectory(rootDir.id, contextMenu.path);
                } else {
                    // Fallback or specific logic if needed
                    console.warn("Could not find root directory for", contextMenu.path);
                }
                setContextMenu(null);
            }}
            disabled={isIndexing}
          >
            <RotateCcw className={`w-4 h-4 ${isIndexing ? 'text-gray-600' : ''}`} />
            {t('libraryFolders.refreshFolderMenu')}
          </button>

          <div className="h-px bg-gray-700 my-1" />

          {clipboard && clipboard.imageIds.length > 0 && (
            <button
              className="w-full px-4 py-2 text-left text-sm text-gray-300 hover:bg-gray-700 flex items-center gap-2"
              onClick={async () => {
                if (!canUseFileManagement) {
                  showProModal('file_management');
                  setContextMenu(null);
                  return;
                }
                const destPath = contextMenu.path;
                const destinationDirectory = createTransferDestination(directories, destPath);
                const imagesToTransfer = useImageStore.getState().images.filter(img => clipboard.imageIds.includes(img.id));
                if (imagesToTransfer.length > 0 && destinationDirectory) {
                  setIsTransferring(true);
                  try {
                    const result = await transferIndexedImages({
                      images: imagesToTransfer,
                      destinationDirectory,
                      mode: clipboard.mode,
                    });
                    if (result.success && clipboard.mode === 'move') {
                      useImageStore.getState().setClipboard(null);
                    }
                    if (result.success) {
                      onUpdateDirectory(destinationDirectory.id, destPath);
                    }
                  } catch (err) {
                    console.error('Paste failed:', err);
                  } finally {
                    setIsTransferring(false);
                  }
                }
                setContextMenu(null);
              }}
            >
              <Clipboard className="w-4 h-4 text-blue-400" />
              {t('libraryFolders.pasteImages', { count: clipboard.imageIds.length })}
            </button>
          )}

          <button
            className="w-full px-4 py-2 text-left text-sm text-gray-300 hover:bg-gray-700 flex items-center gap-2"
            onClick={() => {
              if (!canUseFileManagement) {
                showProModal('file_management');
                setContextMenu(null);
                return;
              }
              const targetPath = contextMenu.path;
              setContextMenu(null);
              setFolderPrompt({
                mode: 'new',
                targetPath,
                defaultValue: '',
                onConfirm: async (newName) => {
                  const isElectron = typeof window !== 'undefined' && (window as any).electronAPI;
                  if (isElectron && newName.trim()) {
                    const newPath = await joinElectronPath(t, targetPath, newName.trim());
                    if (!newPath) return;
                    const result = await (window as any).electronAPI.ensureDirectory(newPath);
                    if (!result?.success) {
                      useImageStore.getState().setError(result?.error || t('libraryFolders.createFailed'));
                      return;
                    }
                    const rootDir = findRootDirectoryForPath(directories, targetPath);
                    if (rootDir) {
                      const nodeKey = makeNodeKey(rootDir.id, getRelativePath(rootDir.path, targetPath));
                      setSubfolderCache(prev => {
                        const next = new Map(prev);
                        next.delete(nodeKey);
                        return next;
                      });
                      setExpandedNodes(prev => new Set(prev).add(nodeKey));
                      await loadSubfolders(nodeKey, targetPath, rootDir);
                      onUpdateDirectory(rootDir.id, targetPath);
                    }
                  }
                },
              });
            }}
          >
            <FolderPlus className="w-4 h-4 text-green-400" />
            {t('libraryFolders.newFolder')}
          </button>

          <button
            className="w-full px-4 py-2 text-left text-sm text-gray-300 hover:bg-gray-700 flex items-center gap-2"
            onClick={() => {
              if (!canUseFileManagement) {
                showProModal('file_management');
                setContextMenu(null);
                return;
              }
              const folderName = contextMenu.path.split(/[\\/]/).pop() ?? '';
              if (!folderName) { setContextMenu(null); return; }
              const targetPath = contextMenu.path;
              setContextMenu(null);
              setFolderPrompt({
                mode: 'rename',
                targetPath,
                defaultValue: folderName,
                onConfirm: async (newName) => {
                  if (newName.trim() && newName.trim() !== folderName) {
                    const isElectron = typeof window !== 'undefined' && (window as any).electronAPI;
                    if (isElectron) {
                      const parentPath = await getElectronDirname(t, targetPath);
                      if (!parentPath) return;
                      const newPath = await joinElectronPath(t, parentPath, newName.trim());
                      if (!newPath) return;
                      const result = await (window as any).electronAPI.renameFile(targetPath, newPath);
                      if (!result?.success) {
                        useImageStore.getState().setError(result?.error || t('libraryFolders.renameFailed'));
                        return;
                      }
                      const rootDir = findRootDirectoryForPath(directories, targetPath);
                      if (rootDir) {
                        const isRootRename = normalizePath(rootDir.path) === normalizePath(targetPath);
                        if (isRootRename) {
                          const affectedDirectories = useImageStore.getState().directories
                            .filter((directory) => {
                              const normalizedPath = normalizePath(directory.path);
                              const normalizedTarget = normalizePath(targetPath);
                              return normalizedPath === normalizedTarget || normalizedPath.startsWith(`${normalizedTarget}/`);
                            })
                            .map((directory) => {
                              const remappedPath = `${normalizePath(newPath)}${normalizePath(directory.path).slice(normalizePath(targetPath).length)}`;
                              return {
                                oldDirectoryId: directory.id,
                                newDirectoryId: remappedPath,
                                newPath: remappedPath,
                                autoWatch: directory.autoWatch,
                              };
                            });
                          const nextDirectories = renameIndexedRootInStore(targetPath, newPath, newName.trim());
                          await window.electronAPI?.updateAllowedPaths(nextDirectories.map((directory) => directory.path));
                          const watcherRebinds = affectedDirectories.filter((directory) => directory.autoWatch);
                          if (watcherRebinds.length > 0) {
                            await rebindRootWatchers(t, watcherRebinds);
                          }
                          onUpdateDirectory(newPath);
                          return;
                        }

                        const parentKey = makeNodeKey(rootDir.id, getRelativePath(rootDir.path, parentPath));
                        setSubfolderCache(prev => {
                          const next = new Map(prev);
                          next.delete(parentKey);
                          next.delete(makeNodeKey(rootDir.id, getRelativePath(rootDir.path, targetPath)));
                          return next;
                        });
                        setExpandedNodes(prev => new Set(prev).add(parentKey));
                        await loadSubfolders(parentKey, parentPath, rootDir);
                        onUpdateDirectory(rootDir.id);
                      }
                    }
                  }
                },
              });
            }}
          >
            <Edit2 className="w-4 h-4 text-yellow-400" />
            {t('libraryFolders.renameFolder')}
          </button>

          <div className="h-px bg-gray-700 my-1" />

          {contextExcludedAncestor !== undefined ? (
            findRootDirectoryForPath(directories, contextExcludedAncestor) && (
              <button
                className="w-full px-4 py-2 text-left text-sm text-gray-300 hover:bg-gray-700 flex items-center gap-2"
                onClick={() => {
                  setContextMenu(null);
                  revealFolder(contextExcludedAncestor);
                }}
              >
                <FolderOpen className="w-4 h-4" />
                {t('libraryFolders.goToFolder', { folder: getBasename(contextExcludedAncestor) || '/' })}
              </button>
            )
          ) : excludedFolders?.has(normalizePath(contextMenu.path)) ? (
            onIncludeFolder && (
              <button
                className="w-full px-4 py-2 text-left text-sm text-gray-300 hover:bg-gray-700 flex items-center gap-2"
                onClick={() => {
                  onIncludeFolder(normalizePath(contextMenu.path));
                  setContextMenu(null);
                }}
              >
                <Eye className="w-4 h-4" />
                {t('libraryFolders.includeFolderMenu')}
              </button>
            )
          ) : (
            onExcludeFolder && (
              <button
                className="w-full px-4 py-2 text-left text-sm text-gray-300 hover:bg-gray-700 flex items-center gap-2"
                onClick={() => {
                  // No confirmation dialog as requested
                  onExcludeFolder(normalizePath(contextMenu.path));
                  setContextMenu(null);
                }}
              >
                <EyeOff className="w-4 h-4" />
                {t('libraryFolders.excludeFolderMenu')}
              </button>
            )
          )}
        </div>
      )}

      {/* Custom folder prompt modal (replaces window.prompt which is unsupported in Electron) */}
      {folderPrompt && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setFolderPrompt(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="bg-gray-800 border border-gray-600 rounded-lg shadow-2xl p-5 w-80 flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-white">
              {folderPrompt.mode === 'new' ? t('libraryFolders.newFolder') : t('libraryFolders.renameFolder')}
            </h3>
            <input
              ref={folderPromptInputRef}
              type="text"
              value={folderPromptValue}
              onChange={(e) => setFolderPromptValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  folderPrompt.onConfirm(folderPromptValue);
                  setFolderPrompt(null);
                } else if (e.key === 'Escape') {
                  setFolderPrompt(null);
                }
              }}
              placeholder={folderPrompt.mode === 'new' ? t('libraryFolders.folderName') : t('libraryFolders.newName')}
              className="bg-gray-700 border border-gray-500 rounded px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
            />
            <div className="flex justify-end gap-2">
              <button
                className="px-3 py-1.5 text-sm text-gray-400 hover:text-white rounded hover:bg-gray-700 transition-colors"
                onClick={() => setFolderPrompt(null)}
              >
                {t('libraryFolders.cancel')}
              </button>
              <button
                className="px-3 py-1.5 text-sm bg-blue-600 hover:bg-blue-500 text-white hover:text-gray-950 rounded transition-colors"
                onClick={() => {
                  folderPrompt.onConfirm(folderPromptValue);
                  setFolderPrompt(null);
                }}
              >
                {folderPrompt.mode === 'new' ? t('libraryFolders.create') : t('libraryFolders.rename')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

