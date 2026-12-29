import React, { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, ChevronDown } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { usePromptBookmark, type SavePromptOptions } from '../../hooks/useSavePrompt';
import { useSavedPromptStore } from '../../store/useSavedPromptStore';
import type { IndexedImage, SavedPrompt, SavedPromptSaveResult } from '../../types';
import SavePromptPopover from './SavePromptPopover';

export default function SavePromptButton({ image, positive, negative, options, onOpenLibrary, compact }: {
  image: IndexedImage;
  positive?: string;
  negative?: string;
  options: SavePromptOptions;
  onOpenLibrary?: (id: string) => void | Promise<void>;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { savedPrompt, isBookmarkPending, saveBookmark } = usePromptBookmark(positive, negative);
  const loadLibrary = useSavedPromptStore(state => state.loadLibrary);
  const anchor = useRef<HTMLButtonElement>(null);
  const [popover, setPopover] = useState<{ prompt: SavedPrompt; status?: SavedPromptSaveResult['status'] }>();
  const [failed, setFailed] = useState(false);
  const [feedback, setFeedback] = useState<'removed' | 'updated'>();

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(undefined), 4000);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  const activate = async () => {
    setFailed(false);
    setFeedback(undefined);
    if (savedPrompt) {
      setPopover({ prompt: savedPrompt });
      void loadLibrary();
      return;
    }
    try {
      const result = await saveBookmark(image, options);
      if (!result) return;
      setPopover({ prompt: result.prompt, status: result.status });
      void loadLibrary();
    } catch {
      setFailed(true);
    }
  };

  if (!positive?.trim() && !negative?.trim()) return null;
  const label = t(isBookmarkPending ? 'promptLibrary.saving' : savedPrompt ? 'promptLibrary.saved' : 'imageViewer.preview.savePrompt');
  return (
    <div className="min-w-0">
      <button ref={anchor} type="button" className="inline-flex min-h-7 items-center gap-1 rounded px-1.5 text-xs font-medium text-accent hover:bg-accent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
        title={label} aria-label={label} aria-haspopup="dialog" aria-expanded={Boolean(popover)}
        disabled={isBookmarkPending || options.shadowReady === false} onClick={() => void activate()}>
        {savedPrompt ? <Check size={14} /> : <Bookmark size={14} />}
        <span className={compact && !savedPrompt ? 'sr-only' : undefined}>{label}</span>
        {savedPrompt && <ChevronDown size={12} />}
      </button>
      {failed && <div role="alert" className="text-xs text-red-300">
        {t('promptLibrary.saveFailed')}{' '}
        <button type="button" className="underline" disabled={options.shadowReady === false} onClick={() => void activate()}>{t('promptLibrary.retry')}</button>
      </div>}
      {feedback && <p role="status" className="text-xs">{t(feedback === 'removed' ? 'imageViewer.preview.promptRemoved' : 'promptLibrary.updated')}</p>}
      {popover && anchor.current && <SavePromptPopover anchor={anchor.current} {...popover}
        onClose={() => setPopover(undefined)} onOpenLibrary={onOpenLibrary}
        onUpdated={() => setFeedback('updated')}
        onRemoved={() => { setPopover(undefined); setFeedback('removed'); }} />}
    </div>
  );
}
