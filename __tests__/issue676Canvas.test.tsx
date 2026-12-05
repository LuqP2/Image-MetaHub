import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { NodeProps } from '@xyflow/react';
import BoardTextNode from '../components/boards/BoardTextNode';
import { BoardEditorContext } from '../components/boards/BoardEditorContext';
import { createBoardDocument, normalizeBoardDocument } from '../services/boards/document.mjs';
import { addAssets, addText, drawBoardObject, updateObjects } from '../services/boards/operations';
import { externalBoardReference } from '../services/boards/externalAssets';
import { boardToFlow, type BoardFlowNode } from '../services/boards/reactFlowAdapter';
import type { Model3DCameraState } from '../services/model3DCamera';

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
