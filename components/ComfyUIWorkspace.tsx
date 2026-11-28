import { translatePresentationMessage } from '../i18n/presentationMessages';
import { useTranslation } from '../i18n/useTranslation';
import { createPortal } from 'react-dom';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  ExternalLink,
  Loader2,
  ListChecks,
  RefreshCw,
  PanelRight,
  Rocket,
  SlidersHorizontal,
} from 'lucide-react';
import { ComfyUIViewLoadFailure, ComfyUIViewState, Directory, IndexedImage } from '../types';
import { useSettingsStore } from '../store/useSettingsStore';

import { getOriginalComfyUIWorkflowJson } from '../services/comfyUIWorkflowHydration';
import { useImageStore } from '../store/useImageStore';
import WorkspaceLibrary from './comfyui/WorkspaceLibrary';
import WorkspaceContextPanel from './comfyui/WorkspaceContextPanel';

import { useFeatureAccess } from '../hooks/useFeatureAccess';

import { useSavedPromptStore } from '../store/useSavedPromptStore';

const EMPTY_IMAGES: IndexedImage[] = [];
const EMPTY_DIRECTORIES: Directory[] = [];

interface ComfyUIWorkspaceProps {
  toolbarHost?: HTMLDivElement | null;
  queueCount?: number;
  onOpenPromptLibrary?: () => void;
  onViewPromptSource?: (path: string) => void | Promise<void>;
  image: IndexedImage | null;
  directoryPath?: string;
  navigationImages?: IndexedImage[];
  filteredImages?: IndexedImage[];
  directoryPathByImageId?: Record<string, string>;

  isActive: boolean;
  suspendBrowser?: boolean;

  onOpenQueue: () => void;
  onOpenSettings: () => void;
  directories?: Directory[];
  selectedDirectoryId?: string;
  onSelectDirectory?: (directoryId: string | null) => void;
  applyLibraryFilters?: boolean;
  onApplyLibraryFiltersChange?: (applyFilters: boolean) => void;
  onInspectImage?: (image: IndexedImage) => void;
  onViewFullMetadata?: (image: IndexedImage, navigationImages: IndexedImage[]) => void;
  onOpenCompare?: (images: IndexedImage[]) => void;
  workflowLoadRequest?: {
    id: number;
    imageId: string;
    title: string;
    preferNewTab: boolean;
  } | null;
  onWorkflowLoadRequestHandled?: (requestId: number) => void;
}

const DEFAULT_VIEW_STATE: ComfyUIViewState = {
  url: '',
  title: '',
  isLoading: false,
  canGoBack: false,
  canGoForward: false,
  visible: false,
  lastLoadFailed: false,
};

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'image-metahub-comfyui-workspace-thumb-rail-collapsed';
const SIDEBAR_WIDTH_STORAGE_KEY = 'image-metahub-comfyui-workspace-sidebar-width';
const RIGHT_SIDEBAR_OPEN_KEY = 'image-metahub-comfyui-workspace-right-sidebar-open';
const RIGHT_SIDEBAR_WIDTH_KEY = 'image-metahub-comfyui-workspace-right-sidebar-width';
const MIN_SIDEBAR_WIDTH = 280;
const SIDEBAR_RAIL_WIDTH = 44;
const SIDEBAR_HANDLE_WIDTH = 4;
const MIN_CANVAS_WIDTH = 232;
type SidebarSide = 'left' | 'right';
const MAX_SIDEBAR_WIDTH = 560;
const clampSidebarWidth = (width: number) => Math.min(Math.max(Math.round(width) || 320, MIN_SIDEBAR_WIDTH), MAX_SIDEBAR_WIDTH);

const getBounds = (element: HTMLElement) => {
  const rect = element.getBoundingClientRect();
  return {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  };
};

const getSameOriginUrl = (candidateUrl: string, configuredUrl: string): string => {
  try {
    const candidate = new URL(candidateUrl);
    const configured = new URL(configuredUrl);

    return candidate.origin === configured.origin ? candidate.toString() : configured.toString();
  } catch {
    return configuredUrl;
  }
};

