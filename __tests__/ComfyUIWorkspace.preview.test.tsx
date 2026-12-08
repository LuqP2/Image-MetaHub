import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ComfyUIWorkspace from '../components/ComfyUIWorkspace';
import type { IndexedImage } from '../types';
import * as fileIndexer from '../services/fileIndexer';
import { FileOperations } from '../services/fileOperations';
import { useImageStore } from '../store/useImageStore';
import { useSavedPromptStore } from '../store/useSavedPromptStore';
vi.mock('react-virtualized-auto-sizer', () => ({ default: ({ children }: { children: (size: { width: number; height: number }) => React.ReactNode }) => children({ width: 320, height: 320 }) }));
const promptMocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock('../hooks/useSavePrompt', () => ({ useSavePrompt: () => promptMocks.save, buildSavedPromptSource: () => null }));
vi.mock('../hooks/useFeatureAccess', () => ({ useFeatureAccess: () => ({ canUseAdvancedPromptLibrary: true, canUseModelManager: true, showProModal: vi.fn() }) }));

vi.mock('../hooks/useGenerateWithComfyUI', () => ({
  useGenerateWithComfyUI: () => ({ generateWithComfyUI: vi.fn(), isGenerating: false, generateStatus: null }),
}));

vi.mock('../hooks/useCopyToComfyUI', () => ({
  useCopyToComfyUI: () => ({ copyToComfyUI: vi.fn(), isCopying: false, copyStatus: null }),
}));

vi.mock('../hooks/useThumbnail', () => ({
  useThumbnail: () => null,
}));

vi.mock('../hooks/useResolvedThumbnail', () => ({
  useResolvedThumbnail: (image: IndexedImage | null) => image
    ? {
        thumbnailUrl: image.thumbnailUrl ?? 'blob:test-thumb',
        thumbnailHandle: null,
        thumbnailStatus: 'ready',
        thumbnailError: null,
      }
    : null,
}));

vi.mock('../components/ComfyUIWorkflowWorkspace', () => ({
  default: () => null,
}));

vi.mock('../components/TagManagerModal', () => ({
  default: () => null,
}));

const createImage = (id: string, name = `${id}.png`): IndexedImage => ({
  id,
  name,
  handle: {
    getFile: vi.fn(async () => new File(['image'], name, { type: 'image/png' })),
  } as unknown as FileSystemFileHandle,
  thumbnailUrl: 'blob:test-thumb',
  metadata: {
    rawMetadata: {},
    parsedMetadata: {},
    normalizedMetadata: {
      prompt: `prompt for ${name}`,
      negativePrompt: 'low quality',
      model: 'model.safetensors',
      seed: 42,
      steps: 28,
      cfg_scale: 5,
      width: 512,
      height: 768,
    },
  },
  metadataString: '',
  lastModified: 1,
  models: [],
  loras: [],
  scheduler: '',
  fileType: 'image/png',
});

