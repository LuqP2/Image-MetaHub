import { useTranslation } from '../i18n/useTranslation';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import ImageSizeSlider from './ImageSizeSlider';
import Tooltip from './Tooltip';
import { Columns3, Grid3X3, List, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ListChecks, X, RefreshCw } from 'lucide-react';
import { A1111ProgressState } from '../hooks/useA1111Progress';
import { useFeatureAccess } from '../hooks/useFeatureAccess';
import { useSemanticStore } from '../store/useSemanticStore';
import { IndexedImage, IndexedImageTransferProgress } from '../types';
import type { ImageGroupByMode, ImageGroupingSortOrder } from '../utils/imageGrouping';
import { useResolvedThumbnail } from '../hooks/useResolvedThumbnail';
import { useThumbnail } from '../hooks/useThumbnail';

interface FooterProps {
  windowsOnly?: boolean;
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  itemsPerPage: number;
  onItemsPerPageChange: (items: number) => void;
  viewMode: 'grid' | 'list';
  libraryGridLayout?: 'uniform' | 'masonry';
  onLibraryGridLayoutChange?: (layout: 'uniform' | 'masonry') => void;
  onViewModeChange: (mode: 'grid' | 'list') => void;
  customText?: string;
  filteredCount?: number;
  totalCount?: number;
  directoryCount?: number;
  enrichmentProgress?: { processed: number; total: number } | null;
  metadataMigrations?: {
    progress: { processed: number; total: number; failed: number; cancelled: boolean } | null;
    cancel: () => void;
    resume: () => void;
  };
  a1111Progress?: A1111ProgressState | null;
  transferProgress?: IndexedImageTransferProgress | null;
  queueCount?: number;
  isQueueOpen?: boolean;
  onToggleQueue?: () => void;
  windowItems?: Array<{
    id: string;
    title: string;
    image: IndexedImage;
    isActive: boolean;
    isMinimized: boolean;
  }>;
  onWindowSelect?: (id: string) => void;
  onWindowClose?: (id: string) => void;
  sticky?: boolean;
  // Sort/Group controls (shown in groupable views; moved here from the Sidebar).
  showSortControls?: boolean;
  sortOrder?: ImageGroupingSortOrder;
  onSortOrderChange?: (order: ImageGroupingSortOrder) => void;
  onReshuffle?: () => void;
  groupBy?: ImageGroupByMode;
  onGroupByChange?: (mode: ImageGroupByMode) => void;
  /** When grouping by model/cluster, pagination is suspended and the page-size control hidden. */
  hidePageSize?: boolean;
}

const Token: React.FC<{ children: React.ReactNode; title?: string }> = ({ children, title }) => (
  <span
    title={title}
    className="inline-flex shrink-0 items-center whitespace-nowrap px-2 py-0.5 rounded text-xs font-medium bg-gray-800/60 text-gray-300 border border-gray-700/50"
  >
    {children}
  </span>
);

