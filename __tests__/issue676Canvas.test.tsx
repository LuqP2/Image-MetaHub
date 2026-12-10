import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { NodeProps } from '@xyflow/react';
import BoardTextNode from '../components/boards/BoardTextNode';
import BoardCreativeNode from '../components/boards/BoardCreativeNode';
import { BoardEditorContext } from '../components/boards/BoardEditorContext';
import { createBoardDocument, normalizeBoardDocument } from '../services/boards/document.mjs';
import { addAssets, addText, drawBoardObject, updateObjects } from '../services/boards/operations';
import { externalBoardReference } from '../services/boards/externalAssets';
import { boardToFlow, type BoardFlowNode } from '../services/boards/reactFlowAdapter';
import type { Model3DCameraState } from '../services/model3DCamera';
import { pngExportSize } from '../services/boards/pngExport';
import { moveCalloutAttachment, defaultCalloutTail } from '../services/boards/shapeGeometry';

vi.mock('../components/boards/BoardNodeControls', () => ({ default: () => null }));

describe('Canvas feedback in issue #676', () => {
  it('uses an empty text value and persists the new height as part of the text edit', () => {
    const board = addText(createBoardDocument(), { x: 0, y: 0 });
    const node = boardToFlow(board, [], [], true).nodes[0];
    expect(node.data.object).toMatchObject({ type: 'text', text: '' });
    const change = vi.fn();
    const cancel = vi.fn();
    render(<BoardEditorContext.Provider value={{
      editable: true, connecting: false, editingObjectId: node.id, begin: vi.fn(),
      change, cancel, commit: vi.fn(),
    }}><BoardTextNode {...({ data: node.data, selected: true } as NodeProps<BoardFlowNode>)} /></BoardEditorContext.Provider>);
    const field = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(field.value).toBe('');
    expect(field.placeholder).toBeTruthy();
    Object.defineProperty(field, 'scrollHeight', { value: 178 });
    fireEvent.change(field, { target: { value: 'First line\nAnother line' } });
    expect(change).toHaveBeenCalledWith({ id: node.id, text: 'First line\nAnother line', height: 204 });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('round-trips callouts, arrow direction, and distinct thumbnail cameras on cards for the same model', () => {
    const box = { x: 0, y: 0, width: 240, height: 150 };
    let board = drawBoardObject(createBoardDocument(), 'callout', box);
    board = drawBoardObject(board, 'arrow', { ...box, x: 280 });
    const asset = { name: 'model.glb', mediaType: 'model3d' as const, reference: externalBoardReference('/synthetic/model.glb') };
    board = addAssets(board, [asset, asset], { x: 0, y: 200 });
    const camera: Model3DCameraState = { projection: 'perspective', position: [3, 3, 3], target: [0, 0, 0], up: [0, 1, 0], zoom: 1, fov: 35 };
    const secondCamera: Model3DCameraState = { ...camera, position: [-3, 0, 2] };
    board = updateObjects(board, [
      { id: board.objects[0].id, text: 'Check this detail' },
      { id: board.objects[1].id, arrowDirection: 'down' },
      { id: board.objects[2].id, thumbnailCamera: camera },
      { id: board.objects[3].id, thumbnailCamera: secondCamera },
    ]);
    let restored = normalizeBoardDocument(JSON.parse(JSON.stringify(board)));
    expect(restored.objects).toMatchObject([
      { type: 'shape', shape: 'callout', text: 'Check this detail' },
      { type: 'shape', shape: 'arrow', arrowDirection: 'down' },
      { type: 'asset', thumbnailCamera: camera },
      { type: 'asset', thumbnailCamera: secondCamera },
    ]);
    restored = updateObjects(restored, [{ id: board.objects[2].id, thumbnailCamera: undefined }]);
    expect(restored.objects[2]).not.toHaveProperty('thumbnailCamera');
    expect(restored.objects[3]).toHaveProperty('thumbnailCamera', secondCamera);
  });
});

it('saves a rotated labeled arrow and an off-node callout tip inside PNG bounds', () => {
  const box = { x: 50, y: 20, width: 240, height: 100 };
  const arrow = drawBoardObject(createBoardDocument(), 'arrow', box);
  const board = drawBoardObject(arrow, 'callout', { ...box, y: 160 });
  const calloutTail = moveCalloutAttachment({ ...defaultCalloutTail, tipX: -90, tipY: -65 }, 0, 50, 240, 100);
  const edited = updateObjects(board, [
    { id: board.objects[0].id, arrowRotation: 45, text: 'Look here' },
    { id: board.objects[1].id, calloutTail },
  ]);
  const restored = normalizeBoardDocument(JSON.parse(JSON.stringify(edited)));
  expect(restored.objects).toMatchObject([
    { shape: 'arrow', arrowRotation: 45, text: 'Look here' },
    { shape: 'callout', calloutTail: { side: 'left', tipX: -90, tipY: -65 } },
  ]);
  const { bounds } = pngExportSize(restored, 1);
  expect(bounds.x).toBe(-166);
  expect(bounds.y).toBeLessThan(0);
});

it('commits one interaction for an arrow rotation gesture and opens inline text on double-click', () => {
  const board = drawBoardObject(createBoardDocument(), 'arrow', { x: 0, y: 0, width: 240, height: 160 });
  const node = boardToFlow(board, [], [], true).nodes[0];
  const editor = { editable: true, connecting: false, begin: vi.fn(), change: vi.fn(), commit: vi.fn(), cancel: vi.fn() };
  render(<BoardEditorContext.Provider value={editor}>
    <BoardCreativeNode {...({ data: node.data, selected: true } as NodeProps<BoardFlowNode>)} />
  </BoardEditorContext.Provider>);
  const handle = screen.getByRole('button', { name: 'Rotate arrow' });
  const shape = handle.parentElement!;
  vi.spyOn(shape, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 240, height: 160 } as DOMRect);
  Object.defineProperty(handle, 'setPointerCapture', { value: vi.fn() });
  const pointer = (type: string, clientX: number, clientY: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX, clientY, button: 0 });
    Object.defineProperty(event, 'pointerId', { value: 1 });
    fireEvent(handle, event);
  };

  pointer('pointerdown', 120, -20);
  pointer('pointermove', 180, 50);
  pointer('pointermove', 220, 80);
  pointer('pointerup', 220, 80);
  expect(editor.begin).toHaveBeenCalledOnce();
  expect(editor.change).toHaveBeenLastCalledWith({ id: node.id, arrowRotation: 90 });
  expect(editor.commit).toHaveBeenCalledOnce();
  fireEvent.doubleClick(shape);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Look here' } });
  expect(editor.change).toHaveBeenLastCalledWith({ id: node.id, text: 'Look here' });
});
