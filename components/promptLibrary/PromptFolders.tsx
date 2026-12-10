import { useTranslation } from '../../i18n/useTranslation';
import { translatePromptMessage } from '../../i18n/promptMessages';
import React, { useState } from 'react';
import type { PromptFolder, PromptLibraryMutation } from '../../types';
import { compareFolderOrder } from '../../services/promptLibrary/core.mjs';
import { buttonClass, fieldClass } from './PromptVariables';
import { folderDragType, promptDragType } from './organizationDrag';

export default function PromptFolders({ folders, value, onChange, onMutate, onRemove, removing, onMovePrompt, onReorder }: {
  folders: PromptFolder[];
  value: string;
  onChange: (id: string) => void;
  onMutate: (command: PromptLibraryMutation) => Promise<unknown>;
  onRemove: (id: string) => void;
  removing: boolean;
  onMovePrompt?: (id: string, folderId: string) => void;
  onReorder?: (id: string, anchorId: string, after: boolean) => void;
}) {
  const { t } = useTranslation();
  const [operation, setOperation] = useState<{ kind: 'create' } | { kind: 'rename'; folderId: string } | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dropTarget, setDropTarget] = useState('');
  const current = folders.find(folder => folder.id === value);
  const ordered = [...folders].sort(compareFolderOrder);
  const tabs = [{ id: 'all', name: t('promptLibrary.allFolders') }, { id: 'none', name: t('promptLibrary.unfiled') }, ...ordered];
  return <nav aria-label={t('promptLibrary.folders')} className="flex min-w-0 shrink-0 flex-wrap items-center gap-2 text-xs">
    <div role="group" aria-label={t('promptLibrary.browseFolder')} className="scrollbar-thin flex w-full gap-1 overflow-x-auto pb-1">
      {tabs.map(({ id, name }, index) => {
        const movable = Boolean(onReorder && index >= 2);
        return <button key={id} type="button" aria-pressed={value === id} draggable={movable}
          aria-keyshortcuts={movable ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined}
          className={buttonClass + ' shrink-0 max-w-48 truncate ' + (dropTarget === id
            ? '!border-accent !bg-accent/20' : value === id ? '!border-accent/50 !bg-accent/15' : '')}
          title={name} onClick={() => { if (value !== id) onChange(id); }}
          onKeyDown={event => {
            if (!movable || !event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            const after = event.key === 'ArrowRight';
            const anchor = tabs[index + (after ? 1 : -1)];
            if (anchor && ordered.some(folder => folder.id === anchor.id)) onReorder?.(id, anchor.id, after);
          }}
          onDragStart={event => {
            event.dataTransfer.setData(folderDragType, id);
            event.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={event => {
            const types = event.dataTransfer.types;
            if (!(id !== 'all' && onMovePrompt && types.includes(promptDragType))
              && !(movable && types.includes(folderDragType))) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            setDropTarget(id);
          }}
          onDragLeave={() => setDropTarget('')}
          onDrop={event => {
            setDropTarget('');
            const promptId = event.dataTransfer.getData(promptDragType);
            const folderId = event.dataTransfer.getData(folderDragType);
            if (promptId && id !== 'all' && onMovePrompt) {
              event.preventDefault();
              onMovePrompt(promptId, id === 'none' ? '' : id);
            } else if (folderId && folderId !== id && movable) {
              event.preventDefault();
              const bounds = event.currentTarget.getBoundingClientRect();
              onReorder?.(folderId, id, event.clientX >= bounds.left + bounds.width / 2);
            }
          }}>{name}</button>;
      })}
    </div>
    <button className={buttonClass} onClick={() => { setOperation({ kind: 'create' }); setName(''); }}>{t('promptLibrary.newFolder')}</button>
    {current && <><button className={buttonClass} onClick={() => { setOperation({ kind: 'rename', folderId: current.id }); setName(current.name); }}>{t('promptLibrary.renameFolder')}</button><button className={buttonClass} disabled={busy || removing} onClick={() => { if (window.confirm(t('promptLibrary.deleteFolderConfirm'))) onRemove(current.id); }}>{t('promptLibrary.deleteFolder')}</button></>}
    {operation && <form className="flex items-center gap-2" onSubmit={async event => { event.preventDefault(); setError(''); setBusy(true); try { await onMutate(operation.kind === 'create' ? { action: 'folder-create', name } : { action: 'folder-rename', id: operation.folderId, name }); setOperation(null); } catch (cause) { setError(cause instanceof Error ? cause.message : 'promptLibrary.folderFailed'); } finally { setBusy(false); } }}><input autoFocus aria-label={t('promptLibrary.folderName')} maxLength={100} value={name} onChange={event => setName(event.target.value)} className={fieldClass} /><button disabled={busy || !name.trim()} className={buttonClass}>{t('promptLibrary.saveFolder')}</button><button type="button" className={buttonClass} onClick={() => setOperation(null)}>{t('promptLibrary.cancel')}</button></form>}
    {error && <p role="alert" className="text-red-400">{translatePromptMessage(error, t)}</p>}
  </nav>;
}
