import { useTranslation, type MessageKey } from '../../i18n/useTranslation';
import { useImageStore } from '../../store/useImageStore';
import Model3DThumbnail from '../Model3DThumbnail';
import { RatingValueIcons } from '../RatingStars';
import { boardMediaType } from '../../services/boards/assetResolver';
import { Heart, PanelLeftClose } from 'lucide-react';
import { browserMarqueeIds, BOARD_BROWSER_ROW_HEIGHT } from '../../services/boards/assetSelection';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useBoardUIStore } from '../../store/useBoardUIStore';
import { getBoardDisplayName } from './boardPresentation';
import { useMemo, useRef, useState, useEffect } from 'react';
import { create } from 'zustand';
import AutoSizer from 'react-virtualized-auto-sizer';
import { FixedSizeList, type ListChildComponentProps } from 'react-window';
import type { Directory, IndexedImage } from '../../types';
import { useThumbnail } from '../../hooks/useThumbnail';
import { useResolvedThumbnail } from '../../hooks/useResolvedThumbnail';
import { useSettingsStore } from '../../store/useSettingsStore';
import { searchBoardAssets } from '../../services/boards/assetSearch';
import { clearInternalImageDragData, setInternalImageDragData } from '../../utils/internalImageDrag';
import { getHiddenSensitiveTagSet, isVisibleWithSafeMode } from '../../utils/safeModeVisibility';

const useBrowserState = create<{ query: string; directoryId: string; mediaType: string; selectedIds: string[]; subfolder: string }>(() => ({ query: '', directoryId: '', mediaType: '', subfolder: '', selectedIds: [] }));
function AssetTile({ image, selected, onSelect, editable, draggingIds }: { image: IndexedImage; selected: boolean; onSelect(multiple: boolean): void; editable: boolean; draggingIds: string[] }) {
  const { t } = useTranslation();
  const model = boardMediaType(image) === 'model3d';
  useThumbnail(model ? null : image);
  const thumbnail = useResolvedThumbnail(image);
  const enableSafeMode = useSettingsStore(state => state.enableSafeMode);
  const sensitiveTags = useSettingsStore(state => state.sensitiveTags);
  const blurSensitive = useSettingsStore(state => state.blurSensitiveImages);
  const disableThumbnails = useSettingsStore(state => state.disableThumbnails);
  const directories = useImageStore(state => state.directories);
  const directoryPath = directories.find(directory => directory.id === image.directoryId)?.path;
  const blurred = enableSafeMode && blurSensitive && image.tags?.some(tag => sensitiveTags.some(sensitive => sensitive.toLowerCase() === tag.toLowerCase()));
  return <button className={`board-browser-tile ${selected ? 'selected' : ''}`} title={image.name} aria-pressed={selected} data-browser-id={image.id}
    onClick={event => onSelect(event.shiftKey || event.ctrlKey || event.metaKey)} draggable={editable && selected}
    onDragStart={event => { event.dataTransfer.effectAllowed = 'copy'; setInternalImageDragData(event.dataTransfer, image.id, draggingIds.includes(image.id) ? draggingIds : [image.id]); }}
    onDragEnd={clearInternalImageDragData}>
    <div className="board-browser-preview">
      {model && !disableThumbnails ? <div className="board-browser-model" style={{ filter: blurred ? 'blur(16px)' : undefined }}><Model3DThumbnail image={image} directoryPath={directoryPath} /></div> : thumbnail?.thumbnailUrl ? <img src={thumbnail.thumbnailUrl} alt="" draggable={false} style={{ filter: blurred ? 'blur(16px)' : undefined }} /> : <span>{t('settings.shortcuts.preview')}</span>}
      {(image.isFavorite || image.rating) && (
        <span className="board-browser-annotations">
          {image.isFavorite && <Heart size={12} className="fill-current text-rose-300" role="img" aria-label={t('canvas.favorite')} />}
          {image.rating && <RatingValueIcons value={image.rating} size={10} />}
        </span>
      )}
    </div>
    <span>{getBoardDisplayName(image.name)}</span>
  </button>;
}
interface RowData { images: IndexedImage[]; selectedIds: string[]; editable: boolean; onPick?: (image: IndexedImage) => void }
function BrowserRow({ index, style, data }: ListChildComponentProps<RowData>) {
  return <div style={{ ...style, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, padding: '4px 8px' }}>
    {data.images.slice(index * 2, index * 2 + 2).map(image => <AssetTile key={image.id} image={image} selected={data.selectedIds.includes(image.id)} editable={data.editable} draggingIds={data.selectedIds}
      onSelect={multiple => {
        if (data.onPick) { data.onPick(image); return; }
        const selected = new Set(multiple ? useBrowserState.getState().selectedIds : []);
        if (multiple && selected.has(image.id)) selected.delete(image.id); else selected.add(image.id);
        useBrowserState.setState({ selectedIds: [...selected] });
      }} />)}
  </div>;
}

