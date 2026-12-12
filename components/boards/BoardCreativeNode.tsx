import { useTranslation } from '../../i18n/useTranslation';
import BoardShapeGraphic from './BoardShapeGraphic';
import BoardRichText from './BoardRichText';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { NodeProps } from '@xyflow/react';
import type { BoardFlowNode } from '../../services/boards/reactFlowAdapter';
import BoardNodeControls from './BoardNodeControls';
import { useBoardEditor } from './BoardEditorContext';
import { boardFontFamily } from '../../services/boards/fontFamily';
import { boardTextAlignment, boardTextColor } from '../../services/boards/textAppearance';
import { arrowAngle, verticalArrow } from '../../services/boards/shapeGeometry';
import BoardShapeHandles from './BoardShapeHandles';

export default memo(function BoardCreativeNode({ data, selected }: NodeProps<BoardFlowNode>) {
  const { t } = useTranslation();
  const editor = useBoardEditor();
  const object = data.object;
  const [localEditing, setEditing] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const editing = editor.editable && (localEditing || editor.editingObjectId === object.id);
  useEffect(() => { if (editing && editor.tool && editor.tool !== 'select') { editor.commit(); setEditing(false); editor.editObject?.(null); } }, [editing, editor]);
  const isArrow = object.type === 'shape' && object.shape === 'arrow';
  const isText = object.type === 'sticky' || object.type === 'shape';
  useLayoutEffect(() => {
    if (object.type !== 'sticky' || !editing || !textarea.current) return;
    textarea.current.style.height = '0px';
    const height = Math.max(180, textarea.current.scrollHeight + 32);
    textarea.current.style.height = `${height - 32}px`;
    if (Math.abs(height - object.height) > 1) editor.change({ id: object.id, height });
  }, [object, editing, editor]);
  if (object.type !== 'sticky' && object.type !== 'shape' && object.type !== 'link') return null;
  const finish = (cancel = false) => { if (cancel) editor.cancel(); else editor.commit(); setEditing(false); editor.editObject?.(null); };
  const start = () => { if (editor.editable && !editing) { editor.begin(); setEditing(true); } };
  const arrowFace = isArrow ? {
    width: verticalArrow(object) ? object.height : object.width,
    height: verticalArrow(object) ? object.width : object.height,
    transform: `translate(-50%, -50%) rotate(${arrowAngle(object)}deg)`,
  } : undefined;
  return <div className={`board-creative board-creative--${object.type}`} style={{ fontSize: isText ? object.fontSize : 18 }} onDoubleClick={start}>
    <BoardNodeControls selected={!!selected} />
    {selected && editor.editable && (!editor.tool || editor.tool === 'select') && !editing
      && object.type === 'shape' && (object.shape === 'arrow' || object.shape === 'callout') && <BoardShapeHandles object={object} />}
    <div className={isArrow ? 'board-arrow-face' : 'h-full w-full'} style={arrowFace}>
    {object.type === 'shape' ? <svg className="board-shape-background" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <BoardShapeGraphic shape={object.shape} calloutTail={object.calloutTail} fill={object.color} stroke={object.borderColor} strokeWidth={object.borderWidth}
        rx={Math.min(object.cornerRadius ?? 0, object.width / 2) / object.width * 100}
        ry={Math.min(object.cornerRadius ?? 0, object.height / 2) / object.height * 100} />
    </svg> : <div className="board-creative-background" style={{ background: object.type === 'sticky' ? object.color : undefined, borderColor: object.color }} />}
    <div className={`board-creative-content ${object.type === 'shape' ? `board-shape-text--${object.shape}` : ''}`} style={object.type === 'shape' ? { fontFamily: boardFontFamily(object.fontFamily), color: boardTextColor(object), textAlign: boardTextAlignment(object) } : undefined}>
      <div className="board-creative-label" style={object.type === 'shape' ? { backgroundColor: object.backgroundColor ?? undefined, borderRadius: `${Math.min(object.backgroundRoundness ?? 8, 24)}px` } : undefined}>
      {editing ? <>
        <textarea ref={textarea} className="board-creative-input nodrag nopan nowheel" autoFocus aria-label={object.type === 'link' ? t('canvas.linkTitle') : t('canvas.noteText')} value={object.type === 'link' ? object.title : object.text}
          onChange={event => editor.change({ id: object.id, ...(object.type === 'link' ? { title: event.target.value } : { text: event.target.value }) })}
          onBlur={() => finish()} onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape' && !event.nativeEvent.isComposing) finish(true); }} />
      </> : <div className="board-creative-text"><BoardRichText text={object.type === 'link' ? object.title : object.text || (selected && !isArrow ? t('canvas.doubleEdit') : '')} /></div>}
      </div>
      {object.type === 'link' && object.preview?.imageData && <img className="board-link-preview" src={object.preview.imageData} alt="" draggable={false} />}
      {object.type === 'link' && <small>{new URL(object.url).hostname}</small>}
      {object.type === 'link' && <a className="nodrag nopan board-link-url" href={object.url} target="_blank" rel="noreferrer" onDoubleClick={event => event.stopPropagation()}>{t('canvasFeedback.openLink')}</a>}
    </div>
    </div>
  </div>;
});
