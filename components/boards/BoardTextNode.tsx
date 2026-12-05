import { useTranslation } from '../../i18n/useTranslation';
import BoardRichText from './BoardRichText';
import { boardFontFamily } from '../../services/boards/fontFamily';
import { memo, useEffect, useState } from 'react';
import type { NodeProps } from '@xyflow/react';
import type { BoardFlowNode } from '../../services/boards/reactFlowAdapter';
import BoardNodeControls from './BoardNodeControls';
import { useBoardEditor } from './BoardEditorContext';

export default memo(function BoardTextNode({ data, selected }: NodeProps<BoardFlowNode>) {
  const { t } = useTranslation();
  const editor = useBoardEditor();
  const [localEditing, setEditing] = useState(false);
  const editing = editor.editable && (localEditing || editor.editingObjectId === data.object.id);
  useEffect(() => { if (editing && editor.tool && editor.tool !== 'select') { editor.commit(); setEditing(false); editor.editObject?.(null); } }, [editing, editor]);
  const object = data.object;
  if (object.type !== 'text') return null;
  return <div className="board-text" style={{ color: object.color === '#e5e7eb' ? 'rgb(var(--gray-100))' : object.color, fontSize: object.fontSize, fontFamily: boardFontFamily(object.fontFamily), textAlign: object.textAlign ?? 'left', backgroundColor: object.backgroundColor ?? undefined, borderRadius: `${Math.min(object.backgroundRoundness ?? 8, 24)}px` }} onDoubleClick={() => { if (editor.editable) { editor.begin(); setEditing(true); } }}>
    <BoardNodeControls selected={!!selected} />
    {editing && editor.editable ? <textarea className="board-textarea nodrag nowheel" autoFocus value={object.text} aria-label={t('canvas.boardText')}
      placeholder={t('canvas.boardText')}
      onChange={event => {
        const field = event.currentTarget;
        field.style.height = '0px';
        const height = Math.max(48, field.scrollHeight + 26);
        field.style.removeProperty('height');
        editor.change({ id: object.id, text: field.value, height });
      }}
      onBlur={() => { editor.commit(); setEditing(false); editor.editObject?.(null); }}
      onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape' && !event.nativeEvent.isComposing) { editor.cancel(); setEditing(false); editor.editObject?.(null); } }} />
      : <div className="board-text-content">{object.text ? <BoardRichText text={object.text} /> : !editor.exporting && <span className="board-text-placeholder">{t('canvas.doubleEdit')}</span>}</div>}
  </div>;
});
