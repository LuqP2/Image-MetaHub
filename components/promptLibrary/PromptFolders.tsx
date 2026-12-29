import { useTranslation } from '../../i18n/useTranslation';
import { translatePromptMessage } from '../../i18n/promptMessages';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePromptDialogFocus } from '../../hooks/usePromptDialogFocus';
import { ChevronDown, ChevronRight, Folder, FolderPlus } from 'lucide-react';
import type { PromptFolder, PromptLibraryItem, PromptLibraryMutation } from '../../types';
import { compareFolderOrder } from '../../services/promptLibrary/core.mjs';
import { folderAndDescendants, folderPath, groupFolders } from '../../services/promptLibrary/folderTree.mjs';
import PromptFolderPicker from './PromptFolderPicker';
import { buttonClass, fieldClass } from './PromptVariables';
import { folderDragType, promptDragType } from './organizationDrag';

const expandedKey = 'image-metahub-prompt-folders-expanded';
type Operation = { kind: 'create'; parentId?: string } | { kind: 'rename' | 'move'; folderId: string };
type DropPosition = 'before' | 'after' | 'inside';

export default function PromptFolders({ folders, items = [], totalItems = items, value, onChange, onMutate, onRemove, removing, onMovePrompt, onReorder }: {
  folders: PromptFolder[];
  items?: PromptLibraryItem[];
  totalItems?: PromptLibraryItem[];
  value: string;
  onChange: (id: string) => void;
  onMutate: (command: PromptLibraryMutation) => Promise<unknown>;
  onRemove: (id: string) => void;
  removing: boolean;
  onMovePrompt?: (id: string, folderId: string) => void;
  onReorder?: (id: string, anchorId: string, after: boolean) => void;
}) {
  const { t } = useTranslation();
  const [operation, setOperation] = useState<Operation | null>(null);
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [context, setContext] = useState<{ folder: PromptFolder; x: number; y: number }>();
  const dragging = useRef('');
  const nav = useRef<HTMLElement>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; position: DropPosition }>();
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(expandedKey) ?? '[]');
      return new Set(Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : []);
    } catch { return new Set(); }
  });
  const byId = useMemo(() => new Map(folders.map(folder => [folder.id, folder])), [folders]);
  const children = useMemo(() => groupFolders([...folders].sort(compareFolderOrder)), [folders]);
  const current = byId.get(value);
  const counts = useMemo(() => {
    const direct = new Map<string, number>();
    for (const item of items) {
      const id = item.editor?.folderId || '';
      direct.set(id, (direct.get(id) ?? 0) + 1);
    }
    const totals = new Map([['all', items.length], ['none', direct.get('') ?? 0]]);
    for (const [id, count] of direct) {
      for (const folder of folderPath(byId, id)) totals.set(folder.id, (totals.get(folder.id) ?? 0) + count);
    }
    return totals;
  }, [items, byId]);

  useEffect(() => {
    try { localStorage.setItem(expandedKey, JSON.stringify([...expanded])); } catch { /* Storage can be unavailable. */ }
  }, [expanded]);
  useEffect(() => {
    const ancestors = folderPath(byId, value).slice(0, -1);
    if (!ancestors.length) return;
    setExpanded(previous => ancestors.every(folder => previous.has(folder.id))
      ? previous : new Set([...previous, ...ancestors.map(folder => folder.id)]));
  }, [byId, value]);

  const toggle = (id: string) => setExpanded(previous => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const expand = (id?: string) => {
    if (id) setExpanded(previous => previous.has(id) ? previous : new Set([...previous, id]));
  };
  const start = (next: Operation, initialName = '') => {
    if (busy) return;
    setError('');
    setOperation(next);
    setName(initialName);
    setDestination(next.kind === 'move' ? byId.get(next.folderId)?.parentId ?? '' : '');
  };
  const end = (focusId?: string) => {
    setOperation(null);
    if (focusId) window.requestAnimationFrame(() => {
      Array.from(nav.current?.querySelectorAll<HTMLButtonElement>('[data-folder-id]') ?? [])
        .find(button => button.dataset.folderId === focusId)?.focus();
    });
  };
  const mutate = async (command: PromptLibraryMutation) => {
    setBusy(true);
    setError('');
    try {
      await onMutate(command);
      if (command.action === 'folder-create' || command.action === 'folder-move') expand(command.parentId);
      end(command.action === 'folder-rename' ? command.id : undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'promptLibrary.folderFailed');
    } finally {
      setBusy(false);
    }
  };
  const dropPosition = (event: React.DragEvent, id: string, source: string): DropPosition => {
    if (!source || !byId.has(id) || byId.get(source)?.parentId !== byId.get(id)?.parentId) return 'inside';
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientY - bounds.top) / bounds.height;
    return ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside';
  };
  const canDropFolder = (source: string, id: string, position: DropPosition) =>
    !!byId.get(source) && source !== id && (id === 'all' || (byId.has(id) && (
      position !== 'inside' ? Boolean(onReorder) : !folderPath(byId, id).some(folder => folder.id === source)
    )));
  const row = (id: string, name: string, depth = 0, folder?: PromptFolder) => {
    const hasChildren = Boolean(children.get(id)?.length);
    const isExpanded = expanded.has(id);
    const target = dropTarget?.id === id ? dropTarget.position : undefined;
    return <div key={id} className="flex min-w-0 items-center gap-1" style={{ paddingInlineStart: Math.min(depth, 10) * 12 }}>
      {hasChildren ? <button type="button" aria-expanded={isExpanded} aria-label={(t(isExpanded ? 'fileOperations.collapseFolder' : 'fileOperations.expandFolder') + ' ' + name)}
        className="app-top-icon-button !h-7 !w-6 !p-0" onClick={() => toggle(id)}>
        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      </button> : folder && <span className="w-6 shrink-0" />}
      <button type="button" data-folder-id={id} aria-pressed={value === id} title={name} draggable={Boolean(folder && onReorder)}
        className={buttonClass + ' min-w-0 flex-1 justify-start !gap-1 !px-2 ' + (
          target === 'before' ? '!border-t-accent' : target === 'after' ? '!border-b-accent' : target === 'inside' || value === id ? '!border-accent/60 !bg-accent/15' : '')}
        onClick={() => { if (value !== id) onChange(id); }}
        onContextMenu={event => { if (folder) { event.preventDefault(); setContext({ folder, x: event.clientX, y: event.clientY }); } }}
        onKeyDown={event => {
          if (!folder) return;
          if (event.key === 'F2') { event.preventDefault(); start({ kind: 'rename', folderId: id }, name); return; }
          if (!event.altKey) {
            if (hasChildren && event.key === 'ArrowRight' && !isExpanded) { event.preventDefault(); expand(id); }
            if (hasChildren && event.key === 'ArrowLeft' && isExpanded) { event.preventDefault(); toggle(id); }
            return;
          }
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          const after = event.key === 'ArrowRight' || event.key === 'ArrowDown';
          const siblings = children.get(folder.parentId ?? '') ?? [];
          const anchor = siblings[siblings.findIndex(entry => entry.id === id) + (after ? 1 : -1)];
          if (anchor) onReorder?.(id, anchor.id, after);
        }}
        onDragStart={event => {
          if (!folder) return;
          dragging.current = id;
          event.dataTransfer.setData(folderDragType, id);
          event.dataTransfer.effectAllowed = 'move';
        }}
        onDragEnd={() => { dragging.current = ''; setDropTarget(undefined); }}
        onDragOver={event => {
          const position = dropPosition(event, id, dragging.current);
          const types = event.dataTransfer.types;
          if (!(id !== 'all' && onMovePrompt && types.includes(promptDragType))
            && !(types.includes(folderDragType) && canDropFolder(dragging.current, id, position))) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setDropTarget({ id, position });
        }}
        onDragLeave={() => setDropTarget(undefined)}
        onDrop={event => {
          setDropTarget(undefined);
          const itemId = event.dataTransfer.getData(promptDragType);
          if (itemId && id !== 'all' && onMovePrompt) {
            event.preventDefault();
            onMovePrompt(itemId, id === 'none' ? '' : id);
            return;
          }
          const source = event.dataTransfer.getData(folderDragType);
          const position = dropPosition(event, id, source);
          if (!canDropFolder(source, id, position)) return;
          event.preventDefault();
          if (position === 'inside') void mutate({ action: 'folder-move', id: source, ...(id === 'all' ? {} : { parentId: id }) });
          else onReorder?.(source, id, position === 'after');
        }}>
        {folder && <Folder size={14} className="shrink-0" />}
        <span className="min-w-0 flex-1 truncate text-left">{name}</span>
        <span aria-hidden="true" className="shrink-0 tabular-nums text-gray-400">{counts.get(id) ?? 0}</span>
      </button>
    </div>;
  };
  const rows: React.ReactNode[] = [];
  const stack = [...(children.get('') ?? [])].reverse().map(folder => ({ folder, depth: 0 }));
  while (stack.length) {
    const { folder, depth } = stack.pop()!;
    rows.push(row(folder.id, folder.name, depth, folder));
    if (expanded.has(folder.id)) {
      for (const child of [...(children.get(folder.id) ?? [])].reverse()) stack.push({ folder: child, depth: depth + 1 });
    }
  }
  const moveFolder = operation?.kind === 'move' ? byId.get(operation.folderId) : undefined;
  const blockedDestinations = moveFolder ? folderAndDescendants(children, moveFolder.id) : null;
  const removeFolder = (folder: PromptFolder) => {
    if (children.get(folder.id)?.length) { setError('promptLibrary.folderHasChildren'); return; }
    const count = totalItems.filter(item => item.editor?.folderId === folder.id).length;
    const message = t('promptLibrary.deleteFolderConfirm') + (count ? '\n' + t('promptLibrary.itemCount', { count }) : '');
    if (window.confirm(message)) onRemove(folder.id);
  };
  const folderActions = (folder: PromptFolder, inMenu = false) => {
    const action = (label: string, callback: () => void, disabled = false) => (
      <button type="button" role={inMenu ? 'menuitem' : undefined} className={buttonClass} disabled={disabled}
        onClick={() => { setContext(undefined); callback(); }}>{label}</button>
    );
    return <>
      {action(t('promptLibrary.newSubfolder'), () => start({ kind: 'create', parentId: folder.id }))}
      {action(t('promptLibrary.renameFolder'), () => start({ kind: 'rename', folderId: folder.id }, folder.name))}
      {action(t('promptLibrary.moveFolderTo'), () => start({ kind: 'move', folderId: folder.id }))}
      {action(t('promptLibrary.deleteFolder'), () => removeFolder(folder), busy || removing)}
    </>;
  };

  return <nav ref={nav} aria-label={t('promptLibrary.folders')} className="min-w-0 space-y-2 text-xs">
    <div role="group" aria-label={t('promptLibrary.browseFolder')} className="space-y-1">
      {row('all', t('promptLibrary.allFolders'))}
      {row('none', t('promptLibrary.unfiled'))}
      {rows}
    </div>
    <div className="flex flex-wrap gap-1">
      <button type="button" className={buttonClass} onClick={() => start({ kind: 'create' })}><FolderPlus size={14} />{t('promptLibrary.newFolder')}</button>
      {current && folderActions(current)}
    </div>
    {context && <FolderActionsMenu x={context.x} y={context.y} label={context.folder.name}
      onClose={() => setContext(undefined)}>{folderActions(context.folder, true)}</FolderActionsMenu>}
    {operation && <form className="space-y-2" onKeyDown={event => {
      if (event.key === 'Escape' && !busy) { event.stopPropagation(); end(operation.kind === 'create' ? operation.parentId : operation.folderId); }
    }} onSubmit={event => {
      event.preventDefault();
      if (operation.kind === 'create') void mutate({ action: 'folder-create', name, ...(operation.parentId ? { parentId: operation.parentId } : {}) });
      else if (operation.kind === 'rename') void mutate({ action: 'folder-rename', id: operation.folderId, name });
      else void mutate({ action: 'folder-move', id: operation.folderId, ...(destination ? { parentId: destination } : {}) });
    }}>
      {operation.kind === 'move'
        ? <PromptFolderPicker folders={folders.filter(folder => !blockedDestinations?.has(folder.id))} value={destination} onChange={setDestination} rootLabel={t('promptLibrary.folderRoot')} label={t('promptLibrary.moveFolderTo')} disabled={busy} />
        : <input autoFocus aria-label={t('promptLibrary.folderName')} maxLength={100} value={name} onChange={event => setName(event.target.value)} className={fieldClass} />}
      <div className="flex flex-wrap gap-1">
        <button disabled={busy || (operation.kind === 'move' ? !moveFolder || destination === (moveFolder.parentId ?? '') : !name.trim())} className={buttonClass}>{t('promptLibrary.saveFolder')}</button>
        <button type="button" className={buttonClass} disabled={busy} onClick={() => end(operation.kind === 'create' ? operation.parentId : operation.folderId)}>{t('promptLibrary.cancel')}</button>
      </div>
    </form>}
    {error && <p role="alert" className="text-red-400">{translatePromptMessage(error, t)}</p>}
  </nav>;
}

function FolderActionsMenu({ x, y, label, onClose, children }: {
  x: number; y: number; label: string; onClose: () => void; children: React.ReactNode;
}) {
  const ref = usePromptDialogFocus(onClose);
  return createPortal(<div className="fixed inset-0 z-[11000]" onClick={event => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section ref={ref} role="menu" aria-label={label} className="fixed flex w-44 flex-col gap-1 rounded-lg border border-gray-700 bg-gray-900 p-2 shadow-xl"
      style={{ left: Math.max(8, Math.min(x, window.innerWidth - 184)), top: Math.max(8, Math.min(y, window.innerHeight - 180)) }}>
      {children}
    </section>
  </div>, document.body);
}
