import { useTranslation } from '../i18n/useTranslation';
import { translatePromptMessage } from '../i18n/promptMessages';
import PromptCardDialog from './boards/PromptCardDialog';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Blocks, MoreHorizontal, Plus } from 'lucide-react';
import type { PromptBlock, PromptLibraryItem, SavedPrompt } from '../types';
import { useSavedPromptStore } from '../store/useSavedPromptStore';
import { useFeatureAccess } from '../hooks/useFeatureAccess';
import { usePromptDialogFocus } from '../hooks/usePromptDialogFocus';
import { emptyEditor, normalizeEditor, compilePrompt, makeDocument } from '../services/promptLibrary/core.mjs';
import { copyTextToClipboard } from '../utils/imageUtils';
import { emptyFilters, filterItems, itemTitle, type PromptLibraryFilters } from '../services/promptLibrary/search';
import { sessionDraft, clearDraft } from '../services/promptLibrary/sessionDraft';
import { compileBlockForUse } from '../services/promptLibrary/blockFields';
import PromptLibraryBrowser from './promptLibrary/PromptLibraryBrowser';
import PromptLibraryFiltersPanel from './promptLibrary/PromptLibraryFilters';
import PromptDetails from './promptLibrary/PromptDetails';
import PromptEditor from './promptLibrary/PromptEditor';
import PromptImportExportDialog from './promptLibrary/PromptImportExportDialog';
import PromptDuplicatesPanel from './promptLibrary/PromptDuplicatesPanel';
import { folderAndDescendants, folderPath, groupFolders } from '../services/promptLibrary/folderTree.mjs';
import PromptFolderPicker from './promptLibrary/PromptFolderPicker';
import PromptFolders from './promptLibrary/PromptFolders';
import PromptTagsInput from './promptLibrary/PromptTagsInput';
import { buttonClass, fieldClass } from './promptLibrary/PromptVariables';

