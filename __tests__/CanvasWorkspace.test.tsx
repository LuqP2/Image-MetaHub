import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CanvasWorkspace from '../components/CanvasWorkspace';
import { useBoardQueryActions } from '../components/boards/BoardQueryContext';
import { useBoardUIStore } from '../store/useBoardUIStore';
import { normalizeLibraryQueryCriteria } from '../services/libraryQuery/criteria';
import { useImageStore } from '../store/useImageStore';
import { useBoardStore } from '../store/useBoardStore';
import { createBoardDocument } from '../services/boards/document.mjs';
import { addAssets } from '../services/boards/operations';
import { createBoardAssetReference } from '../services/boards/assetResolver';
import { boardDirectory, boardImage } from './helpers/boardIntegrationFixtures';
import { externalBoardReference, loadExternalBoardAsset } from '../services/boards/externalAssets';
import type { Model3DCameraState } from '../services/model3DCamera';

const thumbnailView: Model3DCameraState = {
  projection: 'perspective', position: [3, 2, -4], target: [0.1, 0, 0], up: [0, 1, 0], zoom: 1, fov: 35,
};
vi.mock('../components/boards/BoardExternalViewer', () => ({
  default: (props: { close: () => void; modelCamera?: Model3DCameraState; onUseModelCamera?: (camera: Model3DCameraState) => void }) =>
    <div role="dialog"><output>{props.modelCamera?.position.join(',')}</output>
      {props.onUseModelCamera && <button onClick={() => props.onUseModelCamera?.(thumbnailView)}>Apply test view</button>}
      <button onClick={props.close}>Close test view</button>
    </div>,
}));

vi.mock('../services/boards/externalAssets', async importOriginal => ({ ...await importOriginal<typeof import('../services/boards/externalAssets')>(), loadExternalBoardAsset: vi.fn() }));

const feature = vi.hoisted(() => ({ canUseCanvas: true, canUseComparison: true, showProModal: vi.fn() }));
const editor = vi.hoisted(() => ({ latest: null as Record<string, unknown> | null }));
vi.mock('../hooks/useFeatureAccess', () => ({ useFeatureAccess: () => feature }));
vi.mock('../services/boards/boardService', () => ({ boardService: { save: async (document, revision) => ({ ...document, revision: revision + 1 }), flush: async () => {} } }));
vi.mock('../components/BoardWorkspace', () => ({ default: props => { editor.latest = props; const queries = useBoardQueryActions(); return <div><button onClick={() => queries?.create({ x: 900, y: 600 })}>Create test Smart Frame</button>{props.selectionActions}{props.assetActions}{props.assetMetadata}{props.assetStatus}</div>; } }));
vi.mock('../components/ComparisonMetadataPanel', () => ({ default: ({ image }) => <div>Metadata {image.name}</div> }));

