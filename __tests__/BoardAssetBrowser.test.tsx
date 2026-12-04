import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatMessage, languages } from '../i18n/messages.mjs';
import BoardAssetBrowser from '../components/boards/BoardAssetBrowser';
import { useImageStore } from '../store/useImageStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { boardDirectory, boardImage } from './helpers/boardIntegrationFixtures';
import { clearInternalImageDragData, getInternalImageDragIds } from '../utils/internalImageDrag';
vi.mock('react-virtualized-auto-sizer', () => ({ default: ({ children }) => children({ width: 270, height: 500 }) }));
vi.mock('../hooks/useThumbnail', () => ({ useThumbnail: () => {} }));
vi.mock('../hooks/useResolvedThumbnail', () => ({ useResolvedThumbnail: () => ({ thumbnailUrl: 'synthetic-thumbnail.png' }) }));
beforeEach(() => useSettingsStore.setState({ language: 'en', enableSafeMode: false, blurSensitiveImages: true, sensitiveTags: ['private'] }));
afterEach(() => { cleanup(); clearInternalImageDragData(); });
function clearPanelSearch() { fireEvent.change(screen.getByLabelText('Search canvas library'), { target: { value: '' } }); }
describe('Canvas asset panel', () => {
  it('shows favorite and rating indicators on asset tiles and updates them with the asset', () => {
    const rated = boardImage('rated.png', { isFavorite: true, rating: 4 });
    const unrated = boardImage('unrated.png');
    const props = { directories: [boardDirectory], editable: true, onAdd: vi.fn() };
    const view = render(<BoardAssetBrowser {...props} images={[rated, unrated]} />);
    clearPanelSearch();

    const ratedTile = within(screen.getByTitle(rated.name));
    expect(ratedTile.getByRole('img', { name: 'Favorite' })).toBeTruthy();
    expect(ratedTile.getByLabelText(formatMessage('en', 'librarySearch.starCount', { count: 4 }))).toBeTruthy();
    expect(within(screen.getByTitle(unrated.name)).queryByRole('img', { name: 'Favorite' })).toBeNull();

    view.rerender(<BoardAssetBrowser {...props} images={[{ ...rated, isFavorite: false, rating: 2 }, unrated]} />);
    expect(ratedTile.queryByRole('img', { name: 'Favorite' })).toBeNull();
    expect(ratedTile.getByLabelText(formatMessage('en', 'librarySearch.starCount', { count: 2 }))).toBeTruthy();
  });

  it.each(languages)('keeps selected files and the local search unchanged in %s', (language) => {
    const image = boardImage('original {file} 海.png', { models: ['FixtureModel'] });
    const add = vi.fn();
    render(<BoardAssetBrowser images={[image]} directories={[boardDirectory]} editable onAdd={add} />);
    clearPanelSearch();
    fireEvent.change(screen.getByLabelText('Search canvas library'), { target: { value: 'FixtureModel' } });
    fireEvent.click(screen.getByTitle(image.name));
    act(() => useSettingsStore.setState({ language }));
    expect((screen.getByLabelText(formatMessage(language, 'canvas.searchLibrary')) as HTMLInputElement).value).toBe('FixtureModel');
    expect(screen.getByTitle(image.name).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: formatMessage(language, 'canvas.addCount', { count: 1 }) }));
    expect(add).toHaveBeenCalledExactlyOnceWith([image]);
  });

  it('selects and drags multiple assets without modifying library selection/search', () => {
    const images = [boardImage('a.png', { models: ['Flux'] }), boardImage('b.png')];
    useImageStore.setState({ images, selectedImages: new Set(['unrelated']), searchQuery: 'global query' });
    const add = vi.fn();
    render(<BoardAssetBrowser images={images} directories={[boardDirectory]} editable onAdd={add} />);
    clearPanelSearch();
    fireEvent.click(screen.getByTitle('a.png'));
    fireEvent.click(screen.getByTitle('b.png'), { ctrlKey: true });
    fireEvent.click(screen.getByRole('button', { name: /Add to canvas/ }));
    expect(add).toHaveBeenCalledWith(images);
    const payload = new Map<string, string>();
    const data = { setData: (key: string, value: string) => payload.set(key, value), getData: (key: string) => payload.get(key) ?? '' } as DataTransfer;
    fireEvent.dragStart(screen.getByTitle('a.png'), { dataTransfer: data });
    expect(getInternalImageDragIds(data)).toEqual(images.map(image => image.id));
    fireEvent.change(screen.getByLabelText('Search canvas library'), { target: { value: 'Flux' } });
    expect(screen.queryByTitle('b.png')).toBeNull();
    expect(useImageStore.getState().selectedImages).toEqual(new Set(['unrelated']));
    expect(useImageStore.getState().searchQuery).toBe('global query');
  });
  it('hides sensitive assets using the main library rules, including in the relink picker', () => {
    const images = [boardImage('safe.png'), boardImage('sensitive.png', { tags: ['PrIvAtE'] }), boardImage('untagged.png', { tags: [] })];
    useSettingsStore.setState({ enableSafeMode: true, blurSensitiveImages: false, sensitiveTags: ['  PRIVATE  ', ''] });
    const pick = vi.fn();
    render(<BoardAssetBrowser images={images} directories={[boardDirectory]} editable onAdd={vi.fn()} onPick={pick} />);
    clearPanelSearch();
    expect(screen.queryByTitle('sensitive.png')).toBeNull();
    expect(screen.getByText('2 assets')).toBeTruthy();
    fireEvent.click(screen.getByTitle('untagged.png'));
    expect(pick).toHaveBeenCalledWith(images[2]);
    act(() => useSettingsStore.setState({ enableSafeMode: false }));
    expect(screen.getByTitle('sensitive.png')).toBeTruthy();
  });
  it('keeps sensitive thumbnails blurred in blur mode and updates when hide mode changes', () => {
    const images = [boardImage('sensitive.png', { tags: ['PrIvAtE'] })];
    useSettingsStore.setState({ enableSafeMode: true, blurSensitiveImages: true });
    render(<BoardAssetBrowser images={images} directories={[boardDirectory]} editable onAdd={vi.fn()} />);
    clearPanelSearch();
    expect(screen.getByTitle('sensitive.png').querySelector('img')?.style.filter).toBe('blur(16px)');
    act(() => useSettingsStore.setState({ blurSensitiveImages: false }));
    expect(screen.queryByTitle('sensitive.png')).toBeNull();
    act(() => useSettingsStore.setState({ blurSensitiveImages: true }));
    expect(screen.getByTitle('sensitive.png').querySelector('img')?.style.filter).toBe('blur(16px)');
    act(() => useSettingsStore.setState({ enableSafeMode: false }));
    expect(screen.getByTitle('sensitive.png').querySelector('img')?.style.filter).toBe('');
  });
  it('excludes previously selected hidden assets from add and drag batches', () => {
    const images = [boardImage('safe.png'), boardImage('sensitive.png', { tags: ['private'] })];
    const add = vi.fn();
    render(<BoardAssetBrowser images={images} directories={[boardDirectory]} editable onAdd={add} />);
    clearPanelSearch();
    fireEvent.click(screen.getByTitle('safe.png'));
    fireEvent.click(screen.getByTitle('sensitive.png'), { ctrlKey: true });
    act(() => useSettingsStore.setState({ enableSafeMode: true, blurSensitiveImages: false }));
    fireEvent.click(screen.getByRole('button', { name: /Add to canvas/ }));
    expect(add).toHaveBeenCalledWith([images[0]]);
    const payload = new Map<string, string>();
    const data = { setData: (key: string, value: string) => payload.set(key, value), getData: (key: string) => payload.get(key) ?? '' } as DataTransfer;
    fireEvent.dragStart(screen.getByTitle('safe.png'), { dataTransfer: data });
    expect(getInternalImageDragIds(data)).toEqual([images[0].id]);
    fireEvent.click(screen.getByTitle('safe.png'), { ctrlKey: true });
    expect((screen.getByRole('button', { name: /Add to canvas/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});


it('clears local library selection on outside clicks while keeping Add and drag usable', () => {
  const images = [boardImage('outside-selection.png')];
  const add = vi.fn();
  render(<><BoardAssetBrowser images={images} directories={[]} editable onAdd={add}/><button>Outside library</button></>);
  clearPanelSearch();
  const tile = screen.getByTitle('outside-selection.png');
  fireEvent.click(tile); expect(tile.getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: /Add to canvas/ }));
  expect(add).toHaveBeenCalledWith(images); expect(tile.getAttribute('aria-pressed')).toBe('true');
  fireEvent.pointerDown(screen.getByText('Outside library'));
  expect(tile.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(tile); fireEvent.click(screen.getByText('Outside library'));
  expect(tile.getAttribute('aria-pressed')).toBe('false');
});
it('clears selection when clicking blank library space and preserves modifier selection', () => {
  vi.stubGlobal('PointerEvent', MouseEvent);
  const images = [boardImage('blank-selection.png')];
  const view = render(<BoardAssetBrowser images={images} directories={[]} editable onAdd={vi.fn()}/>);
  clearPanelSearch();
  const tile = screen.getByTitle('blank-selection.png'), results = view.container.querySelector('.board-browser-results')!;
  fireEvent.click(tile);
  fireEvent.pointerDown(results, { button: 0, clientX: 2, clientY: 400, ctrlKey: true });
  fireEvent.pointerUp(results); expect(tile.getAttribute('aria-pressed')).toBe('true');
  fireEvent.pointerDown(results, { button: 0, clientX: 2, clientY: 400 });
  fireEvent.pointerUp(results); expect(tile.getAttribute('aria-pressed')).toBe('false');
  vi.unstubAllGlobals();
});
