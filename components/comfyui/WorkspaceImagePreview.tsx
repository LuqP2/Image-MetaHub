import React, { useLayoutEffect, useRef, useState } from 'react';
import { ImageIcon, Pin, PinOff } from 'lucide-react';
import type { IndexedImage } from '../../types';
import useComparisonImageSource from '../../hooks/useComparisonImageSource';
import { useResolvedThumbnail } from '../../hooks/useResolvedThumbnail';
import { useTranslation } from '../../i18n/useTranslation';
import { isImageFileName } from '../../utils/mediaTypes.js';
import { workspaceCardClass } from './WorkspaceSearch';

interface WorkspaceImagePreviewProps {
  image: IndexedImage;
  prompt: string;
  directoryPath?: string;
  panel: HTMLElement;
  anchor: HTMLElement;
  pinned: boolean;
  pinButtonRef: React.RefObject<HTMLButtonElement>;
  onEnter: () => void;
  onLeave: () => void;
  onTogglePin: () => void;
  onCopy: () => void;
}

export default function WorkspaceImagePreview({
  image, prompt, directoryPath, panel, anchor, pinned, pinButtonRef, onEnter, onLeave, onTogglePin, onCopy,
}: WorkspaceImagePreviewProps) {
  const { t } = useTranslation();
  const card = useRef<HTMLDivElement>(null);
  const thumbnail = useResolvedThumbnail(image);
  const { imageUrl } = useComparisonImageSource(image, directoryPath ?? '', !isImageFileName(image.name) || !directoryPath && Boolean(window.electronAPI));
  const [failedImageUrl, setFailedImageUrl] = useState<string>();
  const src = imageUrl && imageUrl !== failedImageUrl ? imageUrl : thumbnail?.thumbnailUrl;

  useLayoutEffect(() => {
    const element = card.current;
    if (!element) return;
    const reposition = () => {
      const margin = 4;
      const panelRect = panel.getBoundingClientRect();
      const anchorRect = anchor.getBoundingClientRect();
      const height = element.offsetHeight;
      const below = anchorRect.bottom - panelRect.top;
      const above = anchorRect.top - panelRect.top - height;
      const top = below + height <= panelRect.height - margin ? below : above >= margin ? above : below;
      element.style.top = Math.max(margin, Math.min(top, panelRect.height - height - margin)) + 'px';
    };
    reposition();
    const observer = new ResizeObserver(reposition);
    observer.observe(panel);
    observer.observe(element);
    return () => observer.disconnect();
  }, [anchor, panel, pinned]);

  return (
    <div ref={card}
      data-workspace-image-preview
      role="group"
      aria-label={t('settings.shortcuts.preview')}
      className={workspaceCardClass + ' absolute inset-x-2 z-40 flex max-h-[calc(100%-8px)] flex-col overflow-y-auto bg-gray-900 p-2 shadow-xl'}
      onPointerEnter={onEnter} onPointerLeave={onLeave} onFocus={onEnter}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) onLeave();
      }}
    >
      <div className="relative flex min-h-12 shrink-0 items-center justify-center rounded bg-gray-950">
        {src && src !== failedImageUrl ? (
          <img src={src} alt={image.name} className="block max-h-52 w-full object-contain image-alpha-grid" draggable={false}
            onError={() => setFailedImageUrl(src)} />
        ) : <ImageIcon aria-hidden="true" className="h-5 w-5 text-gray-500" />}
        <button type="button" ref={pinButtonRef} aria-pressed={pinned}
          className="absolute right-1 top-1 rounded border border-gray-700 bg-gray-900 p-1 text-gray-100 hover:bg-gray-800 focus-visible:outline focus-visible:outline-accent"
          aria-label={t(pinned ? 'integrations.workspace.unpinPreview' : 'integrations.workspace.pinPreview')}
          onClick={onTogglePin}
        >{pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
      </div>
      {prompt && <div className="mt-2 shrink-0 text-xs text-gray-200">
        <p className={'whitespace-pre-wrap break-words ' + (pinned ? 'max-h-28 overflow-y-auto' : 'line-clamp-4')}>{prompt}</p>
        {pinned && <button type="button" className="mt-1 rounded px-1.5 py-1 text-gray-300 hover:bg-gray-800 focus-visible:outline focus-visible:outline-accent"
          onClick={onCopy}>{t('libraryGallery.copyPrompt')}</button>}
      </div>}
    </div>
  );
}
