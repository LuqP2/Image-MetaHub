import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { useFeatureAccess } from '../../hooks/useFeatureAccess';
import { usePromptDialogFocus } from '../../hooks/usePromptDialogFocus';
import hotkeyManager from '../../services/hotkeyManager';
import { normalizeEditor } from '../../services/promptLibrary/core.mjs';
import { useSavedPromptStore } from '../../store/useSavedPromptStore';
import type { SavedPrompt } from '../../types';
import PromptFolderPicker from './PromptFolderPicker';
import PromptTagsInput from './PromptTagsInput';
import { buttonClass, fieldClass } from './PromptVariables';

type Failure = 'update' | 'conflict' | 'folder' | 'remove' | 'open';

export default function SavePromptPopover({ anchor, prompt, status, onClose, onOpenLibrary, onRemoved, onUpdated }: {
  anchor: HTMLButtonElement;
  prompt: SavedPrompt;
  status?: 'saved' | 'already-saved';
  onClose: () => void;
  onOpenLibrary?: (id: string) => void | Promise<void>;
  onRemoved: () => void;
  onUpdated: () => void;
}) {
  const { t } = useTranslation();
  const labelId = useId();
  const { canUseAdvancedPromptLibrary } = useFeatureAccess();
  const folders = useSavedPromptStore(state => state.folders);
  const prompts = useSavedPromptStore(state => state.prompts);
  const blocks = useSavedPromptStore(state => state.blocks);
  const initial = normalizeEditor(prompt.editor);
  const [title, setTitle] = useState(() => initial.title || [prompt.positivePrompt, prompt.negativePrompt].flatMap(text => text.split('\n')).find(line => line.trim())?.trim().slice(0, 80) || '');
  const [folderId, setFolderId] = useState(initial.folderId || '');
  const [tags, setTags] = useState(initial.tags);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const panel = usePromptDialogFocus(onClose, busy);
  const suggestions = [...prompts, ...blocks].flatMap(item => item.editor?.tags || []);

  useLayoutEffect(() => {
    mounted.current = true;
    hotkeyManager.pauseHotkeys();
    const position = () => {
      const node = panel.current;
      if (!node) return;
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 16);
      const below = window.innerHeight - rect.bottom - 12;
      const above = rect.top - 12;
      const placeAbove = below < 320 && above > below;
      node.style.width = width + 'px';
      node.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + 'px';
      node.style.maxHeight = Math.max(0, placeAbove ? above : below) + 'px';
      node.style.top = placeAbove ? 'auto' : Math.max(8, rect.bottom + 4) + 'px';
      node.style.bottom = placeAbove ? window.innerHeight - rect.top + 4 + 'px' : 'auto';
    };
    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      mounted.current = false;
      hotkeyManager.resumeHotkeys();
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [anchor, panel]);

  const run = async (action: Failure, operation: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFailure(undefined);
    try {
      await operation();
    } catch {
      if (mounted.current) setFailure(action);
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const finish = (openLibrary = false) => run('update', async () => {
    const state = useSavedPromptStore.getState();
    const latest = state.prompts.find(item => item.id === prompt.id);
    if (!latest) throw new Error('Missing saved prompt');
    const editor = normalizeEditor(latest.editor);
    const patch = { title: title.trim(), folderId: folderId || undefined, tags };
    const tagsChanged = (left: string[], right: string[]) => JSON.stringify(left) !== JSON.stringify(right);
    const changed = patch.title !== editor.title || patch.folderId !== editor.folderId || tagsChanged(tags, editor.tags);
    if (changed) {
      if (initial.title !== editor.title || initial.folderId !== editor.folderId || tagsChanged(initial.tags, editor.tags)) {
        setFailure('conflict');
        return;
      }
      await state.mutate({
        action: 'update', kind: 'prompt',
        item: { ...latest, editor: { ...editor, ...patch } },
        expectedRevision: latest.revision || 1,
      });
    }
    if (!mounted.current) return;
    if (openLibrary && onOpenLibrary) {
      try {
        await onOpenLibrary(prompt.id);
      } catch {
        if (mounted.current) setFailure('open');
        return;
      }
    }
    if (mounted.current) {
      if (changed) onUpdated();
      onClose();
    }
  });

  const createFolder = () => run('folder', async () => {
    if (!canUseAdvancedPromptLibrary || !folderName?.trim()) return;
    const id = await useSavedPromptStore.getState().mutate({ action: 'folder-create', name: folderName, ...(folderId ? { parentId: folderId } : {}) });
    if (!id) throw new Error('Missing created folder');
    setFolderId(id);
    setFolderName(null);
  });

  const remove = () => run('remove', async () => {
    await useSavedPromptStore.getState().remove(prompt.id);
    if (mounted.current) onRemoved();
  });

  const errors = {
    update: 'promptLibrary.quickUpdateFailed',
    conflict: 'promptLibrary.revisionChanged',
    folder: 'promptLibrary.folderFailed',
    remove: 'promptLibrary.quickRemoveFailed',
    open: 'promptLibrary.quickOpenFailed',
  } as const;

  return createPortal(
    <div className="fixed inset-0 z-[10900]" onPointerDown={event => event.stopPropagation()} onClick={event => {
      event.stopPropagation();
      if (event.target === event.currentTarget) void finish();
    }}>
      <section ref={panel} role="dialog" aria-modal="true" aria-labelledby={labelId}
        className="fixed space-y-3 overflow-y-auto rounded-lg border border-gray-600 bg-gray-900 p-3 text-gray-100 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <h2 id={labelId} className="text-sm font-semibold" role={status ? 'status' : undefined}>
            {t(status === 'saved' ? 'imageViewer.preview.promptSaved' : status === 'already-saved' ? 'imageViewer.preview.promptAlreadySaved' : 'promptLibrary.saved')}
          </h2>
          <button type="button" className={buttonClass} aria-label={t('promptLibrary.close')} disabled={busy} onClick={onClose}><X size={14} /></button>
        </div>
        <label className="block text-xs">
          {t('promptLibrary.title')}
          <input className={fieldClass} value={title} disabled={busy} onChange={event => setTitle(event.target.value)} />
        </label>
        <PromptFolderPicker folders={folders} value={folderId} onChange={setFolderId} disabled={busy} />
        {canUseAdvancedPromptLibrary && (folderName === null ? (
          <button type="button" className={buttonClass} disabled={busy} onClick={() => setFolderName('')}>{t(folderId ? 'promptLibrary.newSubfolder' : 'promptLibrary.newFolder')}</button>
        ) : (
          <div className="space-y-1">
            <input className={fieldClass} aria-label={t('promptLibrary.folderName')} value={folderName} maxLength={100} disabled={busy}
              onChange={event => setFolderName(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void createFolder(); } }} />
            <button type="button" className={buttonClass} disabled={busy || !folderName.trim()} onClick={() => void createFolder()}>{t('promptLibrary.saveFolder')}</button>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => { setFolderName(null); if (failure === 'folder') setFailure(undefined); }}>{t('promptLibrary.cancel')}</button>
          </div>
        ))}
        <PromptTagsInput inlineSuggestions tags={tags} suggestions={suggestions} onChange={setTags} disabled={busy} />
        {failure && <p role="alert" className="text-xs text-red-300">{t(errors[failure])}</p>}
        <div className="flex flex-wrap justify-between gap-2 border-t border-gray-700 pt-2">
          {onOpenLibrary && <button type="button" className={buttonClass} disabled={busy} onClick={() => void finish(true)}>{t('promptLibrary.quickOpen')}</button>}
          <button type="button" className={buttonClass} disabled={busy} onClick={() => void finish()}>
            {t(busy ? 'promptLibrary.saving' : failure === 'update' ? 'promptLibrary.retry' : 'promptLibrary.quickDone')}
          </button>
        </div>
        {status !== 'saved' && (confirmRemove ? (
          <div className="space-y-1 border-t border-gray-700 pt-2">
            <p className="text-xs">{t('promptLibrary.removeConfirm')}</p>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => void remove()}>{t('promptLibrary.remove')}</button>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => { setConfirmRemove(false); setFailure(undefined); }}>{t('promptLibrary.cancel')}</button>
          </div>
        ) : (
          <button type="button" className={buttonClass + ' text-red-300'} disabled={busy} onClick={() => setConfirmRemove(true)}>{t('imageViewer.preview.removePrompt')}</button>
        ))}
      </section>
    </div>, document.body,
  );
}