export default function BoardAssetBrowser({ images, directories, editable, onAdd, onPick, onCancelPick, open = true, onOpenChange }: {
  images: IndexedImage[]; directories: Directory[]; editable: boolean; onAdd(images: IndexedImage[]): void;
  open?: boolean; onOpenChange?: (open: boolean) => void;
  onPick?: (image: IndexedImage) => void; onCancelPick?: () => void;
}) {
  const { t } = useTranslation();
  const browserRoot = useRef<HTMLElement>(null);
  const state = useBrowserState();
  useEffect(() => {
    const clearOutside = (event: Event) => {
      if (event.target instanceof Node && browserRoot.current && !browserRoot.current.contains(event.target) && useBrowserState.getState().selectedIds.length) {
        useBrowserState.setState({ selectedIds: [] });
      }
    };
    document.addEventListener('pointerdown', clearOutside, true);
    document.addEventListener('click', clearOutside, true);
    return () => { document.removeEventListener('pointerdown', clearOutside, true); document.removeEventListener('click', clearOutside, true); };
  }, []);
  const enableSafeMode = useSettingsStore(settings => settings.enableSafeMode);
  const blurSensitiveImages = useSettingsStore(settings => settings.blurSensitiveImages);
  const sensitiveTags = useSettingsStore(settings => settings.sensitiveTags);
  const visibleImages = useMemo(() => {
    const hiddenTags = getHiddenSensitiveTagSet({ enableSafeMode, blurSensitiveImages, sensitiveTags });
    return hiddenTags ? images.filter(image => isVisibleWithSafeMode(image, hiddenTags)) : images;
  }, [images, enableSafeMode, blurSensitiveImages, sensitiveTags]);
  const selectedIds = useMemo(() => {
    const visibleIds = new Set(visibleImages.map(image => image.id));
    return state.selectedIds.filter(id => visibleIds.has(id));
  }, [visibleImages, state.selectedIds]);
  const results = useMemo(() => searchBoardAssets(visibleImages, state.query, state.directoryId, state.mediaType, state.subfolder), [visibleImages, state.query, state.directoryId, state.mediaType, state.subfolder]);
  const subfolders = useMemo(() => {
    const paths = new Set<string>();
    visibleImages.filter(image => !state.directoryId || image.directoryId === state.directoryId).forEach(image => {
      const relative = image.id.split('::')[1] || image.name;
      const parts = relative.replace(/\\/g, '/').split('/').slice(0, -1);
      parts.forEach((_, index) => paths.add(parts.slice(0, index + 1).join('/')));
    });
    return [...paths].sort();
  }, [visibleImages, state.directoryId]);
  const resultIds = useMemo(() => results.map(image => image.id), [results]);
  const data = useMemo(() => ({ images: results, selectedIds, editable, onPick }), [results, selectedIds, editable, onPick]);
  const viewport = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ startX: number; startY: number; clientX: number; clientY: number; base: string[]; original: string[]; active: boolean } | null>(null);
  const suppressClick = useRef(false);
  const animation = useRef<number | null>(null);
  const [marquee, setMarquee] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const stop = () => { gesture.current = null; setMarquee(null); if (animation.current !== null) cancelAnimationFrame(animation.current); animation.current = null; };
  useEffect(() => () => { if (animation.current !== null) cancelAnimationFrame(animation.current); }, []);
  useEffect(() => { stop(); }, [state.query, state.directoryId, state.mediaType, state.subfolder, enableSafeMode, blurSensitiveImages, open]);
  const updateMarquee = () => {
    const current = gesture.current, element = viewport.current;
    if (!current || !element || !current.active) return;
    const rect = element.getBoundingClientRect();
    const scrollTop = scroll.current?.scrollTop ?? 0;
    const x = Math.max(0, Math.min(rect.width, current.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, current.clientY - rect.top)) + scrollTop;
    const box = { left: Math.min(current.startX, x), right: Math.max(current.startX, x), top: Math.min(current.startY, y), bottom: Math.max(current.startY, y) };
    const hits = browserMarqueeIds(resultIds, rect.width, box);
    const next = [...new Set([...current.base, ...hits])];
    const previous = useBrowserState.getState().selectedIds;
    if (next.length !== previous.length || next.some((id, index) => id !== previous[index])) useBrowserState.setState({ selectedIds: next });
    setMarquee({ left: box.left, top: box.top - scrollTop, width: box.right - box.left, height: box.bottom - box.top });
  };
  const beginMarquee = (event: ReactPointerEvent<HTMLDivElement>) => {
    suppressClick.current = false;
    if (onPick || event.button !== 0) return;
    const tile = (event.target as HTMLElement).closest<HTMLElement>('[data-browser-id]');
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    if (tile?.dataset.browserId && selectedIds.includes(tile.dataset.browserId) && !additive) return;
    if (!tile && !additive) useBrowserState.setState({ selectedIds: [] });
    const rect = event.currentTarget.getBoundingClientRect();
    gesture.current = { startX: event.clientX - rect.left, startY: event.clientY - rect.top + (scroll.current?.scrollTop ?? 0), clientX: event.clientX, clientY: event.clientY, base: additive ? selectedIds : [], original: selectedIds, active: false };
    const tick = () => {
      const current = gesture.current;
      if (!current) return;
      if (current.active && scroll.current && viewport.current) {
        const bounds = viewport.current.getBoundingClientRect();
        const previousScroll = scroll.current.scrollTop;
        if (current.clientY < bounds.top + 28) scroll.current.scrollTop -= 16;
        else if (current.clientY > bounds.bottom - 28) scroll.current.scrollTop += 16;
        if (scroll.current.scrollTop !== previousScroll) updateMarquee();
      }
      animation.current = requestAnimationFrame(tick);
    };
    animation.current = requestAnimationFrame(tick);
  };
  const moveMarquee = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = gesture.current;
    if (!current) return;
    current.clientX = event.clientX; current.clientY = event.clientY;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!current.active && Math.hypot(event.clientX - rect.left - current.startX, event.clientY - rect.top + (scroll.current?.scrollTop ?? 0) - current.startY) > 4) { current.active = true; event.currentTarget.setPointerCapture(event.pointerId); }
    if (current.active) { event.preventDefault(); updateMarquee(); }
  };
  if (!open && !onPick) return null;
  return <aside ref={browserRoot} className="board-browser" aria-label={t('canvas.library')}>
    <div className="board-browser-heading"><strong>{onPick ? t('canvas.chooseReplacement') : t('settings.library.library')}</strong><button className="board-icon-button" aria-label={onPick ? t('canvas.cancelReplacement') : t('canvas.hideLibrary')} title={onPick ? t('canvas.cancelReplacement') : t('canvas.hideLibrary')} onClick={() => onPick ? onCancelPick?.() : (onOpenChange ?? useBoardUIStore.getState().setLibraryOpen)(false)}>{onPick ? '×' : <PanelLeftClose size={16}/>}</button></div>
    <input className="board-input" data-board-library-search aria-label={t('canvas.searchLibrary')} placeholder={t('canvas.searchPlaceholder')} value={state.query} onChange={event => useBrowserState.setState({ query: event.target.value })} />
    <div className="board-browser-filters"><select className="board-select" aria-label={t('canvas.folderFilter')} value={state.directoryId} onChange={event => useBrowserState.setState({ directoryId: event.target.value, subfolder: '' })}><option value="">{t('canvas.allFolders')}</option>{directories.map(directory => <option key={directory.id} value={directory.id}>{directory.name}</option>)}</select>
    <select className="board-select" aria-label={t('canvas.mediaFilter')} value={state.mediaType} onChange={event => useBrowserState.setState({ mediaType: event.target.value })}><option value="">{t('canvas.allMedia')}</option>{(['image', 'video', 'audio', 'model3d'] as const).map(type => <option value={type} key={type}>{t(({ image: 'canvas.imageMedia', video: 'canvas.videoMedia', audio: 'canvas.audioMedia', model3d: 'canvas.modelMedia' } satisfies Record<string, MessageKey>)[type])}</option>)}</select></div>
    <select className="board-select" aria-label={t('canvasFeedback.subfolderLabel')} value={state.subfolder} onChange={event => useBrowserState.setState({ subfolder: event.target.value })}><option value="">{t('canvasFeedback.subfolders')}</option>{subfolders.map(folder => <option key={folder} value={folder}>{folder}</option>)}</select>
    <p>{t('canvas.assetsCount', { count: results.length })}</p>
    <div ref={viewport} className="board-browser-results" onDragStartCapture={event => { if (gesture.current) event.preventDefault(); }} onPointerDown={beginMarquee} onPointerMove={moveMarquee} onPointerUp={event => { if (gesture.current?.active) { suppressClick.current = true; event.preventDefault(); } stop(); }} onPointerCancel={() => { if (gesture.current?.active) useBrowserState.setState({ selectedIds: gesture.current.original }); stop(); }} onLostPointerCapture={stop} onClickCapture={event => { if (suppressClick.current) { suppressClick.current = false; event.preventDefault(); event.stopPropagation(); } }}><AutoSizer>{({ width, height }) => <FixedSizeList<RowData> className="scrollbar-thin" width={width} height={height} itemCount={Math.ceil(results.length / 2)} itemSize={BOARD_BROWSER_ROW_HEIGHT} outerRef={scroll} itemData={data}>{BrowserRow}</FixedSizeList>}</AutoSizer>{marquee && <div className="board-browser-marquee" style={marquee} />}</div>
    {!onPick && <button className="board-button board-button--primary" disabled={!editable || !selectedIds.length} onClick={() => onAdd(visibleImages.filter(image => selectedIds.includes(image.id)))}>{selectedIds.length ? t('canvas.addCount', { count: selectedIds.length }) : t('canvas.add')}</button>}
  </aside>;
}