const Footer: React.FC<FooterProps> = ({
  windowsOnly = false,
  currentPage,
  totalPages,
  onPageChange,
  itemsPerPage,
  onItemsPerPageChange,
  viewMode,
  onViewModeChange,
  libraryGridLayout = 'uniform',
  onLibraryGridLayoutChange,
  customText,
  filteredCount,
  totalCount,
  directoryCount,
  enrichmentProgress,
  metadataMigrations,
  a1111Progress,
  transferProgress,
  queueCount = 0,
  isQueueOpen = false,
  onToggleQueue,
  windowItems = [],
  onWindowSelect,
  onWindowClose,
  sticky = true,
  showSortControls = false,
  sortOrder,
  onSortOrderChange,
  onReshuffle,
  groupBy,
  onGroupByChange,
  hidePageSize = false,
}) => {
  const { t } = useTranslation();
  const switchViewLabel = t(viewMode === 'grid' ? 'libraryGallery.switchToListView' : 'libraryGallery.switchToGridView');
  const { canUseA1111 } = useFeatureAccess();
  const semanticModelDownloading = useSemanticStore((s) => s.modelDownloading);
  const semanticModelProgress = useSemanticStore((s) => s.modelProgress);
  const semanticBackfilling = useSemanticStore((s) => s.isBackfilling);
  const semanticPaused = useSemanticStore((s) => s.isPaused);
  const semanticIndexProgress = useSemanticStore((s) => s.indexProgress);
  const [isEditingPage, setIsEditingPage] = useState(false);
  const [pageInput, setPageInput] = useState(currentPage.toString());
  const windowStripRef = useRef<HTMLDivElement | null>(null);
  const [hoveredWindowPreview, setHoveredWindowPreview] = useState<{
    id: string;
    anchorLeft: number;
  } | null>(null);

  useEffect(() => {
    setPageInput(currentPage.toString());
  }, [currentPage]);

  const hoveredWindowItem = useMemo(() => {
    if (!hoveredWindowPreview) {
      return null;
    }

    return windowItems.find((item) => item.id === hoveredWindowPreview.id) ?? null;
  }, [hoveredWindowPreview, windowItems]);

  useThumbnail(hoveredWindowItem?.image ?? null);
  const hoveredThumbnail = useResolvedThumbnail(hoveredWindowItem?.image ?? null);

  const handleWindowHover = useCallback((event: React.MouseEvent<HTMLDivElement>, id: string) => {
    const stripRect = windowStripRef.current?.getBoundingClientRect();
    const targetRect = event.currentTarget.getBoundingClientRect();

    if (!stripRect) {
      return;
    }

    setHoveredWindowPreview({
      id,
      anchorLeft: targetRect.left - stripRect.left + (targetRect.width / 2),
    });
  }, []);

  const previewWidth = 176;
  const previewLeft = useMemo(() => {
    if (!hoveredWindowPreview || !windowStripRef.current) {
      return null;
    }

    const stripWidth = windowStripRef.current.clientWidth;
    const minLeft = (previewWidth / 2) + 8;
    const maxLeft = stripWidth - (previewWidth / 2) - 8;

    if (maxLeft <= minLeft) {
      return stripWidth / 2;
    }

    return Math.min(Math.max(hoveredWindowPreview.anchorLeft, minLeft), maxLeft);
  }, [hoveredWindowPreview]);

  const handleItemsPerPageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    onItemsPerPageChange(parseInt(value, 10));
  };

  const folderText = t('libraryGallery.folderCount', { count: directoryCount ?? 0 });
  const showPageControls = totalPages > 1;
  const hasEnrichmentJob = enrichmentProgress && enrichmentProgress.total > 0;
  const hasA1111Job = canUseA1111 && a1111Progress && a1111Progress.isGenerating; // Only show if feature is available
  const hasTransferJob = transferProgress && transferProgress.total > 0 && transferProgress.stage !== 'done';

  const semanticDownloadPercent = semanticModelProgress?.totalBytes
    ? Math.min(100, Math.round(((semanticModelProgress.receivedBytes ?? 0) / semanticModelProgress.totalBytes) * 100))
    : 0;
  const semanticIndexPercent = semanticIndexProgress?.total
    ? Math.min(100, Math.round((semanticIndexProgress.current / semanticIndexProgress.total) * 100))
    : 0;
  const hasSemanticJob = semanticModelDownloading || semanticBackfilling;
  const semanticJobLabel = semanticModelDownloading
    ? t('libraryGallery.visualSearchModelProgress', { percent: semanticDownloadPercent })
    : semanticPaused
      ? t('libraryGallery.visualSearchIndexPaused')
      : t('libraryGallery.visualSearchIndexProgress', { percent: semanticIndexPercent });
  const semanticJobPercent = semanticModelDownloading ? semanticDownloadPercent : semanticIndexPercent;

  const hasAnyJob = hasEnrichmentJob || hasA1111Job || hasTransferJob || hasSemanticJob;

  if (windowsOnly && windowItems.length === 0) return null;

  return (
    <footer className={`${sticky ? 'sticky bottom-0' : 'relative'} z-[55] shrink-0 bg-gray-900/90 backdrop-blur-md border-t border-gray-800/60 transition-all duration-300 shadow-footer-up`}>
      {windowItems.length > 0 && (
        <div className="relative border-b border-gray-800/60 px-4 py-2">
          {hoveredWindowItem?.isMinimized && previewLeft !== null && (
            <div
              className="pointer-events-none absolute bottom-full z-20 mb-2 -translate-x-1/2 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 duration-150"
              style={{ left: `${previewLeft}px`, width: `${previewWidth}px` }}
            >
              <div className="overflow-hidden rounded-xl border border-gray-700/80 bg-gray-950/95 shadow-2xl shadow-black/50 backdrop-blur-sm">
                <div className="aspect-square bg-gradient-to-br from-gray-900 via-gray-800 to-gray-950">
                  {hoveredThumbnail?.thumbnailUrl ? (
                    <img
                      src={hoveredThumbnail.thumbnailUrl}
                      alt={hoveredWindowItem.title}
                      className="h-full w-full object-cover image-alpha-grid"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center px-4 text-center text-xs text-gray-500">
                      {hoveredWindowItem.title}
                    </div>
                  )}
                </div>
                <div className="border-t border-gray-800 px-3 py-2">
                  <div className="truncate text-xs font-medium text-gray-200">
                    {hoveredWindowItem.title}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div
            ref={windowStripRef}
            className="flex items-center gap-2 overflow-x-auto"
            onMouseLeave={() => setHoveredWindowPreview(null)}
          >
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-gray-500">
              {t('libraryGallery.openWindowsLabel')}</span>
            {windowItems.map((windowItem) => (
              <div
                key={windowItem.id}
                data-image-modal-window-id={windowItem.id}
                onMouseEnter={(event) => handleWindowHover(event, windowItem.id)}
                onAuxClick={(event) => {
                  if (event.button !== 1) {
                    return;
                  }

                  event.preventDefault();
                  event.stopPropagation();
                  onWindowClose?.(windowItem.id);
                }}
                className={`flex max-w-[260px] shrink-0 items-stretch overflow-hidden rounded-lg border transition-colors ${
                  windowItem.isActive
                    ? 'border-blue-500/50 bg-blue-500/15 text-blue-100'
                    : windowItem.isMinimized
                      ? 'border-gray-700 bg-gray-800/70 text-gray-400 hover:border-gray-600 hover:text-gray-200'
                      : 'border-gray-700 bg-gray-800/90 text-gray-300 hover:border-gray-600 hover:text-white'
                }`}
              >
                <button
                  onClick={() => onWindowSelect?.(windowItem.id)}
                  className="min-w-0 flex-1 truncate px-3 py-1.5 text-left text-xs font-medium"
                  title={windowItem.title}
                >
                  {windowItem.isMinimized ? `[_] ${windowItem.title}` : windowItem.title}
                </button>
                <button
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onWindowClose?.(windowItem.id);
                  }}
                  className={`border-l px-2 text-gray-400 transition-colors hover:text-white ${
                    windowItem.isActive ? 'border-blue-500/30 hover:bg-blue-500/20' : 'border-gray-700/80 hover:bg-gray-700/80'
                  }`}
                  aria-label={t('libraryGallery.closeNamedWindow', { label: windowItem.title })}
                  title={t('libraryGallery.closeWindow')}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {!windowsOnly && <div className={`flex flex-wrap items-center justify-end gap-x-4 gap-y-2 px-6 py-2 ${hasAnyJob ? 'min-h-14 md:min-h-16' : 'min-h-12 md:min-h-14'}`}>
      <div className="mr-auto flex max-w-full flex-wrap items-center gap-x-3 gap-y-2 text-xs">
        {customText ? (
           <Token>
             <span className="font-semibold text-gray-200">{customText}</span>
           </Token>
        ) : (
          <>
            {filteredCount !== undefined && totalCount !== undefined && (
              <Token title={t('libraryGallery.imagesInCurrentViewTotalImages')}>
                <span className="font-semibold text-gray-200">{filteredCount.toLocaleString()}</span>
                <span className="text-gray-600 mx-1">/</span>
                <span className="text-gray-400">{totalCount.toLocaleString()}</span>
              </Token>
            )}
            {directoryCount !== undefined && directoryCount > 0 && (
              <Token title={t('libraryGallery.numberOfFolders')}>
                <span className="font-medium text-gray-200">{folderText}</span>
              </Token>
            )}
          </>
        )}
        {hasEnrichmentJob && (
          <div className="flex items-center gap-3 px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs shadow-sm animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
              </span>
              <span className="font-medium">{enrichmentProgress!.processed}/{enrichmentProgress!.total}</span>
            </div>
            <div className="w-20 h-1.5 bg-gray-700/50 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500 transition-all duration-500 ease-out" style={{ width: `${(enrichmentProgress!.processed / enrichmentProgress!.total) * 100}%` }} />
            </div>
          </div>
        )}
        {metadataMigrations?.progress && (
          <Token>
            <span role="status">
              {metadataMigrations.progress.cancelled
                ? t('libraryGallery.metadataMigrationPaused')
                : metadataMigrations.progress.processed === metadataMigrations.progress.total
                  ? t('libraryGallery.metadataMigrationFailed', { count: metadataMigrations.progress.failed })
                  : t('libraryGallery.metadataMigrationProgress', {
                    processed: metadataMigrations.progress.processed,
                    total: metadataMigrations.progress.total,
                  })}
            </span>
            {(metadataMigrations.progress.cancelled || metadataMigrations.progress.processed < metadataMigrations.progress.total) && (
              <button
                type="button"
                className="ml-2 text-blue-300 hover:text-blue-100"
                onClick={metadataMigrations.progress.cancelled ? metadataMigrations.resume : metadataMigrations.cancel}
              >
                {t(metadataMigrations.progress.cancelled ? 'settings.visualSearch.resume' : 'libraryFolders.cancel')}
              </button>
            )}
          </Token>
        )}
        {hasSemanticJob && (
          <div className="flex items-center gap-3 px-3 py-1.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-xs shadow-sm animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                {!semanticPaused && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>}
                <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
              </span>
              <span className="font-medium">{semanticJobLabel}</span>
            </div>
            <div className="w-20 h-1.5 bg-gray-700/50 rounded-full overflow-hidden">
              <div className="h-full bg-indigo-500 transition-all duration-500 ease-out" style={{ width: `${semanticJobPercent}%` }} />
            </div>
          </div>
        )}
        {hasA1111Job && (
          <div className="flex items-center gap-3 px-3 py-1.5 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 text-xs shadow-sm animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
              </span>
              <span className="font-medium">
                {a1111Progress!.totalImages > 1
                  ? `${a1111Progress!.currentImage}/${a1111Progress!.totalImages}`
                  : `${Math.round(a1111Progress!.progress * 100)}%`
                }
              </span>
            </div>
            <div className="w-20 h-1.5 bg-gray-700/50 rounded-full overflow-hidden">
              <div className="h-full bg-green-500 transition-all duration-300 ease-out" style={{ width: `${a1111Progress!.progress * 100}%` }} />
            </div>
          </div>
        )}
        {hasTransferJob && (
          <div className="flex items-center gap-3 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs shadow-sm animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400"></span>
              </span>
              <span className="font-medium">
                {transferProgress!.processed}/{transferProgress!.total}
              </span>
            </div>
            <div className="w-24 h-1.5 bg-gray-700/50 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-300 ease-out"
                style={{ width: `${Math.max(0, Math.min(100, (transferProgress!.processed / transferProgress!.total) * 100))}%` }}
              />
            </div>
            <span className="max-w-[220px] truncate text-amber-100/90">
              {transferProgress!.statusText || (transferProgress!.mode === 'move' ? t('fileOperations.movingFiles') : t('fileOperations.copyingFiles'))}
            </span>
          </div>
        )}
      </div>
      <nav className="flex max-w-full flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        {showSortControls && (
          <>
            <div className="flex shrink-0 items-center gap-2">
              <label htmlFor="footer-sort" className="whitespace-nowrap font-medium text-gray-500">{t('libraryGallery.sortLabel')}</label>
              <select
                id="footer-sort"
                value={sortOrder}
                onChange={(event) => onSortOrderChange?.(event.target.value as ImageGroupingSortOrder)}
                className="bg-gray-800/80 border border-gray-700/60 rounded-lg px-2.5 py-1.5 text-gray-200 hover:bg-gray-700 hover:border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all cursor-pointer"
              >
                <option value="date-desc">{t('libraryGallery.newestFirst')}</option>
                <option value="date-asc">{t('libraryGallery.oldestFirst')}</option>
                <option value="asc">A-Z</option>
                <option value="desc">Z-A</option>
                <option value="rating-desc">{t('libraryGallery.highestRatedFirst')}</option>
                <option value="random">{t('libraryGallery.random')}</option>
                {/* Not user-selectable; shown only so the control reflects an
                    active visual search instead of rendering blank. */}
                {sortOrder === 'relevance' && <option value="relevance">{t('libraryGallery.relevance')}</option>}
              </select>
              {sortOrder === 'random' && onReshuffle && (
                <Tooltip label={t('libraryGallery.reshuffleRandomOrder')}>
                  <button
                    onClick={onReshuffle}
                    className="p-1.5 text-gray-400 hover:text-white bg-gray-800/80 hover:bg-gray-700 rounded-lg border border-gray-700/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    title={t('libraryGallery.reshuffleRandomOrder')}
                    aria-label={t('libraryGallery.reshuffleRandomOrder')}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </Tooltip>
              )}
            </div>
            {sortOrder !== 'random' && sortOrder !== 'rating-desc' && (
              <div className="flex shrink-0 items-center gap-2">
                <label htmlFor="footer-group" className="whitespace-nowrap font-medium text-gray-500">{t('libraryGallery.groupLabel')}</label>
                <select
                  id="footer-group"
                  value={groupBy}
                  onChange={(event) => onGroupByChange?.(event.target.value as ImageGroupByMode)}
                  className="bg-gray-800/80 border border-gray-700/60 rounded-lg px-2.5 py-1.5 text-gray-200 hover:bg-gray-700 hover:border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all cursor-pointer"
                >
                  <option value="none">{t('libraryGallery.none')}</option>
                  <option value="date">{t('libraryGallery.date')}</option>
                  <option value="name">{t('libraryGallery.name')}</option>
                  <option value="session">{t('libraryGallery.session')}</option>
                  <option value="model">{t('libraryGallery.model')}</option>
                  <option value="cluster">{t('libraryGallery.cluster')}</option>
                </select>
              </div>
            )}
          </>
        )}
        {!hidePageSize && (
          <div className="flex shrink-0 items-center gap-2">
            <label htmlFor="items-per-page" className="whitespace-nowrap font-medium text-gray-500">{t('libraryGallery.pageSizeLabel')}</label>
            <select id="items-per-page" value={itemsPerPage} onChange={handleItemsPerPageChange} className="bg-gray-800/80 border border-gray-700/60 rounded-lg px-2.5 py-1.5 text-gray-200 hover:bg-gray-700 hover:border-gray-600 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all cursor-pointer">
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={500}>500</option>
              <option value={-1}>{t('libraryGallery.all')}</option>
            </select>
          </div>
        )}
        {showPageControls && (
            <div className="flex shrink-0 items-center gap-1 whitespace-nowrap bg-gray-800/40 p-1 rounded-lg border border-gray-700/30">
              <Tooltip label={t('libraryGallery.firstPage')}>
                <button onClick={() => onPageChange(1)} disabled={currentPage === 1} className="p-1.5 hover:bg-gray-700 rounded-md disabled:opacity-30 disabled:cursor-not-allowed transition-all hover:text-white text-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" title={t('libraryGallery.firstPage')} aria-label={t('libraryGallery.firstPage')}>
                  <ChevronsLeft className="w-4 h-4" />
                </button>
              </Tooltip>
              <Tooltip label={t('libraryGallery.previousPage')}>
                <button onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1} className="p-1.5 hover:bg-gray-700 rounded-md disabled:opacity-30 disabled:cursor-not-allowed transition-all hover:text-white text-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" title={t('libraryGallery.previousPage')} aria-label={t('libraryGallery.previousPage')}>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </Tooltip>
              
              <div className="px-1 min-w-[80px] text-center">
                {isEditingPage ? (
                  <input
                    type="number"
                    value={pageInput}
                    onChange={(e) => setPageInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        let newPage = parseInt(pageInput, 10);
                        if (!isNaN(newPage)) {
                          newPage = Math.max(1, Math.min(newPage, totalPages));
                          onPageChange(newPage);
                        }
                        setIsEditingPage(false);
                      } else if (e.key === 'Escape') {
                        setIsEditingPage(false);
                      }
                    }}
                    onBlur={() => setIsEditingPage(false)}
                    autoFocus
                    min="1"
                    max={totalPages}
                    className="w-16 text-center bg-gray-900 border border-blue-500/50 rounded px-1 py-0.5 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40 text-xs font-bold"
                  />
                ) : (
                  <button
                    onClick={() => setIsEditingPage(true)}
                    className="px-2 py-0.5 text-gray-300 hover:text-white hover:bg-gray-700/50 rounded transition-colors text-xs font-medium"
                    title={t('libraryGallery.clickToEditPageNumber')}
                  >
                    {t('libraryGallery.pagePageOfTotal', { page: currentPage, total: totalPages })}
                  </button>
                )}
              </div>

              <Tooltip label={t('libraryGallery.nextPage')}>
                <button onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages} className="p-1.5 hover:bg-gray-700 rounded-md disabled:opacity-30 disabled:cursor-not-allowed transition-all hover:text-white text-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" title={t('libraryGallery.nextPage')} aria-label={t('libraryGallery.nextPage')}>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </Tooltip>
              <Tooltip label={t('libraryGallery.lastPage')}>
                <button onClick={() => onPageChange(totalPages)} disabled={currentPage === totalPages} className="p-1.5 hover:bg-gray-700 rounded-md disabled:opacity-30 disabled:cursor-not-allowed transition-all hover:text-white text-gray-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" title={t('libraryGallery.lastPage')} aria-label={t('libraryGallery.lastPage')}>
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </Tooltip>
            </div>
        )}
      </nav>
      <div className="flex shrink-0 items-center gap-3">
        <ImageSizeSlider />
        {viewMode === 'grid' && onLibraryGridLayoutChange && (
          <Tooltip label={t('libraryGallery.masonryLayout')}>
            <button type="button" aria-label={t('libraryGallery.masonryLayout')} title={t('libraryGallery.masonryLayout')}
              aria-pressed={libraryGridLayout === 'masonry'}
              onClick={() => onLibraryGridLayoutChange(libraryGridLayout === 'masonry' ? 'uniform' : 'masonry')}
              className={`p-2 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${libraryGridLayout === 'masonry' ? 'bg-blue-500/20 text-blue-300' : 'hover:bg-gray-800 text-gray-400 hover:text-white'}`}>
              <Columns3 className="h-4 w-4" />
            </button>
          </Tooltip>
        )}
        <Tooltip label={switchViewLabel}>
          <button onClick={() => onViewModeChange(viewMode === 'grid' ? 'list' : 'grid')} className="p-2 hover:bg-gray-800 text-gray-400 hover:text-white rounded-lg transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500" title={switchViewLabel} aria-label={switchViewLabel}>
            {viewMode === 'grid' ? <List className="h-4 w-4" /> : <Grid3X3 className="h-4 w-4" />}
          </button>
        </Tooltip>
        {onToggleQueue && (
          <Tooltip label={t('libraryGallery.toggleQueue')}>
            <button
              onClick={onToggleQueue}
              className={`relative p-2 rounded-lg transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isQueueOpen
                  ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                  : 'hover:bg-gray-800 text-gray-400 hover:text-white border-transparent hover:border-gray-700'
              }`}
              title={t('libraryGallery.toggleQueue')}
              aria-label={t('libraryGallery.toggleQueue')}
            >
              <ListChecks className="h-4 w-4" />
              {queueCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-blue-500 text-gray-950 text-[10px] font-bold flex items-center justify-center shadow-sm">
                  {queueCount}
                </span>
              )}
            </button>
          </Tooltip>
        )}
      </div>
      </div>}
    </footer>
  );
};

export default Footer;