function UnsavedDialog({ onSave, onDiscard, onCancel, saving }: { onSave: () => void; onDiscard: () => void; onCancel: () => void; saving: boolean }) {
  const { t } = useTranslation();
  const ref = usePromptDialogFocus(onCancel, saving);
  return <div className="fixed inset-0 z-[11000] flex items-center justify-center bg-black/70 p-4"><section ref={ref} role="dialog" aria-modal="true" aria-label={t('promptLibrary.unsavedChanges')} className="space-y-4 rounded-xl border border-gray-700 bg-gray-900 p-5"><h3 className="font-semibold">{t('promptLibrary.saveBeforeLeaving')}</h3><p className="text-xs text-gray-400">{t('promptLibrary.savedUnchanged')}</p><div className="flex justify-end gap-2"><button className={buttonClass} disabled={saving} onClick={onCancel}>{t('promptLibrary.cancel')}</button><button className={buttonClass} disabled={saving} onClick={onDiscard}>{t('promptLibrary.discard')}</button><button className={buttonClass + ' !border-accent/40 !bg-accent/15'} disabled={saving} onClick={onSave}>{t(saving ? 'promptLibrary.saving' : 'promptLibrary.save')}</button></div></section></div>;
}
export default function PromptLibrary({ onViewSource, onFindImages, onOpenCanvas, sourcePromptId, onSourcePromptHandled }: { sourcePromptId?: string | null; onSourcePromptHandled?(): void; onOpenCanvas?(): void; onViewSource: (path: string) => void | Promise<void>; onFindImages?: (prompt: string) => void }) {
  const { t } = useTranslation();
  const { prompts, blocks, folders = [], loadLibrary, mutate, error, isLoading, selectedPromptId, select } = useSavedPromptStore();
  const { canUseAdvancedPromptLibrary, showProModal } = useFeatureAccess();
  const [canvasValues, setCanvasValues] = useState<Record<string, string>>({});
  const [canvasPrompt, setCanvasPrompt] = useState<SavedPrompt | null>(null);
  const [kind, setKind] = useState<'prompt' | 'block'>(sessionDraft?.kind ?? 'prompt');
  const [removingFolder, setRemovingFolder] = useState(false);
  const [folderId, setFolderId] = useState('all');
  const [includeSubfolders, setIncludeSubfolders] = useState(true);
  const [searchAllFolders, setSearchAllFolders] = useState(false);
  const [foldersOpen, setFoldersOpen] = useState(() => {
    try {
      const stored = localStorage.getItem('imh-prompt-sidebar-open');
      return stored === null ? window.innerWidth >= 900 : stored === 'true';
    }
    catch { return window.innerWidth >= 900; }
  });
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    try { return Math.max(180, Math.min(360, Number(localStorage.getItem('imh-prompt-sidebar-width')) || 232)); }
    catch { return 232; }
  });
  const resizeStart = useRef<{ x: number; width: number }>();
  const [folderFeedback, setFolderFeedback] = useState<{ key: 'promptLibrary.folderUpdated' | 'promptLibrary.itemsMoved'; undo?: () => void }>();
  useEffect(() => {
    try {
      localStorage.setItem('imh-prompt-sidebar-open', String(foldersOpen));
      localStorage.setItem('imh-prompt-sidebar-width', String(sidebarWidth));
    } catch { /* Storage can be unavailable. */ }
  }, [foldersOpen, sidebarWidth]);
  useEffect(() => {
    if (!folderFeedback) return;
    const timer = window.setTimeout(() => setFolderFeedback(undefined), folderFeedback.undo ? 8000 : 4000);
    return () => window.clearTimeout(timer);
  }, [folderFeedback]);
  const [filters, setFilters] = useState<PromptLibraryFilters>(emptyFilters);
  const [selected, setSelected] = useState(new Set<string>());
  const [selectionMode, setSelectionMode] = useState(false);
  const [showFilters, setShowFilters] = useState(() => {
    try { return localStorage.getItem('imh-prompt-sidebar-filters') === 'true'; }
    catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('imh-prompt-sidebar-filters', String(showFilters)); } catch { /* Storage can be unavailable. */ }
  }, [showFilters]);
  const [editing, setEditing] = useState<Partial<SavedPrompt & PromptBlock> | null>(sessionDraft?.initial || null);
  const [editorKey, setEditorKey] = useState(0);
  const [grid, setGrid] = useState(false);
  const scrollOffset = useRef(0);
  const browseSelection = useRef({ kind, id: selectedPromptId });
  const [savedFeedback, setSavedFeedback] = useState<{ key: 'promptLibrary.saved' | 'promptLibrary.blockSaved' | 'imageViewer.preview.promptSaved'; hiddenItem?: PromptLibraryItem }>();
  useEffect(() => {
    if (editing || !savedFeedback || savedFeedback.hiddenItem) return;
    const timer = window.setTimeout(() => setSavedFeedback(undefined), 4000);
    return () => window.clearTimeout(timer);
  }, [editing, savedFeedback]);
  const [composeAppend, setComposeAppend] = useState<{ id: number; text: string; channel: 'positive'; block: PromptBlock }>();
  const composeRequestId = useRef(0);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showDuplicates, setShowDuplicates] = useState(false);
  const [toolsMenu, setToolsMenu] = useState(false);
  const [actionError, setActionError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const [bulkTags, setBulkTags] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState('');
  const dirty = useRef(false);
  const pendingSaves = useRef(new Map<string, Promise<void>>());
  const suggestionDrafts = useRef(new Map<string, Set<string>>());
  const navigationRequest = useRef(0);
  const saveIntent = useRef<((saved?: boolean) => void) | null>(null);
  const [pending, setPending] = useState<((saved?: boolean) => void) | null>(null);
  const [requestSave, setRequestSave] = useState(0);
  const onDirty = useCallback((value: boolean) => { dirty.current = value; }, []);
  useEffect(() => { void loadLibrary(); }, [loadLibrary]);
  const all: PromptLibraryItem[] = kind === 'prompt' ? prompts : blocks;
  const byFolderId = useMemo(() => new Map(folders.map(folder => [folder.id, folder])), [folders]);
  const childFolders = useMemo(() => groupFolders(folders), [folders]);
  const descendants = useMemo(() => folderAndDescendants(childFolders, folderId), [childFolders, folderId]);
  const breadcrumb = folderPath(byFolderId, folderId);
  const globalSearch = searchAllFolders && Boolean(filters.query.trim());
  const inScope = useCallback((item: PromptLibraryItem) =>
    folderId === 'all' || globalSearch || (folderId === 'none' ? !item.editor?.folderId
      : includeSubfolders ? descendants.has(item.editor?.folderId ?? '') : item.editor?.folderId === folderId),
  [folderId, globalSearch, includeSubfolders, descendants]);
  const scoped = useMemo(() => all.filter(inScope), [all, inScope]);
  const visible = useMemo(() => filterItems(scoped, filters), [scoped, filters]);
  const active = all.find(item => item.id === selectedPromptId);
  const change = useCallback((action: (saved?: boolean) => void) => {
    const request = ++navigationRequest.current;
    const id = selectedPromptId;
    const navigate = () => {
      if (request !== navigationRequest.current) return;
      if (id && suggestionDrafts.current.get(id)?.size) {
        setActionError('promptLibrary.pendingSuggestions'); return;
      }
      const proceed = (saved?: boolean) => { setActionError(''); setComposeAppend(undefined); action(saved); };
      if (dirty.current) setPending(() => proceed);
      else { clearDraft(); proceed(); }
    };
    if (!id || !pendingSaves.current.has(id)) { navigate(); return; }
    void (async () => {
      let operation = pendingSaves.current.get(id);
      while (operation) { await operation; operation = pendingSaves.current.get(id); }
      navigate();
    })().catch(cause => {
      if (request === navigationRequest.current) setActionError(cause instanceof Error ? cause.message : 'promptLibrary.changesFailed');
    });
  }, [selectedPromptId]);
  const handledSource = useRef<string | null>(null);
  const [reveal, setReveal] = useState<{ id: string; request: number }>();
  useEffect(() => {
    if (!sourcePromptId) { handledSource.current = null; return; }
    if (handledSource.current === sourcePromptId) return;
    handledSource.current = sourcePromptId;
    onSourcePromptHandled?.();
    change(() => {
      setEditing(null);
      setKind('prompt');
      setFolderId('all');
      setSearchAllFolders(false);
      setFilters(emptyFilters);
      setSelectionMode(false);
      setSelected(new Set());
      select(sourcePromptId);
      setReveal({ id: sourcePromptId, request: navigationRequest.current });
      setShowDuplicates(false);
      dirty.current = false;
    });
  }, [sourcePromptId, onSourcePromptHandled, change, select]);
  const open = (item: PromptLibraryItem) => change(() => { setEditing(null); select(item.id); setShowDuplicates(false); dirty.current = false; });
  const copyItem = async (item: PromptLibraryItem) => {
    const result = 'text' in item ? { positivePrompt: item.text, negativePrompt: '', errors: [] } : compilePrompt(item);
    if (result.errors.length) { open(item); setActionError('promptLibrary.fillCopy'); return; }
    const response = await copyTextToClipboard(result.positivePrompt + (result.negativePrompt ? `\nNegative prompt: ${result.negativePrompt}` : ''));
    setCopyStatus(response.success ? 'promptLibrary.copied' : response.error || 'promptLibrary.copyFailedShort');
  };
  const editLatest = async (id: string, itemKind: 'prompt' | 'block') => {
    try {
      let operation = pendingSaves.current.get(id);
      while (operation) { await operation; operation = pendingSaves.current.get(id); }
      const state = useSavedPromptStore.getState();
      const latest = (itemKind === 'block' ? state.blocks : state.prompts).find(item => item.id === id);
      if (!latest) throw new Error('promptLibrary.itemMissing');
      browseSelection.current = { kind, id: selectedPromptId };
      setReveal(undefined); setKind(itemKind); select(id); setEditing(latest); setEditorKey(key => key + 1);
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'promptLibrary.openFailed'); }
  };
  const startEdit = () => change(() => { if (selectedPromptId) void editLatest(selectedPromptId, kind); });
  const findImages = async (item: PromptLibraryItem) => {
    try {
      let operation = pendingSaves.current.get(item.id);
      while (operation) { await operation; operation = pendingSaves.current.get(item.id); }
      const state = useSavedPromptStore.getState();
      const latest = ('text' in item ? state.blocks : state.prompts).find(entry => entry.id === item.id);
      if (!latest) throw new Error('promptLibrary.itemMissing');
      const result = 'text' in latest ? compileBlockForUse(latest) : compilePrompt(latest);
      if (result.errors.length) { open(latest); setActionError('promptLibrary.fillFind'); return; }
      const query = result.positivePrompt.trim() || result.negativePrompt.trim();
      if (!query) { open(latest); setActionError('promptLibrary.fillFindValue'); return; }
      setActionError(''); onFindImages?.(query);
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'promptLibrary.findFailed'); }
  };
  const selectId = (id: string) => setSelected(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const run = async (operation: Parameters<typeof mutate>[0]) => {
    try { setActionError(''); const id = await mutate(operation); return { success: true as const, id }; }
    catch (cause) { setActionError(cause instanceof Error ? cause.message : 'promptLibrary.operationFailed'); return { success: false as const }; }
  };
  const gate = () => { if (canUseAdvancedPromptLibrary) return true; showProModal('prompt_library_advanced'); return false; };
  const addToCompose = async (block: PromptBlock) => {
    if (!gate()) return;
    try {
      let operation = pendingSaves.current.get(block.id);
      while (operation) { await operation; operation = pendingSaves.current.get(block.id); }
      const latest = useSavedPromptStore.getState().blocks.find(entry => entry.id === block.id);
      if (!latest) throw new Error('promptLibrary.blockMissing');
      setActionError('');
      change(() => {
        browseSelection.current = { kind, id: selectedPromptId };
        setReveal(undefined); setKind('prompt'); select(null); setShowDuplicates(false);
        setEditing({ positivePrompt: '', negativePrompt: '', editor: { ...emptyEditor(), document: { ...makeDocument(), positive: [], negative: [] } } });
        setComposeAppend({ id: ++composeRequestId.current, text: latest.text, channel: 'positive', block: latest });
        setEditorKey(key => key + 1); dirty.current = false;
      });
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'promptLibrary.addBlockFailed'); }
  };
  const create = () => {
    if (kind === 'block' && !gate()) return;
    change(() => { browseSelection.current = { kind, id: selectedPromptId }; setReveal(undefined); setComposeAppend(undefined); setEditing({ editor: { ...emptyEditor(), folderId: folders.some(folder => folder.id === folderId) ? folderId : '' }, positivePrompt: '', negativePrompt: '', text: '' }); setEditorKey(k => k + 1); select(null); dirty.current = false; });
  };
  const bulk = (patch: { addTags?: string[]; removeTags?: string[]; favorite?: boolean; category?: string; folderId?: string }) => { if (gate()) void run({ action: 'bulk', kind, ids: [...selected], ...patch }); };
  const closeEditor = () => change(saved => {
    if (saved) return;
    setEditing(null);
    setKind(browseSelection.current.kind);
    const previous = useSavedPromptStore.getState();
    const items = browseSelection.current.kind === 'block' ? previous.blocks : previous.prompts;
    select(items.some(item => item.id === browseSelection.current.id) ? browseSelection.current.id : null);
    dirty.current = false;
  });
  const afterSaved = (id?: string, mode?: 'saved' | 'copy') => {
    setComposeAppend(undefined); setRequestSave(0); setEditing(null); setEditorKey(key => key + 1); dirty.current = false;
    const state = useSavedPromptStore.getState();
    const item = (kind === 'block' ? state.blocks : state.prompts).find(entry => entry.id === id);
    const inFolder = item && inScope(item);
    const returnsToOtherTab = editing && browseSelection.current.kind !== kind;
    const shown = item && !returnsToOtherTab && inFolder && filterItems([item], filters).length > 0;
    if (returnsToOtherTab) setKind(browseSelection.current.kind);
    select(shown ? item.id : returnsToOtherTab ? browseSelection.current.id : null);
    if (mode) setSavedFeedback({
      key: mode === 'copy' ? 'promptLibrary.saved' : kind === 'block' ? 'promptLibrary.blockSaved' : 'imageViewer.preview.promptSaved',
      hiddenItem: shown ? undefined : item,
    });
    if (saveIntent.current) { const action = saveIntent.current; saveIntent.current = null; setPending(null); action(true); }
  };
  const locateSaved = (item: PromptLibraryItem) => {
    setKind('text' in item ? 'block' : 'prompt');
    setFolderId(item.editor?.folderId || 'none');
    setFilters(emptyFilters);
    setSelectionMode(false);
    setSelected(new Set());
    setShowDuplicates(false);
    select(item.id);
    setReveal({ id: item.id, request: ++navigationRequest.current });
    setSavedFeedback(undefined);
  };
  const removeFolder = (id: string) => {
    if (removingFolder || !gate()) return;
    // Saving/discarding must finish before folder-remove changes item revisions.
    change(() => {
      clearDraft(); setEditing(null); dirty.current = false;
      setRemovingFolder(true);
      void run({ action: 'folder-remove', id }).then(result => {
        if (result.success) {
          setFolderId(current => current === id ? 'none' : current);
          setSelected(new Set());
          setFolderFeedback({ key: 'promptLibrary.folderUpdated' });
        }
      }).finally(() => setRemovingFolder(false));
    });
  };
  const duplicate = () => change(() => { if (active) void run({ action: 'duplicate', kind, id: active.id }).then(result => { if (result.success) afterSaved(result.id); }); });
  const remove = () => { if (active && window.confirm(t('promptLibrary.removeConfirm'))) void run({ action: 'remove', kind, id: active.id }).then(result => { if (result.success) { setEditing(null); select(null); } }); };
  const trackPendingSave = (id: string, operation: Promise<void>) => {
    pendingSaves.current.set(id, operation);
    const clear = () => { if (pendingSaves.current.get(id) === operation) pendingSaves.current.delete(id); };
    void operation.then(clear, clear);
  };
  const trackSuggestionDraft = (id: string, name: string, dirty: boolean) => {
    const fields = suggestionDrafts.current.get(id) || new Set<string>();
    if (dirty) fields.add(name); else fields.delete(name);
    if (fields.size) suggestionDrafts.current.set(id, fields); else suggestionDrafts.current.delete(id);
  };
  const favorite = async (item: PromptLibraryItem) => {
    try {
      let operation = pendingSaves.current.get(item.id);
      while (operation) { await operation; operation = pendingSaves.current.get(item.id); }
      const state = useSavedPromptStore.getState();
      const latest = ('text' in item ? state.blocks : state.prompts).find(entry => entry.id === item.id);
      if (!latest) throw new Error('promptLibrary.itemMissing');
      const editor = normalizeEditor(latest.editor);
      await run({ action: 'update', kind: 'text' in latest ? 'block' : 'prompt', item: { ...latest, editor: { ...editor, favorite: !editor.favorite } }, expectedRevision: latest.revision || 1 });
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : 'promptLibrary.favoriteFailed'); }
  };
  const resetKind = (next: 'prompt' | 'block') => change(() => { setComposeAppend(undefined); setKind(next); setEditing(null); select(null); setSelected(new Set()); setSelectionMode(false); setFilters(emptyFilters); setShowDuplicates(false); dirty.current = false; });
  const browseFolder = (id: string) => change(() => {
    if (window.innerWidth < 900) setFoldersOpen(false);
    setFolderId(id); setSearchAllFolders(false); setSelected(new Set()); setEditing(null); select(null);
    if (id === 'all') setFilters(current => current.sort === 'manual' ? { ...current, sort: 'saved' } : current);
    setShowDuplicates(false); dirty.current = false;
  });
  const moveItemsToFolder = (ids: string[], destination: string) => {
    const selectedIds = new Set(ids);
    const moving = all.filter(item => selectedIds.has(item.id) && (item.editor?.folderId || '') !== destination);
    if (!moving.length || !gate()) return;
    const idsToMove = moving.map(item => item.id);
    const movingIds = new Set(idsToMove);
    const originalFolders = new Set(moving.map(item => item.editor?.folderId || ''));
    change(() => {
      void run({ action: 'bulk', kind, ids: idsToMove, folderId: destination }).then(result => {
        if (!result.success) return;
        if (movingIds.has(useSavedPromptStore.getState().selectedPromptId ?? '')) select(null);
        const currentItems = (): PromptLibraryItem[] => {
          const state = useSavedPromptStore.getState();
          return kind === 'prompt' ? state.prompts : state.blocks;
        };
        const revisions = new Map(currentItems().filter(item => movingIds.has(item.id)).map(item => [item.id, item.revision || 1] as const));
        const undo = originalFolders.size === 1 ? async () => {
          const latest = new Map(currentItems().map(item => [item.id, item] as const));
          const safe = idsToMove.every(id => {
            const item = latest.get(id);
            return item && (item.revision || 1) === revisions.get(id) && (item.editor?.folderId || '') === destination;
          });
          setFolderFeedback(undefined);
          if (!safe) { setActionError('promptLibrary.changesFailed'); return; }
          await run({ action: 'bulk', kind, ids: idsToMove, folderId: [...originalFolders][0], expectedRevisions: Object.fromEntries(revisions) });
        } : undefined;
        setFolderFeedback({ key: 'promptLibrary.itemsMoved', undo });
      });
    });
  };
  const allowManualSort = kind === 'prompt' && folderId !== 'all' && !globalSearch && (!includeSubfolders || descendants.size === 1);
  useEffect(() => {
    if (!allowManualSort) setFilters(current => current.sort === 'manual' ? { ...current, sort: 'saved' } : current);
  }, [allowManualSort]);
  const reorderPrompt = (id: string, anchorId: string, after: boolean) => {
    if (id === anchorId || !gate()) return;
    change(() => { void run({ action: 'prompt-reorder', folderId: folderId === 'none' ? '' : folderId, id, anchorId, after }); });
  };
  const setBrowseFilters = (next: PromptLibraryFilters) => { setFilters(next); setSelected(new Set()); };
  const exportSnapshot = useMemo(() => {
    if (kind === 'block') return { prompts: [], blocks: selected.size ? blocks.filter(item => selected.has(item.id)) : visible as PromptBlock[] };
    const exporting = selected.size ? prompts.filter(item => selected.has(item.id)) : visible as SavedPrompt[];
    const references = new Set(exporting.flatMap(item => [...(item.editor?.document?.positive || []), ...(item.editor?.document?.negative || [])].map(part => part.blockId)));
    return { prompts: exporting, blocks: blocks.filter(item => references.has(item.id)) };
  }, [kind, selected, prompts, blocks, visible]);
  const filteredSnapshot = useMemo(() => {
    if (kind === 'block') return { prompts: [], blocks: visible as PromptBlock[] };
    const references = new Set(visible.flatMap(item => [...(item.editor?.document?.positive || []), ...(item.editor?.document?.negative || [])].map(part => part.blockId)));
    return { prompts: visible as SavedPrompt[], blocks: blocks.filter(item => references.has(item.id)) };
  }, [kind, visible, blocks]);
  return <section className="flex h-full min-h-0 min-w-0 flex-col gap-3 overflow-hidden text-gray-100" aria-label={t('promptLibrary.library')}>
    {editing ? <div className="min-h-0 min-w-0 flex-1"><PromptEditor key={editorKey} appendText={composeAppend} initial={editing} kind={kind} onDirty={onDirty} onViewSource={onViewSource} requestSave={requestSave} onSaved={afterSaved} onSaveFailed={() => { saveIntent.current = null; setPending(null); setRequestSave(0); }} onClose={closeEditor} /></div> : <>
    <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-gray-700 pb-3">
      <div className="mr-auto flex items-center gap-2"><Bookmark size={18} className="text-accent" /><h2 className="text-sm font-semibold">{t('promptLibrary.library')}</h2></div>
      <div className="app-top-segmented"><button aria-pressed={kind === 'prompt'} className={`app-top-segment ${kind === 'prompt' ? 'app-top-segment-active' : ''}`} onClick={() => resetKind('prompt')}><Bookmark size={14} />{t('promptLibrary.prompts')}</button><button aria-pressed={kind === 'block'} className={`app-top-segment ${kind === 'block' ? 'app-top-segment-active' : ''}`} onClick={() => resetKind('block')}><Blocks size={14} />{t('promptLibrary.blocks')}</button></div>
      <button className={buttonClass + ' !border-accent/40 !bg-accent/15 !text-gray-100'} onClick={create}><Plus size={15} />{t(kind === 'prompt' ? 'promptLibrary.newPrompt' : 'promptLibrary.newBlock')}</button>
      <div className="relative"><button className="app-top-icon-button" aria-label={t('promptLibrary.libraryTools')} aria-expanded={toolsMenu} onClick={() => setToolsMenu(!toolsMenu)}><MoreHorizontal size={18} /></button>{toolsMenu && <><button tabIndex={-1} className="fixed inset-0 z-20 cursor-default" aria-label={t('promptLibrary.closeLibraryTools')} onClick={() => setToolsMenu(false)} /><div className="absolute right-0 top-11 z-30 w-48 rounded-lg border border-gray-700 bg-gray-900 p-1 shadow-xl"><button className="block w-full rounded p-2 text-left text-xs hover:bg-gray-800 disabled:opacity-40" disabled={kind !== 'prompt' || !visible.length} onClick={() => { setToolsMenu(false); const candidates = visible.length > 1 ? visible.filter(p => p.id !== active?.id) : visible; open(candidates[Math.floor(Math.random() * candidates.length)]); }}>{t('promptLibrary.random')}</button><button className="block w-full rounded p-2 text-left text-xs hover:bg-gray-800" onClick={() => { setToolsMenu(false); setShowTransfer(true); }}>{t('promptLibrary.importExport')}</button></div></>}</div>
    </header>
    {savedFeedback && <div className="flex shrink-0 items-center gap-2 text-xs text-accent">
      <span role="status">{t(savedFeedback.key)}</span>
      {savedFeedback.hiddenItem && <button type="button" className={buttonClass} onClick={() => { if (savedFeedback.hiddenItem) locateSaved(savedFeedback.hiddenItem); }}>{t('promptLibrary.openNamed', { title: itemTitle(savedFeedback.hiddenItem) })}</button>}
    </div>}
    {canvasPrompt && <PromptCardDialog key={canvasPrompt.id} item={canvasPrompt} initialValues={canvasValues} destination onClose={() => setCanvasPrompt(null)} onPrepared={() => { setCanvasPrompt(null); onOpenCanvas?.(); }} />}
    {folderFeedback && <div className="flex shrink-0 items-center gap-2 text-xs text-accent">
      <span role="status">{t(folderFeedback.key)}</span>
      {folderFeedback.undo && <button type="button" className={buttonClass} onClick={folderFeedback.undo}>{t('settings.native.undo')}</button>}
    </div>}
    {copyStatus && <p role="status" className="text-xs text-accent">{translatePromptMessage(copyStatus, t)}</p>}
    {(error || actionError) && <div role="alert" className="shrink-0 rounded border border-red-500/40 p-2 text-sm text-red-400">{translatePromptMessage(actionError || error || '', t)}<button className={buttonClass + ' ml-2'} onClick={() => void loadLibrary()}>{t('promptLibrary.retry')}</button></div>}
    {selectionMode && <div className="shrink-0 space-y-2 rounded-xl border border-accent/25 bg-accent/5 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-2"><span className="mr-auto font-semibold">{t('promptLibrary.selectedCount', { count: selected.size })}</span><button className={buttonClass} onClick={() => setSelected(new Set(visible.map(p => p.id)))}>{t('promptLibrary.selectFiltered', { count: visible.length })}</button><button className={buttonClass} onClick={() => { setSelected(new Set()); setSelectionMode(false); }}>{t('promptLibrary.clearSelection')}</button></div>
      {selected.size > 0 && <div className="flex flex-wrap items-end gap-2"><div className="w-56"><PromptTagsInput label={t('promptLibrary.bulkTags')} tags={bulkTags} onChange={setBulkTags} suggestions={all.flatMap(i => i.editor?.tags || [])} /></div><button className={buttonClass} onClick={() => bulk({ addTags: bulkTags })}>{t('promptLibrary.addTags')}</button><button className={buttonClass} onClick={() => bulk({ removeTags: bulkTags })}>{t('promptLibrary.removeTags')}</button><button className={buttonClass} onClick={() => bulk({ favorite: true })}>{t('promptLibrary.favorite')}</button><button className={buttonClass} onClick={() => bulk({ favorite: false })}>{t('promptLibrary.unfavorite')}</button><PromptFolderPicker folders={folders} label={t('promptLibrary.moveSelectedFolder')} placeholder={t('promptLibrary.chooseFolder')} value="none" onChange={value => moveItemsToFolder([...selected], value)} /><button className={buttonClass} onClick={() => setShowTransfer(true)}>{t('promptLibrary.exportSelected')}</button>{kind === 'block' && <><input aria-label={t('promptLibrary.bulkCategory')} className={fieldClass + ' !w-32'} placeholder={t('promptLibrary.category')} value={bulkCategory} onChange={e => setBulkCategory(e.target.value)} /><button className={buttonClass} onClick={() => bulk({ category: bulkCategory })}>{t('promptLibrary.setCategory')}</button></>}</div>}
    </div>}
    <div className="relative flex min-h-0 min-w-0 flex-1 gap-3">
      {foldersOpen && <div className="absolute inset-y-0 left-0 z-20 flex min-h-0 max-w-[85%] shrink-0 border-r border-gray-700 bg-gray-950 min-[900px]:static"
        style={{ width: sidebarWidth }}>
        <div className="min-w-0 flex-1 space-y-3 overflow-y-auto pr-2">
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" className={buttonClass} onClick={() => setFoldersOpen(false)}>{t('promptLibrary.hideFolders')}</button>
            <button type="button" className={buttonClass} onClick={() => {
              browseFolder('all');
              setFilters({ ...emptyFilters, sort: 'saved', descending: true });
            }}>{t('promptLibrary.recent')}</button>
            {!showFilters && <button type="button" className={buttonClass} aria-pressed={filters.favorite}
              onClick={() => setBrowseFilters({ ...filters, favorite: !filters.favorite })}>{t('promptLibrary.favorites')}</button>}
          </div>
          <PromptFolders folders={folders} items={all} totalItems={[...prompts, ...blocks]} value={folderId} onChange={browseFolder} removing={removingFolder} onRemove={removeFolder}
            onMovePrompt={(id, destination) => moveItemsToFolder(selected.has(id) ? [...selected] : [id], destination)}
            onReorder={(id, anchorId, after) => { if (gate()) void run({ action: 'folder-reorder', id, anchorId, after }); }}
            onMutate={async command => {
              if (!gate()) return;
              const id = await mutate(command);
              setFolderFeedback({ key: 'promptLibrary.folderUpdated' });
              return id;
            }} />
          {showFilters && <PromptLibraryFiltersPanel all={all} kind={kind} filters={filters} onChange={setBrowseFilters} onClose={() => setShowFilters(false)} />}
        </div>
        <div role="separator" aria-orientation="vertical" tabIndex={0} aria-label={t('promptLibrary.resizeFolders')} aria-valuenow={sidebarWidth} aria-valuemin={180} aria-valuemax={360}
          className="hidden w-2 shrink-0 cursor-col-resize touch-none hover:bg-accent/25 focus-visible:bg-accent/25 min-[900px]:block"
          onPointerDown={event => { resizeStart.current = { x: event.clientX, width: sidebarWidth }; event.currentTarget.setPointerCapture(event.pointerId); }}
          onPointerMove={event => { const start = resizeStart.current; if (start) setSidebarWidth(Math.max(180, Math.min(360, start.width + event.clientX - start.x))); }}
          onLostPointerCapture={() => { resizeStart.current = undefined; }}
          onKeyDown={event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            setSidebarWidth(width => Math.max(180, Math.min(360, width + (event.key === 'ArrowRight' ? 16 : -16))));
          }} />
      </div>}
      <div className={`min-h-0 min-w-0 flex-1 ${active ? 'hidden lg:block' : ''}`}>
        {isLoading && !all.length ? <p>{t('promptLibrary.loadingSaved')}</p> : <PromptLibraryBrowser searchKind={kind} onNewItem={create} emptyFolder={folderId !== 'all' && !globalSearch && !scoped.length} folderControls={<>
          {!foldersOpen && <button type="button" className={buttonClass} onClick={() => setFoldersOpen(true)}>{t('promptLibrary.folders')}</button>}
          {breadcrumb.length > 0 && <nav aria-label={t('promptLibrary.browseFolder')} className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-xs">
            <button type="button" className="text-accent" aria-label={t('promptLibrary.browseFolder') + ' ' + t('promptLibrary.allFolders')} onClick={() => browseFolder('all')}>{t('promptLibrary.allFolders')}</button>
            {breadcrumb.map(folder => <React.Fragment key={folder.id}><span aria-hidden="true">/</span>{folder.id === folderId ? <span aria-current="location" className="truncate">{folder.name}</span> : <button type="button" className="text-accent" aria-label={t('promptLibrary.browseFolder') + ' ' + folder.name} onClick={() => browseFolder(folder.id)}>{folder.name}</button>}</React.Fragment>)}
          </nav>}
          {breadcrumb.length > 0 && <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={includeSubfolders} onChange={event => setIncludeSubfolders(event.target.checked)} />{t('modelLibrary.includeSubfolders')}</label>}
          {folderId !== 'all' && filters.query.trim() && <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={searchAllFolders} onChange={event => setSearchAllFolders(event.target.checked)} />{t('promptLibrary.searchAllFolders')}</label>}
        </>} grid={grid} onGridChange={setGrid} scrollOffset={scrollOffset.current} onScrollOffset={offset => { scrollOffset.current = offset; }}
          onEdit={item => change(() => { void editLatest(item.id, 'text' in item ? 'block' : 'prompt'); })} reveal={reveal} organizePrompts={canUseAdvancedPromptLibrary} allowManualSort={allowManualSort}
          onReorder={allowManualSort && filters.sort === 'manual' ? reorderPrompt : undefined} onAddToCanvas={item => change(() => { const latest = useSavedPromptStore.getState().prompts.find(prompt => prompt.id === item.id); if (!latest) { setActionError('promptLibrary.promptMissing'); return; } setCanvasValues({}); setCanvasPrompt(latest); })} onAddToCompose={addToCompose} all={all} visible={visible} filters={filters} onFilters={setBrowseFilters} selected={selected} selectionMode={selectionMode} onSelectionMode={() => { setSelectionMode(!selectionMode); setSelected(new Set()); }} activeId={active?.id} contextNodeActions={false} onFindImages={onFindImages ? findImages : undefined} onCopyItem={item => void copyItem(item)} onContextAction={(item, action) => {
          if (action === 'edit') change(() => { void editLatest(item.id, 'text' in item ? 'block' : 'prompt'); });
          else if (action === 'duplicate') change(() => { void run({ action: 'duplicate', kind, id: item.id }).then(result => { if (result.success) { setEditing(null); select(result.id || null); setShowDuplicates(false); dirty.current = false; } }); });
          else if (action === 'remove' && window.confirm(t('promptLibrary.deleteConfirm'))) void run({ action: 'remove', kind, id: item.id }).then(result => { if (result.success && selectedPromptId === item.id) select(null); });
        }} onOpen={open} onSelect={selectId} onFavorite={favorite} showFilters={showFilters} onToggleFilters={() => { setFoldersOpen(true); setShowFilters(!foldersOpen || !showFilters); }} />}
      </div>
      {active && <div aria-label={t('promptLibrary.selectedItem')} className="flex min-h-0 w-full min-w-0 flex-col gap-2 lg:w-[42%] lg:min-w-[340px] lg:max-w-xl"><PromptFolderPicker folders={folders} label={t('promptLibrary.moveItemFolder')} value={active.editor?.folderId || ''} onChange={value => moveItemsToFolder([active.id], value)} /><PromptDetails key={active.id} item={active} onAddToCanvas={(item, values) => change(() => { setCanvasValues(values); setCanvasPrompt(item); })} onPendingSave={operation => trackPendingSave(active.id, operation)} onSuggestionDraftChange={(name, dirty) => trackSuggestionDraft(active.id, name, dirty)} onEdit={startEdit} onClose={() => change(() => { select(null); setShowDuplicates(false); })} onFavorite={favorite} onDuplicate={duplicate} onRemove={remove} onDuplicates={() => setShowDuplicates(!showDuplicates)} onFindImages={onFindImages} onViewSource={onViewSource} />{showDuplicates && <PromptDuplicatesPanel item={active} items={all} onOpen={open} />}</div>}
    </div>
    </>}
    {pending && <UnsavedDialog saving={requestSave > 0} onSave={() => { saveIntent.current = pending; setRequestSave(n => n + 1); }} onDiscard={() => { const action = pending; setPending(null); saveIntent.current = null; clearDraft(); dirty.current = false; action(); }} onCancel={() => { setPending(null); saveIntent.current = null; }} />}
    {showTransfer && <PromptImportExportDialog snapshot={{ ...exportSnapshot, folders }} librarySnapshot={{ prompts, blocks, folders }} filteredSnapshot={selected.size ? { ...filteredSnapshot, folders } : undefined} scope={selected.size ? t('promptLibrary.selectedItems') : visible.length !== all.length ? t('promptLibrary.filteredItems') : t('promptLibrary.allViewItems')} onClose={() => setShowTransfer(false)} />}
  </section>;
}
