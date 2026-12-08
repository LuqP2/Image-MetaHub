import React, { useLayoutEffect, useRef, useState } from 'react';
import { ImageIcon, Pin, PinOff } from 'lucide-react';
import type { IndexedImage } from '../../types';
import useComparisonImageSource from '../../hooks/useComparisonImageSource';
import { useResolvedThumbnail } from '../../hooks/useResolvedThumbnail';
import { useTranslation } from '../../i18n/useTranslation';
import { isImageFileName } from '../../utils/mediaTypes.js';
import { workspaceCardClass } from './WorkspaceSearch';

export type PreviewPointer = Pick<PointerEvent, 'clientX' | 'clientY'>;

interface WorkspaceImagePreviewProps {
  image: IndexedImage;
  prompt: string;
  directoryPath?: string;
  panel: HTMLElement;
  anchor: HTMLElement;
  pointer: React.MutableRefObject<PreviewPointer> | undefined;
  pinned: boolean;
  pinButtonRef: React.RefObject<HTMLButtonElement>;
  onEnter: () => void;
  onLeave: () => void;
  onTogglePin: () => void;
  onCopy: () => void;
}

export default function WorkspaceImagePreview({
  image, prompt, directoryPath, panel, anchor, pointer, pinned, pinButtonRef, onEnter, onLeave, onTogglePin, onCopy,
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
      const gap = 12;
      const panelRect = panel.getBoundingClientRect();
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      const target = pointer
        ? { left: pointer.current.clientX, right: pointer.current.clientX + gap, top: pointer.current.clientY - gap, bottom: pointer.current.clientY + gap }
        : anchor.getBoundingClientRect();
      const right = target.right - panelRect.left;
      const left = pointer && right + width > panelRect.width - margin
        ? target.left - panelRect.left - gap - width
        : (pointer ? right : target.left - panelRect.left);
      const below = target.bottom - panelRect.top;
      const above = target.top - panelRect.top - height;
      const top = below + height <= panelRect.height - margin ? below : above >= margin ? above : below;
      element.style.left = Math.max(margin, Math.min(left, panelRect.width - width - margin)) + 'px';
      element.style.top = Math.max(margin, Math.min(top, panelRect.height - height - margin)) + 'px';
    };
    const followPointer = (event: PointerEvent) => {
      if (!pointer || event.pointerType === 'touch') return;
      pointer.current = { clientX: event.clientX, clientY: event.clientY };
      reposition();
    };
    reposition();
    const observer = new ResizeObserver(reposition);
    observer.observe(panel);
    observer.observe(element);
    if (pointer) anchor.addEventListener('pointermove', followPointer);
    return () => {
      observer.disconnect();
      anchor.removeEventListener('pointermove', followPointer);
    };
  }, [anchor, panel, pointer]);

  return (
    <div ref={card}
      data-workspace-image-preview
      role="group"
      aria-label={t('settings.shortcuts.preview')}
      className={workspaceCardClass + ' absolute z-40 w-max max-w-[calc(100%-8px)] max-h-[calc(100%-8px)] bg-gray-900 shadow-xl' +
        (pointer ? ' pointer-events-none overflow-hidden' : ' overflow-x-hidden overflow-y-auto')}
      onPointerEnter={onEnter} onPointerLeave={onLeave} onFocus={onEnter}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) onLeave();
      }}
    >
      <div className="relative bg-gray-950">
        {src && src !== failedImageUrl ? (
          <img src={src} alt={image.name} className="block h-auto w-auto max-h-52 max-w-full" draggable={false}
            onError={() => setFailedImageUrl(src)} />
        ) : <div className="flex h-12 w-16 items-center justify-center">
          <ImageIcon aria-hidden="true" className="h-5 w-5 text-gray-500" />
        </div>}
        {!pointer && <button type="button" ref={pinButtonRef} aria-pressed={pinned}
          className="absolute right-1 top-1 rounded border border-gray-700 bg-gray-900 p-1 text-gray-100 hover:bg-gray-800 focus-visible:outline focus-visible:outline-accent"
          aria-label={t(pinned ? 'integrations.workspace.unpinPreview' : 'integrations.workspace.pinPreview')}
          onClick={onTogglePin}
        >{pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>}
      </div>
      {prompt && <div className="w-0 min-w-full p-2 text-xs text-gray-200">
        <p className={'whitespace-pre-wrap break-words ' + (pinned ? 'max-h-28 overflow-y-auto' : 'line-clamp-4')}>{prompt}</p>
        {pinned && <button type="button" className="mt-1 rounded px-1.5 py-1 text-gray-300 hover:bg-gray-800 focus-visible:outline focus-visible:outline-accent"
          onClick={onCopy}>{t('libraryGallery.copyPrompt')}</button>}
      </div>}
    </div>
  );
}