beforeEach(() => { feature.canUseCanvas = true; feature.canUseComparison = true; feature.showProModal.mockClear(); useBoardStore.setState({ sessions: {}, activeBoardId: null, closing: false }); });
afterEach(async () => { await act(async () => useBoardStore.getState().flushAll()); cleanup(); });
describe('Canvas IMH integration', () => {
  it.each(['library', 'external'])('applies and reopens a thumbnail view only on the selected %s card', async source => {
    const image = boardImage('model.stl');
    image.fileType = 'model/stl';
    const reference = source === 'external'
      ? externalBoardReference('/synthetic/model.stl')
      : createBoardAssetReference(image, [boardDirectory]);
    useImageStore.setState({ images: [image], directories: [boardDirectory] });
    vi.mocked(loadExternalBoardAsset).mockResolvedValue({ status: 'resolved', image });
    const asset = { name: 'model.stl', mediaType: 'model3d' as const, reference };
    const board = addAssets(createBoardDocument(), [asset, asset], { x: 0, y: 0 });
    const selected = board.objects[0].id;
    useBoardStore.getState().adoptBoard(board);
    useBoardStore.getState().setSelection(board.id, [selected]);
    const objects = () => useBoardStore.getState().sessions[board.id].document.objects;
    render(<CanvasWorkspace loading={false} onOpenImage={vi.fn()} onCompareImages={vi.fn()} />);
    const edit = await screen.findByRole('button', { name: 'Set thumbnail view' });
    fireEvent.click(edit);
    fireEvent.click(screen.getByRole('button', { name: 'Close test view' }));
    expect(objects()[0]).not.toHaveProperty('thumbnailCamera');
    fireEvent.click(edit);
    fireEvent.click(screen.getByRole('button', { name: 'Apply test view' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(objects()[0]).toMatchObject({ thumbnailCamera: thumbnailView });
    expect(objects()[1]).not.toHaveProperty('thumbnailCamera');
    fireEvent.click(edit);
    expect(screen.getByText('3,2,-4')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close test view' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset thumbnail view' }));
    expect(objects()[0]).not.toHaveProperty('thumbnailCamera');
    act(() => useBoardStore.getState().undo(board.id));
    expect(objects()[0]).toMatchObject({ thumbnailCamera: thumbnailView });
  });

  it('distinguishes approval-required from missing and restores an external card via native file picker', async () => {
    const reference = externalBoardReference('/synthetic/restored.png');
    const board = addAssets(createBoardDocument(), [{ name: 'restored.png', mediaType: 'image', reference }], { x: 0, y: 0 });
    useImageStore.setState({ images: [], directories: [] });
    useBoardStore.getState().adoptBoard(board);
    useBoardStore.getState().setSelection(board.id, [board.objects[0].id]);
    const restored = boardImage('restored.png');
    vi.mocked(loadExternalBoardAsset)
      .mockResolvedValueOnce({ status: 'approval-required' })
      .mockResolvedValue({ status: 'resolved', image: restored });
    const previousAPI = window.electronAPI;
    const boardsPickExternalFile = vi.fn().mockResolvedValue({ success: true, data: '/synthetic/restored.png' });
    window.electronAPI = { ...previousAPI, boardsPickExternalFile } as Window['electronAPI'];
    try {
      render(<CanvasWorkspace loading={false} onOpenImage={vi.fn()} onCompareImages={vi.fn()} />);
      await screen.findByText('Approval required to access this external file.');
      fireEvent.click(screen.getByRole('button', { name: 'Approve external file' }));
      await screen.findByText('Metadata restored.png');
      expect(boardsPickExternalFile).toHaveBeenCalledWith({ boardId: board.id, defaultPath: '/synthetic/restored.png' });
      expect(screen.queryByRole('button', { name: 'Locate missing file' })).toBeNull();
      expect(useBoardStore.getState().sessions[board.id].document.objects[0]).toMatchObject({ reference });
    } finally { window.electronAPI = previousAPI; }
  });
  it('opens the viewer with board navigation, compares distinct images and reuses annotations', async () => {
    const images = [boardImage('a.png'), boardImage('b.png')];
    useImageStore.setState({ images, directories: [boardDirectory] });
    const board = addAssets(createBoardDocument(), images.map(image => ({ name: image.name, mediaType: 'image', reference: createBoardAssetReference(image, [boardDirectory]) })), { x: 0, y: 0 });
    useBoardStore.getState().adoptBoard(board);
    useBoardStore.getState().setSelection(board.id, board.objects.map(object => object.id));
    const compare = vi.fn(); const open = vi.fn();
    render(<CanvasWorkspace loading={false} onOpenImage={open} onCompareImages={compare} />);
    fireEvent.click(screen.getByRole('button', { name: 'Compare selected' }));
    expect(compare).toHaveBeenCalledWith(images);
    act(() => useBoardStore.getState().setSelection(board.id, [board.objects[0].id]));
    fireEvent.click(screen.getByRole('button', { name: 'Open viewer' }));
    expect(open).toHaveBeenCalledWith(images[0], images);
    expect(screen.getByText('Metadata a.png')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Locate missing file' })).toBeNull();
    const favorite = vi.spyOn(useImageStore.getState(), 'toggleFavorite').mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Favorite' }));
    expect(favorite).toHaveBeenCalledWith(images[0].id); favorite.mockRestore();
  });
  it('adds a dropped web location and a media file together and undoes both', async () => {
    const image = boardImage('reference.png');
    useImageStore.setState({ images: [image], directories: [boardDirectory] });
    const board = createBoardDocument();
    useBoardStore.getState().adoptBoard(board);
    const previousAPI = window.electronAPI;
    window.electronAPI = {
      ...previousAPI, getPathForFile: () => '/synthetic/external.png',
      boardsAuthorizeDroppedFile: vi.fn().mockResolvedValue({ success: true, data: '/synthetic/external.png' }),
    } as Window['electronAPI'];
    vi.mocked(loadExternalBoardAsset).mockResolvedValue({ status: 'resolved', image });
    const webLocation = (name: string, value: string) => {
      const text = '<plist version="1.0"><dict><key>URL</key><string>' + value + '</string></dict></plist>';
      return Object.assign(new File([text], name), { text: async () => text });
    };
    try {
      render(<CanvasWorkspace loading={false} onOpenImage={vi.fn()} onCompareImages={vi.fn()} />);
      act(() => {
        const drop = editor.latest?.onDropFiles as (files: File[], point: { x: number; y: number }) => void;
        drop([webLocation('Reference.webloc', 'https://example.com/?a=1&amp;b=2'),
          webLocation('Invalid.webloc', 'file:///private'),
          new File([], 'external.png')], { x: 25, y: 40 });
      });
      const current = () => useBoardStore.getState().sessions[board.id].document;
      await waitFor(() => expect(current().objects).toHaveLength(2));
      expect(current().objects[0]).toMatchObject({ type: 'link', title: 'Reference', url: 'https://example.com/?a=1&b=2', x: 25, y: 40 });
      expect(current().objects[1]).toMatchObject({ type: 'asset', name: 'reference.png' });
      expect(window.electronAPI!.boardsAuthorizeDroppedFile).toHaveBeenCalledTimes(1);
      act(() => useBoardStore.getState().undo(board.id));
      expect(current().objects).toHaveLength(0);
    } finally { window.electronAPI = previousAPI; }
  });
  it('offers file recovery only for an unavailable board reference', () => {
    const image = boardImage('missing.png');
    const board = addAssets(createBoardDocument(), [{ name: image.name, mediaType: 'image', reference: createBoardAssetReference(image, [boardDirectory]) }], { x: 0, y: 0 });
    useImageStore.setState({ images: [], directories: [boardDirectory] });
    useBoardStore.getState().adoptBoard(board);
    useBoardStore.getState().setSelection(board.id, [board.objects[0].id]);
    render(<CanvasWorkspace loading={false} onOpenImage={vi.fn()} onCompareImages={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Locate missing file' })).toBeTruthy();
    expect(screen.getByText('Choose the library file for this board item to restore its reference.')).toBeTruthy();
  });
  it('allows mixed image and video comparisons behind the existing comparison gate', () => {
    const images = [boardImage('a.png'), boardImage('b.png'), boardImage('clip.mp4')];
    useImageStore.setState({ images, directories: [boardDirectory] });
    const board = addAssets(createBoardDocument(), images.map(image => ({ name: image.name, mediaType: image.name.endsWith('.mp4') ? 'video' : 'image', reference: createBoardAssetReference(image, [boardDirectory]) })), { x: 0, y: 0 });
    useBoardStore.getState().adoptBoard(board);
    useBoardStore.getState().setSelection(board.id, board.objects.slice(0, 2).map(object => object.id));
    feature.canUseComparison = false;
    const compare = vi.fn();
    const view = render(<CanvasWorkspace loading={false} onOpenImage={vi.fn()} onCompareImages={compare} />);
    fireEvent.click(screen.getByRole('button', { name: 'Compare selected' }));
    expect(feature.showProModal).toHaveBeenCalledWith('comparison');
    act(() => useBoardStore.getState().setSelection(board.id, board.objects.map(object => object.id)));
    feature.canUseComparison = true;
    view.rerender(<CanvasWorkspace loading={false} onOpenImage={vi.fn()} onCompareImages={compare} />);
    fireEvent.click(screen.getByRole('button', { name: 'Compare selected' }));
    expect(compare).toHaveBeenCalledWith(images);
  });
});


it('creates an independent whole-library frame immediately while loading and supports undo/redo', () => {
  const board = createBoardDocument();
  useBoardStore.getState().adoptBoard(board);
  useImageStore.setState({ images: [], searchQuery: 'forest', selectedModels: ['Flux'], isLoading: true });
  useBoardUIStore.getState().setFilterTarget({ boardId: board.id, frameId: 'previous' });
  render(<CanvasWorkspace loading onOpenImage={vi.fn()} onCompareImages={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Create test Smart Frame' }));
  const session = useBoardStore.getState().sessions[board.id];
  const frame = session.document.objects[0];
  expect(frame).toMatchObject({ type: 'smart-frame', title: 'Smart Frame', x: 580, y: 390, width: 640, height: 420,
    source: { kind: 'library' }, criteria: normalizeLibraryQueryCriteria(), groupConstraints: [], layout: { kind: 'grid' } });
  expect(session.document.objects).toHaveLength(1);
  expect(session.selectedObjectIds).toEqual([frame.id]);
  expect(session.revealRequest).toMatchObject({ ids: [frame.id], shrink: true });
  expect(session.past).toHaveLength(1);
  expect(useBoardStore.getState().activeBoardId).toBe(board.id);
  expect(useBoardUIStore.getState().filterTarget).toBeNull();
  expect(useImageStore.getState()).toMatchObject({ searchQuery: 'forest', selectedModels: ['Flux'] });
  act(() => useBoardStore.getState().undo(board.id));
  expect(useBoardStore.getState().sessions[board.id].document.objects).toEqual([]);
  act(() => useBoardStore.getState().redo(board.id));
  expect(useBoardStore.getState().sessions[board.id].document.objects).toEqual([frame]);
  fireEvent.click(screen.getByRole('button', { name: 'Create test Smart Frame' }));
  const frames = useBoardStore.getState().sessions[board.id].document.objects;
  expect(frames).toHaveLength(2);
  expect(frames[1].id).not.toBe(frame.id);
  expect(frames[1].x === frame.x && frames[1].y === frame.y).toBe(false);
  useImageStore.setState({ isLoading: false, searchQuery: '', selectedModels: [] });
});

it.each(['read-only', 'closing', 'recovering'] as const)('blocks Smart Frame creation when %s', reason => {
  const board = createBoardDocument();
  useBoardStore.getState().adoptBoard(board);
  if (reason === 'read-only') feature.canUseCanvas = false;
  if (reason === 'closing') useBoardStore.setState({ closing: true });
  if (reason === 'recovering') useBoardStore.setState(state => ({ sessions: { ...state.sessions, [board.id]: { ...state.sessions[board.id], recovering: true } } }));
  render(<CanvasWorkspace loading={false} onOpenImage={vi.fn()} onCompareImages={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Create test Smart Frame' }));
  expect(useBoardStore.getState().sessions[board.id].document.objects).toEqual([]);
});
