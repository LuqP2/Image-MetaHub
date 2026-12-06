import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, FilePlus2, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import { useTranslation } from '../i18n/useTranslation';

interface ImageNotesProps {
  originalNotes?: string;
  notesOverride?: string;
  isLoading: boolean;
  showOriginal: boolean;
  actionsHost: HTMLDivElement | null;
  onSave: (notes: string | undefined) => Promise<unknown>;
  onCopy: (notes: string) => void;
}

const buttonClass = 'rounded p-1 text-gray-400 hover:bg-gray-800 hover:text-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-50';
const toolbarButtonClass = `${buttonClass} inline-flex h-7 w-6 shrink-0 items-center justify-center`;

export default function ImageNotes({ originalNotes, notesOverride, isLoading, showOriginal, actionsHost, onSave, onCopy }: ImageNotesProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [hasError, setHasError] = useState(false);
  const notes = showOriginal ? originalNotes : notesOverride ?? originalNotes;
  const isEditing = draft !== null && !showOriginal;
  const canRestore = Boolean(originalNotes) && notesOverride !== undefined && notesOverride !== originalNotes;
  const disabled = isSaving || isLoading;
  const heading = t('comparison.notes');
  const addLabel = t('imageViewer.notes.add');
  const editLabel = t('imageViewer.notes.edit');
  const deleteLabel = t('imageViewer.notes.delete');
  const restoreLabel = t('imageViewer.notes.restore');
  const copyLabel = t('comparison.copy', { label: heading });
  const saveLabel = t('imageViewer.editor.save');
  const cancelLabel = t('batchExport.cancel');
  const error = hasError && <p role="alert" className="mt-2 text-xs text-red-400">{t('metadataEditor.saveFailed')}</p>;

  const startEditing = () => {
    setDraft(notes ?? '');
    setHasError(false);
  };

  const closeEditor = () => {
    setDraft(null);
    setHasError(false);
  };

  const save = async (value: string | undefined) => {
    setIsSaving(true);
    setHasError(false);
    try {
      await onSave(value);
      setDraft(null);
    } catch {
      setHasError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (disabled || draft === null) return;
    const value = draft.trim() ? draft : '';
    if (value === (notes ?? '')) {
      closeEditor();
      return;
    }
    void save(value === (originalNotes ?? '') ? undefined : value);
  };

  if (!notes && !isEditing) {
    return (
      <>
        {!showOriginal && actionsHost && createPortal(
          <div className="flex shrink-0 items-center gap-0.5">
            <button type="button" title={addLabel} aria-label={addLabel} disabled={disabled} className={toolbarButtonClass} onClick={startEditing}>
              <FilePlus2 size={16} />
            </button>
            {canRestore && (
              <button type="button" title={restoreLabel} aria-label={restoreLabel} disabled={disabled} className={toolbarButtonClass} onClick={() => void save(undefined)}>
                <RotateCcw size={16} />
              </button>
            )}
          </div>,
          actionsHost,
        )}
        {error}
      </>
    );
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => {
        if (!isEditing || event.key !== 'Escape') return;
        event.stopPropagation();
        if (!isSaving) closeEditor();
      }}
      className="rounded-md border border-gray-700/50 bg-gray-900/50 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400">{heading}</h4>
        <div className="flex shrink-0 items-center gap-0.5">
          {isEditing ? (
            <>
              <button type="submit" title={saveLabel} aria-label={saveLabel} disabled={disabled} className={buttonClass}>
                <Check size={14} />
              </button>
              <button type="button" title={cancelLabel} aria-label={cancelLabel} disabled={isSaving} className={buttonClass} onClick={closeEditor}>
                <X size={14} />
              </button>
            </>
          ) : (
            <>
              {!showOriginal && (
                <>
                  <button type="button" title={editLabel} aria-label={editLabel} disabled={disabled} className={buttonClass} onClick={startEditing}>
                    <Pencil size={14} />
                  </button>
                  {notes && (
                    <button type="button" title={deleteLabel} aria-label={deleteLabel} disabled={disabled} className={`${buttonClass} hover:text-red-400`} onClick={() => void save(originalNotes ? '' : undefined)}>
                      <Trash2 size={14} />
                    </button>
                  )}
                  {canRestore && (
                    <button type="button" title={restoreLabel} aria-label={restoreLabel} disabled={disabled} className={buttonClass} onClick={() => void save(undefined)}>
                      <RotateCcw size={14} />
                    </button>
                  )}
                </>
              )}
              {notes && (
                <button type="button" title={copyLabel} aria-label={copyLabel} className={buttonClass} onClick={() => onCopy(notes)}>
                  <Copy size={14} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {isEditing ? (
        <textarea
          aria-label={heading}
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={isSaving}
          rows={4}
          className="mt-2 w-full resize-y rounded border border-gray-700 bg-gray-950/50 p-2 font-mono text-sm text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        />
      ) : notes && (
        <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-sm text-gray-200">{notes}</pre>
      )}
      {error}
    </form>
  );
}