const ComfyUIWorkspace: React.FC<ComfyUIWorkspaceProps> = ({
  toolbarHost,
  queueCount = 0,
  image,
  directoryPath,
  navigationImages = EMPTY_IMAGES,
  filteredImages,
  directoryPathByImageId = {},

  isActive,
  suspendBrowser = false,

  onOpenQueue,
  onOpenSettings,
  directories = EMPTY_DIRECTORIES,
  selectedDirectoryId = '',
  onSelectDirectory,
  applyLibraryFilters = false,
  onApplyLibraryFiltersChange,
  onInspectImage,
  onViewFullMetadata,
  onOpenCompare,
  workflowLoadRequest,
  onWorkflowLoadRequestHandled,
  onOpenPromptLibrary = () => {},
  onViewPromptSource = () => {},
}) => {
  const { t: tr } = useTranslation();

  const [hasOverlay, setHasOverlay] = useState(false);
  const { canUseAdvancedPromptLibrary, showProModal } = useFeatureAccess();

  useEffect(() => {
    const check = () => setHasOverlay(Boolean(document.querySelector('[role="dialog"][aria-modal="true"]')));
    const observer = new MutationObserver(check); check();
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-modal'] });
    return () => observer.disconnect();
  }, []);
  const rightSidebarButtonRef = useRef<HTMLButtonElement>(null);
  const browserHostRef = useRef<HTMLDivElement>(null);
  const workspaceLayoutRef = useRef<HTMLDivElement>(null);
  const [layoutWidth, setLayoutWidth] = useState(Infinity);
  const [narrowSide, setNarrowSide] = useState<SidebarSide>('left');
  const [widthPriority, setWidthPriority] = useState<SidebarSide>('left');
  const updateLayoutWidth = useCallback(() => {
    const width = workspaceLayoutRef.current?.clientWidth;
    if (width) setLayoutWidth(width);
  }, []);

  useEffect(() => {
    const layout = workspaceLayoutRef.current;
    if (!layout) return;
    const observer = new ResizeObserver(updateLayoutWidth);
    observer.observe(layout);
    updateLayoutWidth();
    return () => observer.disconnect();
  }, [updateLayoutWidth]);

  const sidebarResizeStateRef = useRef<{ side: SidebarSide; startX: number; startWidth: number } | null>(null);
  const handledWorkflowLoadRequestIdRef = useRef<number | null>(null);
  const [viewState, setViewState] = useState<ComfyUIViewState>(DEFAULT_VIEW_STATE);
  const [loadFailure, setLoadFailure] = useState<ComfyUIViewLoadFailure | null>(null);
  const [connectionMessage, setConnectionMessage] = useState<string>('');
  const [saveSelectionStatus, setSaveSelectionStatus] = useState('');
  useEffect(() => window.electronAPI?.onComfyUISaveSelection?.(({ kind, text }) => {
    if (!['prompt', 'block'].includes(kind) || typeof text !== 'string' || !text.trim()) return;
    if (kind === 'block' && !canUseAdvancedPromptLibrary) { showProModal('prompt_library_advanced'); return; }
    void useSavedPromptStore.getState().mutate({ action: 'create', kind, item: kind === 'block' ? { text } : { positivePrompt: text } })
      .then(() => setSaveSelectionStatus(kind === 'block' ? tr('promptLibrary.blockSaved') : tr('integrations.inspector.promptSaved')))
      .catch(error => setSaveSelectionStatus(error instanceof Error ? error.message : tr('integrations.workspace.saveSelectionFailed')));
  }), [canUseAdvancedPromptLibrary, showProModal, tr]);
  useEffect(() => { if (saveSelectionStatus) { const timer = setTimeout(() => setSaveSelectionStatus(''), 4000); return () => clearTimeout(timer); } }, [saveSelectionStatus]);
  const [sidebarWidth, setSidebarWidthState] = useState(() => {
    if (typeof window === 'undefined') return 320;
    return clampSidebarWidth(Number(window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY)));
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    if (typeof window === 'undefined') {
      return false;
    }
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  });
  const [rightOpen, setRightOpenState] = useState(() => typeof window !== 'undefined' && window.localStorage.getItem(RIGHT_SIDEBAR_OPEN_KEY) === 'true');
  const [rightVisited, setRightVisited] = useState(rightOpen);
  const [rightSidebarWidth, setRightSidebarWidth] = useState(() => clampSidebarWidth(typeof window === 'undefined' ? 320 : Number(window.localStorage.getItem(RIGHT_SIDEBAR_WIDTH_KEY))));
  const availableWidth = layoutWidth - MIN_CANVAS_WIDTH;
  const narrow = rightOpen && availableWidth < 2 * (MIN_SIDEBAR_WIDTH + SIDEBAR_HANDLE_WIDTH);
  const leftCollapsed = isSidebarCollapsed || (narrow && narrowSide === 'right');
  const rightCollapsed = narrow && narrowSide === 'left' && !leftCollapsed;
  const expandedCount = Number(!leftCollapsed) + Number(rightOpen && !rightCollapsed);
  const widthBudget = availableWidth - expandedCount * SIDEBAR_HANDLE_WIDTH
    - (Number(leftCollapsed) + Number(rightOpen && rightCollapsed)) * SIDEBAR_RAIL_WIDTH;
  const leftWidth = Math.max(MIN_SIDEBAR_WIDTH, Math.min(sidebarWidth, widthBudget - (expandedCount === 2
    ? widthPriority === 'left' ? MIN_SIDEBAR_WIDTH : Math.min(rightSidebarWidth, widthBudget - MIN_SIDEBAR_WIDTH)
    : 0)));
  const rightWidth = Math.max(MIN_SIDEBAR_WIDTH, Math.min(rightSidebarWidth, widthBudget - (expandedCount === 2 ? leftWidth : 0)));

  const comfyUIServerUrl = useSettingsStore((state) => state.comfyUIServerUrl);
  const comfyUILastConnectionStatus = useSettingsStore((state) => state.comfyUILastConnectionStatus);
  const setComfyUIConnectionStatus = useSettingsStore((state) => state.setComfyUIConnectionStatus);
  const comfyUIWorkspaceLastUrl = useSettingsStore((state) => state.comfyUIWorkspaceLastUrl);
  const setComfyUIWorkspaceLastUrl = useSettingsStore((state) => state.setComfyUIWorkspaceLastUrl);
  const normalizedNavigationImages = useMemo(
    () => navigationImages.length ? navigationImages : image ? [image] : EMPTY_IMAGES,
    [image, navigationImages],
  );
  const isElectron = typeof window !== 'undefined' && Boolean(window.electronAPI?.comfyUIViewOpen);
  const targetUrl = comfyUIWorkspaceLastUrl
    ? getSameOriginUrl(comfyUIWorkspaceLastUrl, comfyUIServerUrl)
    : comfyUIServerUrl;
  const hasBrowserLoadFailure = Boolean(loadFailure || viewState.lastLoadFailed);
  const shouldShowBrowser = isActive && !suspendBrowser && !hasBrowserLoadFailure && !hasOverlay;
  const shouldShowBrowserFallback = suspendBrowser || hasBrowserLoadFailure || !viewState.visible;

  const connectionClasses = useMemo(() => {
    if (comfyUILastConnectionStatus === 'connected') {
      return 'border-green-500/30 bg-green-500/10 text-green-200 light:text-green-800';
    }
    if (comfyUILastConnectionStatus === 'error' || loadFailure) {
      return 'border-red-500/30 bg-red-500/10 text-red-200 light:text-red-800';
    }
    return 'border-gray-700 bg-gray-900 text-gray-300';
  }, [comfyUILastConnectionStatus, loadFailure]);

  const syncBounds = useCallback(async () => {
    if (!shouldShowBrowser || !isElectron || !browserHostRef.current) {
      return;
    }

    const bounds = getBounds(browserHostRef.current);
    if (bounds.width <= 0 || bounds.height <= 0) {
      return;
    }

    await window.electronAPI?.comfyUIViewSetBounds({ bounds });
  }, [isElectron, shouldShowBrowser]);

  useLayoutEffect(() => {
    // The canvas can move horizontally without changing size when the sidebars swap.
    void syncBounds();
  }, [syncBounds, leftCollapsed, leftWidth, rightOpen, rightCollapsed, rightWidth]);

  const openEmbeddedView = useCallback(async () => {
    if (!shouldShowBrowser || !isElectron || !browserHostRef.current) {
      return;
    }

    const bounds = getBounds(browserHostRef.current);
    const result = await window.electronAPI?.comfyUIViewOpen({ url: targetUrl, bounds });
    if (result?.success && result.state) {
      setViewState(result.state);
      setLoadFailure(null);
      setConnectionMessage('');
    } else if (result?.error) {
      if (!result.error.includes('ERR_ABORTED')) {
        setConnectionMessage(result.error);
      }
    }
  }, [isElectron, shouldShowBrowser, targetUrl]);

  useEffect(() => {
    if (!shouldShowBrowser || !isElectron) {
      if (suspendBrowser) {
        window.electronAPI?.comfyUIViewSuspend?.();
      } else {
        window.electronAPI?.comfyUIViewHide?.();
      }
      return;
    }

    void openEmbeddedView();

    const host = browserHostRef.current;
    if (!host) {
      return;
    }

    const observer = new ResizeObserver(() => {
      void syncBounds();
    });
    observer.observe(host);

    const handleResize = () => {
      updateLayoutWidth();
      void syncBounds();
    };
    window.addEventListener('resize', handleResize);
    const unsubscribeZoom = window.electronAPI?.onZoomFactorChanged?.(() => {
      handleResize();
    });

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', handleResize);
      unsubscribeZoom?.();
      window.electronAPI?.comfyUIViewHide?.();
    };
  }, [isElectron, openEmbeddedView, shouldShowBrowser, suspendBrowser, syncBounds, updateLayoutWidth]);

  useEffect(() => {
    const unsubscribeState = window.electronAPI?.onComfyUIViewStateChanged?.((state) => {
      setViewState(state);
      if (state.url) {
        setComfyUIWorkspaceLastUrl(state.url);
      }
    });
    const unsubscribeFailure = window.electronAPI?.onComfyUIViewLoadFailed?.((failure) => {
      if (failure.errorCode === -3) {
        return;
      }
      setLoadFailure(failure);
      setComfyUIConnectionStatus('error');
      window.electronAPI?.comfyUIViewHide?.();
    });

    window.electronAPI?.comfyUIViewGetState?.().then((result) => {
      if (result?.state) {
        setViewState(result.state);
      }
    });

    return () => {
      unsubscribeState?.();
      unsubscribeFailure?.();
    };
  }, [setComfyUIConnectionStatus, setComfyUIWorkspaceLastUrl]);

  useEffect(() => {
    if (!shouldShowBrowser || !isElectron || viewState.visible || loadFailure) {
      return;
    }

    void openEmbeddedView();
  }, [isElectron, loadFailure, openEmbeddedView, shouldShowBrowser, viewState]);

  const openExternally = async () => {
    const result = await window.electronAPI?.openExternalUrl?.(targetUrl);
    if (!result?.success) {
      setConnectionMessage(result?.error || tr('integrations.workspace.openExternalFailed'));
    }
  };

  const reloadEmbeddedView = async () => {
    setConnectionMessage('');
    setLoadFailure(null);
    setViewState((current) => ({ ...current, lastLoadFailed: false, visible: false }));
    const bounds = browserHostRef.current ? getBounds(browserHostRef.current) : undefined;
    const result = await window.electronAPI?.comfyUIViewReload?.({ url: targetUrl, bounds });
    if (result?.state) {
      setViewState(result.state);
    }
    if (!result?.success) {
      setConnectionMessage(result?.error || tr('integrations.workspace.reloadFailed'));
    }
  };

  useEffect(() => {
    if (!workflowLoadRequest || handledWorkflowLoadRequestIdRef.current === workflowLoadRequest.id) {
      return;
    }

    const workflowImage =
      image?.id === workflowLoadRequest.imageId
        ? image
        : normalizedNavigationImages.find((candidate) => candidate.id === workflowLoadRequest.imageId) ?? null;

    if (!workflowImage) {
      return;
    }

    handledWorkflowLoadRequestIdRef.current = workflowLoadRequest.id;
    onWorkflowLoadRequestHandled?.(workflowLoadRequest.id);
    setConnectionMessage(tr('integrations.workspace.loadingWorkflow'));
    setLoadFailure(null);

    const loadWorkflow = async () => {
      if (!isElectron || !window.electronAPI?.comfyUIViewLoadWorkflow) {
        setConnectionMessage(tr('integrations.workspace.loadWorkflowDesktopOnly'));
        return;
      }

      try {
        const bounds = browserHostRef.current ? getBounds(browserHostRef.current) : undefined;
        const workflowJson = await getOriginalComfyUIWorkflowJson(
          workflowImage,
          directoryPathByImageId[workflowImage.id] ?? (workflowImage.id === image?.id ? directoryPath : undefined),
        );
        const result = await window.electronAPI.comfyUIViewLoadWorkflow({
          url: targetUrl,
          bounds,
          workflow: workflowJson,
          title: workflowLoadRequest.title || workflowImage.name,
          preferNewTab: workflowLoadRequest.preferNewTab,
        });

        if (result?.state) {
          setViewState(result.state);
        }

        if (result?.success) {
          setComfyUIConnectionStatus('connected');
          setConnectionMessage(
            result.message ||
            (result.loadedInNewTab
              ? tr('integrations.workspace.workflowOpenedNewTab')
              : tr('integrations.workspace.workflowLoadedCanvas'))
          );
          return;
        }

        setConnectionMessage(result?.error || tr('integrations.workspace.loadWorkflowFailed'));
      } catch (error) {
        const message = error instanceof Error ? error.message : tr('integrations.workspace.loadWorkflowFailed');
        setConnectionMessage(message);
        useImageStore.getState().setError(message);
      }
    };

    void loadWorkflow();
  }, [
    directoryPath,
    directoryPathByImageId,
    image,
    isElectron,
    normalizedNavigationImages,
    setComfyUIConnectionStatus,
    onWorkflowLoadRequestHandled,
    targetUrl,
    workflowLoadRequest,
    tr,
  ]);

  const setRightOpen = (open: boolean) => {
    if (open) setRightVisited(true);
    setRightOpenState(open);
    window.localStorage.setItem(RIGHT_SIDEBAR_OPEN_KEY, String(open));
  };

  const toggleSidebar = (side: SidebarSide) => {
    if (side === 'right') {
      if (rightCollapsed) setNarrowSide('right');
      else {
        setRightOpen(false);
        rightSidebarButtonRef.current?.focus();
      }
      return;
    }
    if (narrow && narrowSide === 'right' && !isSidebarCollapsed) {
      setNarrowSide('left');
      return;
    }
    const collapsed = !isSidebarCollapsed;
    setIsSidebarCollapsed(collapsed);
    if (!collapsed) setNarrowSide('left');
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(collapsed));
  };

  const resizeSidebar = (side: SidebarSide, width: number) => {
    const nextWidth = clampSidebarWidth(width);
    setWidthPriority(side);
    if (side === 'left') setSidebarWidthState(nextWidth);
    else setRightSidebarWidth(nextWidth);
    window.localStorage.setItem(side === 'left' ? SIDEBAR_WIDTH_STORAGE_KEY : RIGHT_SIDEBAR_WIDTH_KEY, String(nextWidth));
  };

  const inspectWorkspaceImage = useCallback((nextImage: IndexedImage) => {
    onInspectImage?.(nextImage);
  }, [onInspectImage]);

  const openWorkflowInComfyUI = useCallback(async (contextImage: IndexedImage) => {
    inspectWorkspaceImage(contextImage);
    setConnectionMessage(tr('integrations.workspace.loadingWorkflow'));
    setLoadFailure(null);

    if (!isElectron || !window.electronAPI?.comfyUIViewLoadWorkflow) {
      setConnectionMessage(tr('integrations.workspace.loadWorkflowDesktopOnly'));
      return;
    }

    try {
      const bounds = browserHostRef.current ? getBounds(browserHostRef.current) : undefined;
      const workflowJson = await getOriginalComfyUIWorkflowJson(
        contextImage,
        directoryPathByImageId[contextImage.id] ?? (contextImage.id === image?.id ? directoryPath : undefined),
      );
      const result = await window.electronAPI.comfyUIViewLoadWorkflow({
        url: targetUrl,
        bounds,
        workflow: workflowJson,
        title: contextImage.name,
        preferNewTab: true,
      });

      if (result?.state) {
        setViewState(result.state);
      }

      if (result?.success) {
        setComfyUIConnectionStatus('connected');
        setConnectionMessage(
          result.message ||
          (result.loadedInNewTab
            ? tr('integrations.workspace.workflowOpenedNewTab')
            : tr('integrations.workspace.workflowLoadedCanvas'))
        );
        return;
      }

      setConnectionMessage(result?.error || tr('integrations.workspace.loadWorkflowFailed'));
    } catch (error) {
      const message = error instanceof Error ? error.message : tr('integrations.workspace.loadWorkflowFailed');
      setConnectionMessage(message);
      useImageStore.getState().setError(message);
    }
  }, [directoryPath, directoryPathByImageId, image?.id, inspectWorkspaceImage, isElectron, setComfyUIConnectionStatus, targetUrl, tr]);

  const rightSidebarButton = (
    <button
      type="button"
      ref={rightSidebarButtonRef}
      className={'rounded p-2 hover:bg-gray-800 hover:text-gray-100 ' + (rightOpen ? 'text-accent' : 'text-gray-400')}
      onClick={() => setRightOpen(!rightOpen)}
      aria-pressed={rightOpen}
      title={tr('integrations.workspace.rightSidebar')}
      aria-label={tr('integrations.workspace.rightSidebar')}
    >
      <PanelRight className="h-4 w-4" />
    </button>
  );

  const renderSidebar = (side: SidebarSide) => {
    const left = side === 'left';
    const collapsed = left ? leftCollapsed : rightCollapsed;
    const width = left ? leftWidth : rightWidth;
    const direction = left ? 1 : -1;
    const maxWidth = Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH,
      widthBudget - (expandedCount === 2 ? MIN_SIDEBAR_WIDTH : 0)));
    const resizeLabel = tr(left ? 'integrations.workspace.resizeLeftSidebar' : 'integrations.workspace.resizeRightSidebar');
    const handle = !collapsed && (
      <div
        className="w-1 shrink-0 touch-none cursor-ew-resize bg-gray-800 hover:bg-accent/50 focus-visible:bg-accent focus-visible:outline-none"
        onPointerDown={event => {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          sidebarResizeStateRef.current = { side, startX: event.clientX, startWidth: width };
        }}
        onPointerMove={event => {
          const resize = sidebarResizeStateRef.current;
          if (resize?.side === side) {
            resizeSidebar(side, Math.min(maxWidth, resize.startWidth + direction * (event.clientX - resize.startX)));
          }
        }}
        onLostPointerCapture={() => { sidebarResizeStateRef.current = null; }}
        role="separator"
        aria-label={resizeLabel}
        aria-orientation="vertical"
        aria-valuemin={MIN_SIDEBAR_WIDTH}
        aria-valuemax={maxWidth}
        aria-valuenow={Math.round(width)}
        tabIndex={0}
        onKeyDown={event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          resizeSidebar(side, Math.min(maxWidth, width + direction * (event.key === 'ArrowRight' ? 16 : -16)));
        }}
      />
    );

    return <>
      {!left && rightOpen && handle}
      <aside
        hidden={!left && !rightOpen}
        aria-label={tr(left ? 'integrations.workspace.leftSidebar' : 'integrations.workspace.rightSidebar')}
        className={(!left && !rightOpen ? 'hidden' : 'flex') + ' min-h-0 shrink-0 flex-col bg-gray-900/95'}
        style={{ width: collapsed ? SIDEBAR_RAIL_WIDTH : width }}
      >
        <WorkspaceContextPanel
          side={side}
          available={left || rightOpen}
          collapsed={collapsed}
          onToggle={() => toggleSidebar(side)}
          active={shouldShowBrowser && viewState.visible && (left || rightOpen)}
          onOpenLibrary={onOpenPromptLibrary}
          onViewSource={onViewPromptSource}
          libraryPanel={visible => (
            <WorkspaceLibrary
              side={side}
              visible={visible && (left || rightOpen)}
              image={image}
              directoryPath={directoryPath}
              directoryPathByImageId={directoryPathByImageId}
              navigationImages={navigationImages}
              filteredImages={filteredImages}
              directories={directories}
              initialDirectoryId={left ? selectedDirectoryId : undefined}
              initialApplyLibraryFilters={left && applyLibraryFilters}
              onSelectDirectory={left ? onSelectDirectory : undefined}
              onApplyLibraryFiltersChange={left ? onApplyLibraryFiltersChange : undefined}
              onInspectImage={onInspectImage}
              onViewFullMetadata={onViewFullMetadata}
              onOpenCompare={onOpenCompare}
              onOpenWorkflow={openWorkflowInComfyUI}
            />
          )}
        />
      </aside>
      {left && handle}
    </>;
  };

  if (!isElectron) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center rounded-lg border border-gray-800 bg-gray-950 p-8 text-center">
        <div className="max-w-md">
          <Rocket className="mx-auto h-10 w-10 text-purple-300 light:text-purple-800" />
          <h2 className="mt-4 text-lg font-semibold text-gray-100">{tr('integrations.workspace.desktopOnlyTitle')}</h2>
          <p className="mt-2 text-sm text-gray-400">
            {tr('integrations.workspace.desktopOnlyDescription')}</p>
          <button
            onClick={() => window.open(targetUrl, '_blank', 'noopener,noreferrer')}
            className="mt-5 rounded-md border border-purple-500/40 bg-purple-500/15 px-4 py-2 text-sm font-semibold text-purple-100 light:text-purple-900 hover:bg-purple-500/25"
          >
            {tr('integrations.workspace.openComfyExternally')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-gray-950">
      {saveSelectionStatus && <p role="status" className="shrink-0 border-b border-gray-800 px-3 py-2 text-xs text-accent">{saveSelectionStatus}</p>}
      {toolbarHost && createPortal(
        <div className="flex items-center gap-1" role="toolbar" aria-label={tr('integrations.workspace.navigationLabel')}>
          <span className={`inline-flex h-5 w-5 items-center justify-center rounded border ${connectionClasses}`} title={connectionMessage ? translatePresentationMessage(connectionMessage, tr) : tr('shell.connection', { status: tr(comfyUILastConnectionStatus === 'connected' ? 'settings.integrations.connected' : comfyUILastConnectionStatus === 'error' ? 'shell.errorStatus' : 'libraryGallery.unknown') })}>
            {viewState.isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : loadFailure || comfyUILastConnectionStatus === 'error' ? <AlertTriangle className="h-3 w-3" /> : <CheckCircle className="h-3 w-3" />}
          </span>
          <button onClick={() => window.electronAPI?.comfyUIViewGoBack?.()} disabled={!viewState.canGoBack} className="rounded p-2 text-gray-400 hover:bg-gray-800 hover:text-gray-100 disabled:opacity-40" title={tr('libraryGallery.back')} aria-label={tr('libraryGallery.back')}>
            <ArrowLeft className="h-4 w-4" />
          </button>
          <button onClick={() => window.electronAPI?.comfyUIViewGoForward?.()} disabled={!viewState.canGoForward} className="rounded p-2 text-gray-400 hover:bg-gray-800 hover:text-gray-100 disabled:opacity-40" title={tr('integrations.workspace.forward')} aria-label={tr('integrations.workspace.forward')}>
            <ArrowRight className="h-4 w-4" />
          </button>
          <button onClick={openExternally} className="rounded p-2 text-gray-400 hover:bg-gray-800 hover:text-gray-100" title={tr('integrations.workspace.openExternally')} aria-label={tr('integrations.workspace.openExternally')}>
            <ExternalLink className="h-4 w-4" />
          </button>
          <button onClick={reloadEmbeddedView} className="rounded p-2 text-gray-400 hover:bg-gray-800 hover:text-gray-100" title={tr('integrations.workspace.refreshComfy')} aria-label={tr('integrations.workspace.refreshComfy')}>
            <RefreshCw className="h-4 w-4" />
          </button>
          <button onClick={onOpenSettings} className="rounded p-2 text-gray-400 hover:bg-gray-800 hover:text-gray-100" title={tr('integrations.workspace.openIntegrationSettings')} aria-label={tr('integrations.workspace.openIntegrationSettings')}>
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          {rightSidebarButton}
          <button onClick={onOpenQueue} className="relative rounded p-2 text-gray-400 hover:bg-gray-800 hover:text-gray-100" title={tr('integrations.inspector.openGenerationQueue')} aria-label={tr('integrations.inspector.openGenerationQueue')}>
            <ListChecks className="h-4 w-4" />
            {queueCount > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-blue-500 px-1 text-[10px] font-bold text-gray-950">{queueCount}</span>}
          </button>
        </div>, toolbarHost
      )}
      {!toolbarHost && <div className="flex shrink-0 justify-end">{rightSidebarButton}</div>}
      <div ref={workspaceLayoutRef} className="flex min-h-0 flex-1">
        {renderSidebar('left')}
        <div className="relative min-w-0 flex-1 bg-black">
          <div ref={browserHostRef} className="absolute inset-0" />
          {shouldShowBrowserFallback && (
            <div className="absolute inset-0 flex items-center justify-center bg-gray-950 text-center">
              <div className="max-w-sm px-6">
                {suspendBrowser ? (
                  <Loader2 className="mx-auto h-9 w-9 animate-spin text-purple-300 light:text-purple-800" />
                ) : (
                  <AlertTriangle className="mx-auto h-9 w-9 text-amber-300 light:text-amber-800" />
                )}
                <h3 className="mt-3 text-base font-semibold text-gray-100">
                  {suspendBrowser ? tr('integrations.workspace.pausedDuringGeneration') : tr('integrations.workspace.notVisibleYet')}
                </h3>
                <p className="mt-2 text-sm text-gray-400">
                  {suspendBrowser
                    ? tr('integrations.workspace.pausedDuringGenerationHelp')
                    : targetUrl ? tr('integrations.workspace.startComfyAtUrl', { url: targetUrl }) : tr('integrations.workspace.startComfyConfiguredUrl')}
                </p>
                {!suspendBrowser && (
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <button
                      onClick={reloadEmbeddedView}
                      className="inline-flex items-center gap-2 rounded-md border border-purple-500/40 bg-purple-500/15 px-3 py-2 text-sm font-semibold text-purple-100 light:text-purple-900 hover:bg-purple-500/25"
                    >
                      <RefreshCw className="h-4 w-4" />
                      {tr('integrations.workspace.refresh')}</button>
                    <button
                      onClick={onOpenSettings}
                      className="inline-flex items-center gap-2 rounded-md border border-gray-700 px-3 py-2 text-sm font-semibold text-gray-200 hover:bg-gray-800"
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                      {tr('settings.navigation.settings')}</button>
                    <button
                      onClick={openExternally}
                      className="inline-flex items-center gap-2 rounded-md border border-gray-700 px-3 py-2 text-sm font-semibold text-gray-200 hover:bg-gray-800"
                    >
                      <ExternalLink className="h-4 w-4" />
                      {tr('integrations.workspace.openExternally')}</button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        {rightVisited && renderSidebar('right')}
      </div>
    </div>
  );
};

export default ComfyUIWorkspace;