describe('ComfyUIWorkspace image viewer entry point', () => {
  let originalCreateObjectURL: typeof URL.createObjectURL | undefined;
  let originalRevokeObjectURL: typeof URL.revokeObjectURL | undefined;

  beforeEach(() => {
    localStorage.clear();
    promptMocks.save.mockReset().mockResolvedValue(undefined);
    useImageStore.getState().resetState();
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn();
      disconnect = vi.fn();
    });
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:preview-image'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn(async () => undefined),
      },
    });
    window.electronAPI = {
      ...(window.electronAPI ?? {}),
      copyTextToClipboard: vi.fn(async () => ({ success: true })),
      comfyUIViewOpen: vi.fn(async () => ({ success: true })),
      comfyUIViewHide: vi.fn(async () => ({ success: true })),
      comfyUIViewGetState: vi.fn(async () => ({ success: true, state: undefined })),
      onComfyUIViewStateChanged: vi.fn(() => () => undefined),
      onComfyUIViewLoadFailed: vi.fn(() => () => undefined),
    } as any;
  });

  afterEach(() => {
    cleanup();
    window.getSelection()?.removeAllRanges();
    vi.unstubAllGlobals();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: originalCreateObjectURL || vi.fn(() => 'blob:preview-image'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: originalRevokeObjectURL || vi.fn(),
    });
    vi.restoreAllMocks();
    delete window.electronAPI;
  });

  it('loads the original UI workflow from the source of a compacted image', async () => {
    const image = createImage('compacted');
    image.metadata = { ...image.metadata, _rawMetadataCompacted: true };
    const originalWorkflow = { nodes: [{ id: 8, type: 'CustomNode', pos: [300, 20] }], links: [] };
    const reparse = vi.spyOn(fileIndexer, 'reparseIndexedImage').mockResolvedValue({
      ...image,
      metadata: { ...image.metadata, workflow: JSON.stringify(originalWorkflow) },
    });
    const loadWorkflow = vi.fn().mockResolvedValue({ success: true });
    window.electronAPI.comfyUIViewLoadWorkflow = loadWorkflow;

    render(<ComfyUIWorkspace
      image={image}
      navigationImages={[image]}

      directoryPath="C:/synthetic"
      isActive={false}
      workflowLoadRequest={{ id: 1, imageId: image.id, title: image.name, preferNewTab: true }}
      onOpenQueue={vi.fn()}
      onOpenSettings={vi.fn()}
    />);

    await waitFor(() => expect(loadWorkflow).toHaveBeenCalledWith(expect.objectContaining({
      workflow: JSON.stringify(originalWorkflow),
      title: image.name,
      preferNewTab: true,
    })));
    expect(reparse).toHaveBeenCalledWith(image, 'C:/synthetic', { compactRawMetadata: false });
  });

  it('reports a missing original workflow without sending a generated graph to ComfyUI', async () => {
    const image = createImage('metadata-only');
    const loadWorkflow = vi.fn();
    window.electronAPI.comfyUIViewLoadWorkflow = loadWorkflow;

    render(<ComfyUIWorkspace
      image={image}
      navigationImages={[image]}

      isActive={false}
      workflowLoadRequest={{ id: 1, imageId: image.id, title: image.name, preferNewTab: true }}
      onOpenQueue={vi.fn()}
      onOpenSettings={vi.fn()}
    />);

    await waitFor(() => expect(useImageStore.getState().error).toBe('This image has no original ComfyUI workflow.'));
    expect(loadWorkflow).not.toHaveBeenCalled();
  });

  it('inspects on single click and opens the full image viewer on double click or Enter', () => {
    const image = createImage('alpha');
    const onInspectImage = vi.fn();
    const onViewFullMetadata = vi.fn();

    render(
      <ComfyUIWorkspace
        image={image}
        navigationImages={[image]}

        isActive={false}
        onOpenQueue={vi.fn()}
        onOpenSettings={vi.fn()}
        onInspectImage={onInspectImage}
        onViewFullMetadata={onViewFullMetadata}
      />,
    );

    const thumbnail = screen.getByRole('button', { name: /Inspect alpha\.png/i });
    fireEvent.contextMenu(thumbnail, { clientX: 40, clientY: 400 });
    const menu = screen.getByRole('button', { name: 'Inspect Asset' }).parentElement!;
    expect(menu.style.bottom).toBe(`${window.innerHeight - 400}px`);
    expect(menu.style.top).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Asset' }));
    expect(onViewFullMetadata).toHaveBeenCalledWith(image, [image]);
    onViewFullMetadata.mockClear();

    fireEvent.click(thumbnail);

    expect(onInspectImage).toHaveBeenCalledWith(image);
    expect(onViewFullMetadata).not.toHaveBeenCalled();

    fireEvent.doubleClick(thumbnail);

    expect(onViewFullMetadata).toHaveBeenCalledWith(image, [image]);

    onViewFullMetadata.mockClear();
    fireEvent.keyDown(thumbnail, { key: 'Enter' });

    expect(onViewFullMetadata).toHaveBeenCalledWith(image, [image]);
    expect(screen.queryByRole('dialog', { name: /Workspace image preview/i })).toBeNull();
  });

  it('saves node selections directly as untitled prompts or blocks without opening a form', async () => {
    let receive: (payload: { kind: 'prompt' | 'block'; text: string }) => void = () => {};
    const unsubscribe = vi.fn();
    window.electronAPI = { ...window.electronAPI, onComfyUISaveSelection: (callback: typeof receive) => { receive = callback; return unsubscribe; } } as never;
    const mutate = vi.spyOn(useSavedPromptStore.getState(), 'mutate').mockResolvedValue('saved');
    const image = createImage('node-selection');
    const view = render(<ComfyUIWorkspace image={image} isActive={false} onOpenQueue={vi.fn()} onOpenSettings={vi.fn()} />);
    const text = '  café\n<lora:test:1>  ';
    await act(async () => { receive({ kind: 'prompt', text }); });
    expect(mutate).toHaveBeenLastCalledWith({ action: 'create', kind: 'prompt', item: { positivePrompt: text } });
    expect(screen.getByText('Prompt saved.')).toBeTruthy();
    await act(async () => { receive({ kind: 'block', text }); });
    expect(mutate).toHaveBeenLastCalledWith({ action: 'create', kind: 'block', item: { text } });
    expect(screen.getByText('Block saved.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    view.unmount(); expect(unsubscribe).toHaveBeenCalled();
  });

  it('searches the complete workspace scope before virtualizing and preserves the query across tabs', () => {
    const images = Array.from({ length: 220 }, (_, index) => ({
      ...createImage(`image-${index}`),
      directoryId: index === 99 || index === 100 || index === 101 ? 'matching' : 'other',
      models: index === 99 || index === 100 || index === 101 ? ['aurora'] : [],
      tags: index === 100 ? ['synthwave'] : [],
    }));
    const onOpenCompare = vi.fn();
    const args = { image: images[0], navigationImages: images, isActive: false,
      onOpenQueue: vi.fn(), onOpenSettings: vi.fn(), onOpenCompare };
    const view = render(<ComfyUIWorkspace {...args} />);

    const search = screen.getByRole('searchbox', { name: 'Search library' });
    expect(screen.getByText('220 images')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Inspect image-100\.png/ })).toBeNull();
    fireEvent.change(search, { target: { value: 'IMAGE-100 aurora synthwave' } });
    expect(screen.getByRole('button', { name: /Inspect image-100\.png/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Models' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Library' }));
    expect((screen.getByRole('searchbox', { name: 'Search library' }) as HTMLInputElement).value).toBe('IMAGE-100 aurora synthwave');

    fireEvent.change(search, { target: { value: 'aurora' } });
    fireEvent.click(screen.getByRole('button', { name: 'Select image-99.png' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select image-101.png' }), { shiftKey: true });
    fireEvent.click(screen.getByRole('button', { name: 'Compare selected' }));
    expect(onOpenCompare).toHaveBeenCalledWith(images.slice(99, 102));
    fireEvent.change(search, { target: { value: 'absent' } });
    expect(screen.getByText('No matching images.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Compare selected' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search library' }));
    expect(screen.getByText('220 images')).toBeTruthy();

    view.rerender(<ComfyUIWorkspace {...args} selectedDirectoryId="matching" />);
    expect(screen.getByText('3 images')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'synthwave' } });
    expect(screen.getByText('1 image')).toBeTruthy();
    view.rerender(<ComfyUIWorkspace {...args} selectedDirectoryId="matching" applyLibraryFilters
      navigationImages={images.filter(candidate => candidate.id !== 'image-100')} />);
    expect(screen.getByText('No matching images.')).toBeTruthy();
  });

  it('restores the right panel and keeps browsing, selection ranges and viewer scope independent', () => {
    const leftImage = { ...createImage('left-image'), directoryId: 'left' };
    const rightImages = Array.from({ length: 3 }, (_, index) => ({
      ...createImage('right-' + index), directoryId: 'right',
    }));
    const directories = [{ id: 'left', name: 'Reference' }, { id: 'right', name: 'Renders' }] as NonNullable<React.ComponentProps<typeof ComfyUIWorkspace>['directories']>;
    const onViewFullMetadata = vi.fn();
    const onOpenCompare = vi.fn();
    const onInspectImage = vi.fn();
    const args = {
      image: leftImage, navigationImages: [leftImage, ...rightImages], filteredImages: rightImages.slice(0, 2),
      isActive: false, onOpenQueue: vi.fn(), onOpenSettings: vi.fn(), directories, onViewFullMetadata, onOpenCompare, onInspectImage,
    };
    const view = render(<ComfyUIWorkspace {...args} />);
    const toggle = screen.getByRole('button', { name: 'Right sidebar' });
    expect(screen.queryByRole('complementary', { name: 'Right sidebar' })).toBeNull();

    fireEvent.click(toggle);
    const left = within(screen.getByRole('complementary', { name: 'Left sidebar' }));
    const right = within(screen.getByRole('complementary', { name: 'Right sidebar' }));
    expect(right.getByRole('tab', { name: 'Prompt' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(left.getByRole('tab', { name: 'Prompt' }));
    fireEvent.click(right.getByRole('tab', { name: 'Library' }));
    expect(left.getByRole('tab', { name: 'Prompt' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(left.getByRole('tab', { name: 'Library' }));

    fireEvent.change(left.getByRole('combobox'), { target: { value: 'left' } });
    fireEvent.change(right.getByRole('combobox'), { target: { value: 'right' } });
    fireEvent.change(left.getByRole('searchbox'), { target: { value: 'left-image' } });
    expect(left.getByText('1 image')).toBeTruthy();
    expect(right.getByText('3 images')).toBeTruthy();
    expect(onInspectImage).not.toHaveBeenCalled();

    fireEvent.click(left.getByRole('button', { name: 'Select left-image.png' }));
    fireEvent.click(right.getByRole('button', { name: 'Select right-0.png' }));
    fireEvent.click(right.getByRole('button', { name: 'Select right-2.png' }), { shiftKey: true });
    fireEvent.click(right.getByRole('button', { name: 'Compare selected' }));
    expect(onOpenCompare).toHaveBeenCalledWith(rightImages);
    fireEvent.doubleClick(right.getByRole('button', { name: /^Inspect right-1\.png/ }));
    expect(onViewFullMetadata).toHaveBeenCalledWith(rightImages[1], rightImages);
    fireEvent.click(right.getByRole('checkbox', { name: 'Apply Library Filters' }));
    expect(right.getByText('2 images')).toBeTruthy();
    expect((left.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);

    fireEvent.click(right.getByRole('button', { name: 'Close right sidebar' }));
    fireEvent.click(toggle);
    expect((right.getByRole('combobox') as HTMLSelectElement).value).toBe('right');
    expect((left.getByRole('searchbox') as HTMLInputElement).value).toBe('left-image');

    view.unmount();
    render(<ComfyUIWorkspace {...args} />);
    expect(within(screen.getByRole('complementary', { name: 'Right sidebar' })).getByRole('tab', { name: 'Library' }).getAttribute('aria-selected')).toBe('true');
  });

  it('updates the embedded view bounds immediately when the right sidebar opens and closes', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => {
      const rightOpen = document.querySelector('aside[aria-label="Right sidebar"]:not([hidden])');
      return new DOMRect(324, 59, rightOpen ? 616 : 940, 696);
    });
    const setBounds = vi.fn().mockResolvedValue({ success: true });
    window.electronAPI.comfyUIViewSetBounds = setBounds;
    render(<ComfyUIWorkspace image={null} isActive onOpenQueue={vi.fn()} onOpenSettings={vi.fn()} />);
    const toggle = screen.getByRole('button', { name: 'Right sidebar' });
    fireEvent.click(toggle);
    expect(setBounds).toHaveBeenLastCalledWith({ bounds: { x: 324, y: 59, width: 616, height: 696 } });
    fireEvent.click(toggle);
    expect(setBounds).toHaveBeenLastCalledWith({ bounds: { x: 324, y: 59, width: 940, height: 696 } });
  });

  it('uses a temporary rail for one sidebar when the canvas has limited width', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(780);
    const image = createImage('reference');
    render(<ComfyUIWorkspace image={image} navigationImages={[image]} isActive={false}
      onOpenQueue={vi.fn()} onOpenSettings={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Right sidebar' }));
    const left = screen.getByRole('complementary', { name: 'Left sidebar' });
    const right = screen.getByRole('complementary', { name: 'Right sidebar' });
    expect(right.style.width).toBe('44px');
    expect(within(left).getByRole('searchbox')).toBeTruthy();

    fireEvent.click(within(right).getByRole('tab', { name: 'Library' }));
    expect(left.style.width).toBe('44px');
    expect(within(right).getByRole('searchbox')).toBeTruthy();
    const resize = screen.getByRole('separator', { name: 'Resize right sidebar' });
    fireEvent.keyDown(resize, { key: 'ArrowLeft' });
    expect(right.style.width).toBe('336px');
    fireEvent.click(within(left).getByRole('tab', { name: 'Library' }));
    expect(right.style.width).toBe('44px');
    expect(within(left).getByRole('searchbox')).toBeTruthy();
  });

  it('previews a thumbnail after a delay, supports pinning, and keeps keyboard activation available', async () => {
    vi.useFakeTimers();
    try {
      const image = createImage('portrait');
      const prompt = 'a long prompt '.repeat(80);
      image.metadata!.normalizedMetadata!.prompt = prompt;
      const noPrompt = createImage('wide');
      noPrompt.metadata!.normalizedMetadata!.prompt = '';
      const onViewFullMetadata = vi.fn();
      render(<ComfyUIWorkspace image={image} navigationImages={[image, noPrompt]} isActive={false}
        onOpenQueue={vi.fn()} onOpenSettings={vi.fn()} onViewFullMetadata={onViewFullMetadata} />);
      const thumbnail = screen.getByRole('button', { name: /^Inspect portrait\.png/ });
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 320, 340));
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(140);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(180);
      fireEvent.click(screen.getByRole('button', { name: 'Large thumbnails' }));
      expect(thumbnail.querySelector('img')?.parentElement?.className).toContain('w-[72px]');
      fireEvent.pointerEnter(thumbnail, { pointerType: 'mouse', clientX: 120, clientY: 90 });
      act(() => vi.advanceTimersByTime(249));
      expect(screen.queryByRole('group', { name: 'Preview' })).toBeNull();
      fireEvent.pointerMove(thumbnail, { pointerType: 'mouse', clientX: 140, clientY: 100 });
      act(() => vi.advanceTimersByTime(1));
      const hover = screen.getByRole('group', { name: 'Preview' });
      expect(within(hover).getByRole('img', { name: 'portrait.png' }).classList.contains('image-alpha-grid')).toBe(false);
      expect(hover.classList.contains('pointer-events-none')).toBe(true);
      expect(hover.querySelector('p')?.className).toContain('line-clamp-4');
      expect(hover.style.left).toBe('52px');
      expect(hover.style.top).toBe('62px');
      fireEvent.pointerMove(thumbnail, { pointerType: 'mouse', clientX: 400, clientY: 370 });
      expect(hover.style.left).toBe('148px');
      expect(hover.style.top).toBe('128px');

      const list = thumbnail.closest('.scrollbar-thin')!;
      vi.spyOn(list, 'scrollHeight', 'get').mockReturnValue(640);
      vi.spyOn(list, 'clientHeight', 'get').mockReturnValue(320);
      fireEvent.scroll(list, { target: { scrollTop: 10 } });
      expect(screen.queryByRole('group', { name: 'Preview' })).toBeNull();

      fireEvent.contextMenu(thumbnail, { clientX: 140, clientY: 100 });
      fireEvent.click(screen.getByRole('button', { name: 'Pin preview' }));
      const card = screen.getByRole('group', { name: 'Preview' });
      expect(card.querySelector('p')?.textContent).toBe(prompt.trim());
      await act(async () => { fireEvent.click(within(card).getByRole('button', { name: 'Copy Prompt' })); });
      expect(window.electronAPI.copyTextToClipboard).toHaveBeenCalledWith(prompt.trim());
      fireEvent.pointerLeave(card);
      act(() => vi.advanceTimersByTime(300));
      expect(screen.getByRole('group', { name: 'Preview' })).toBe(card);
      fireEvent.keyDown(within(card).getByRole('button', { name: 'Unpin preview' }), { key: 'Escape' });
      expect(screen.queryByRole('group', { name: 'Preview' })).toBeNull();

      const wide = screen.getByRole('button', { name: /^Inspect wide\.png/ });
      vi.spyOn(wide, 'matches').mockImplementation(selector => selector === ':focus-visible' || Element.prototype.matches.call(wide, selector));
      act(() => wide.focus());
      act(() => vi.advanceTimersByTime(250));
      expect(screen.getByRole('group', { name: 'Preview' }).querySelector('p')).toBeNull();
      fireEvent.keyDown(wide, { key: 'Tab' });
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Pin preview');
      fireEvent.keyDown(wide, { key: 'Enter' });
      expect(onViewFullMetadata).toHaveBeenCalledWith(noPrompt, [image, noPrompt]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('allows saving an image without embedded prompt text through authoritative shadow validation', async () => {
    const image = createImage('shadow-only');
    image.metadata!.normalizedMetadata!.prompt = '';
    image.metadata!.normalizedMetadata!.negativePrompt = '';
    promptMocks.save.mockResolvedValue({ status: 'saved' });
    render(<ComfyUIWorkspace image={image} navigationImages={[image]} isActive={false} directoryPath="C:/synthetic" onOpenQueue={vi.fn()} onOpenSettings={vi.fn()} />);
    fireEvent.contextMenu(screen.getByRole('button', { name: /Inspect shadow-only/ }));
    const button = screen.getByRole('button', { name: 'Save prompt' });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() => expect(promptMocks.save).toHaveBeenCalledWith(image, { directoryPath: 'C:/synthetic', readAuthoritativeShadow: true }));
  });

  it('delays inline delete with undo and cancels pending deletes on unmount', async () => {
    vi.useFakeTimers();
    try {
      const deleteSpy = vi.spyOn(FileOperations, 'deleteFiles').mockResolvedValue([{ success: true }]);
      const image = createImage('discard');
      const { unmount } = render(
        <ComfyUIWorkspace image={image} navigationImages={[image]} isActive={false} onOpenQueue={vi.fn()} onOpenSettings={vi.fn()} />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Delete discard.png' }));
      expect(deleteSpy).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Undo discard.png' }));
      act(() => vi.advanceTimersByTime(6000));
      expect(deleteSpy).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Delete discard.png' }));
      unmount();
      act(() => vi.advanceTimersByTime(6000));
      expect(deleteSpy).not.toHaveBeenCalled();

      render(
        <ComfyUIWorkspace image={image} navigationImages={[image]} isActive={false} onOpenQueue={vi.fn()} onOpenSettings={vi.fn()} />,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Delete discard.png' }));
      await act(async () => {
        vi.advanceTimersByTime(5000);
        await Promise.resolve();
      });
      expect(deleteSpy).toHaveBeenCalledTimes(1);
      expect(deleteSpy).toHaveBeenCalledWith([image]);
    } finally {
      vi.useRealTimers();
    }
  });

});
