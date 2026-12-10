import { useRef, type CSSProperties, type PointerEvent } from 'react';
import { RotateCw } from 'lucide-react';
import { useTranslation } from '../../i18n/useTranslation';
import { arrowAngle, calloutAttachment, defaultCalloutTail, moveCalloutAttachment } from '../../services/boards/shapeGeometry';
import type { BoardShapeObject } from '../../services/boards/types';
import { useBoardEditor } from './BoardEditorContext';

export default function BoardShapeHandles({ object }: { object: BoardShapeObject }) {
  const editor = useBoardEditor();
  const { t } = useTranslation();
  const drag = useRef<{ id: number; rect: DOMRect; pointerAngle: number; rotation: number } | null>(null);
  const tail = object.calloutTail ?? defaultCalloutTail;
  const attachment = calloutAttachment(tail);
  const angleAt = (event: PointerEvent, rect: DOMRect) =>
    Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2) * 180 / Math.PI;

  const finish = (event: PointerEvent, cancel: boolean) => {
    if (drag.current?.id !== event.pointerId) return;
    event.stopPropagation();
    drag.current = null;
    if (cancel) editor.cancel();
    else editor.commit();
  };

  function handle(kind: 'rotate' | 'base' | 'tip', text: string, style: CSSProperties) {
    return <button type="button" aria-label={text} title={text}
      className={`board-shape-handle board-shape-handle--${kind} nodrag nopan nowheel`} style={style}
      onDoubleClick={event => event.stopPropagation()}
      onPointerDown={event => {
        if (event.button !== 0 || drag.current) return;
        const rect = event.currentTarget.parentElement?.getBoundingClientRect();
        if (!rect?.width || !rect.height) return;
        event.stopPropagation();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, rect, pointerAngle: angleAt(event, rect), rotation: arrowAngle(object) };
        editor.begin();
      }}
      onPointerMove={event => {
        const current = drag.current;
        if (!current || current.id !== event.pointerId) return;
        event.stopPropagation();
        const { rect } = current;
        const x = (event.clientX - rect.left) * 100 / rect.width;
        const y = (event.clientY - rect.top) * 100 / rect.height;
        if (kind === 'rotate') {
          const arrowRotation = (current.rotation + angleAt(event, rect) - current.pointerAngle + 720) % 360;
          editor.change({ id: object.id, arrowRotation });
        } else {
          const calloutTail = kind === 'base'
            ? moveCalloutAttachment(tail, x, y, rect.width, rect.height)
            : { ...tail, tipX: x, tipY: y };
          editor.change({ id: object.id, calloutTail });
        }
      }}
      onPointerUp={event => finish(event, false)}
      onPointerCancel={event => finish(event, true)}
      onLostPointerCapture={event => finish(event, true)}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !drag.current) return;
        event.stopPropagation();
        const { id } = drag.current;
        drag.current = null;
        editor.cancel();
        event.currentTarget.releasePointerCapture(id);
      }}>{kind === 'rotate' && <RotateCw size={14} />}</button>;
  }
  if (object.shape === 'arrow') return handle('rotate', t('canvasFeedback.rotateArrow'), { left: '50%', top: -21 });
  return <>
    {handle('base', t('canvasFeedback.calloutBase'), { left: `${attachment.x}%`, top: `${attachment.y}%` })}
    {handle('tip', t('canvasFeedback.calloutTip'), { left: `${tail.tipX}%`, top: `${tail.tipY}%` })}
  </>;
}
