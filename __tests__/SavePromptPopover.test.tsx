import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SavePromptButton from '../components/promptLibrary/SavePromptButton';
import { composeSavedPromptInput } from '../hooks/useSavePrompt';
import hotkeyManager from '../services/hotkeyManager';
import { useSavedPromptStore } from '../store/useSavedPromptStore';
import type { IndexedImage } from '../types';

const image = {
  id: 'synthetic', lastModified: 1,
  metadata: { normalizedMetadata: { prompt: 'Synthetic portrait', negativePrompt: 'Blur' } },
} as IndexedImage;
const input = composeSavedPromptInput(image, null);
const prompt = {
  ...input, id: 'saved', createdAt: 1, revision: 3,
  editor: { ...input.editor!, notes: 'Keep these notes', favorite: true },
};
const store = useSavedPromptStore.getState();

describe('Save Prompt control', () => {
  const save = vi.fn();
  const mutate = vi.fn();
  const remove = vi.fn();
  beforeEach(() => {
    vi.resetAllMocks();
    useSavedPromptStore.setState({
      prompts: [], blocks: [], folders: [{ id: 'portraits', name: 'Portraits' }],
      loadLibrary: vi.fn().mockResolvedValue(undefined),
      save, mutate, remove,
    });
    save.mockImplementation(async () => {
      useSavedPromptStore.setState({ prompts: [prompt] });
      return { status: 'saved', prompt };
    });
  });
  afterEach(() => {
    cleanup();
    useSavedPromptStore.setState(store);
  });

  function mount(onOpenLibrary = vi.fn()) {
    return render(<SavePromptButton image={image} positive={input.positivePrompt}
      negative={input.negativePrompt} options={{}} onOpenLibrary={onOpenLibrary} />);
  }

  it('persists first, confirms in the popover, and opens options without deleting', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Save prompt' }));
    const dialog = await screen.findByRole('dialog', { name: 'Prompt saved' });
    expect(within(dialog).getByLabelText('Title')).toHaveProperty('value', 'Synthetic portrait');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    expect(screen.getByRole('dialog', { name: 'Saved' })).toBeTruthy();
    expect(save).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('suspends viewer shortcuts while a popover control has focus and restores them on close', async () => {
    const viewerShortcut = vi.fn();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!hotkeyManager.areHotkeysPaused()) viewerShortcut(event.key);
    };
    window.addEventListener('keydown', handleKeyDown);
    try {
      mount();
      fireEvent.click(screen.getByRole('button', { name: 'Save prompt' }));
      const dialog = await screen.findByRole('dialog');
      const close = within(dialog).getByRole('button', { name: 'Close' });
      expect(document.activeElement).toBe(close);
      for (const key of ['ArrowLeft', 'ArrowRight', 'Delete']) fireEvent.keyDown(close, { key });
      expect(viewerShortcut).not.toHaveBeenCalled();

      fireEvent.keyDown(close, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.keyDown(window, { key: 'ArrowRight' });
      expect(viewerShortcut).toHaveBeenCalledWith('ArrowRight');
    } finally {
      window.removeEventListener('keydown', handleKeyDown);
    }
  });

  it('holds the draft on write failure and opens the exact item after retry', async () => {
    mutate.mockRejectedValueOnce(new Error('Synthetic write failure')).mockResolvedValue('saved');
    const open = vi.fn();
    mount(open);
    fireEvent.click(screen.getByRole('button', { name: 'Save prompt' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Title'), { target: { value: 'Synthetic editorial' } });
    fireEvent.change(within(dialog).getByLabelText('Prompt folder'), { target: { value: 'portraits' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '+ Tag' }));
    const tagInput = within(dialog).getByRole('textbox', { name: /search or create tag/i });
    fireEvent.change(tagInput, { target: { value: 'Studio' } });
    fireEvent.keyDown(tagInput, { key: 'Enter' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open in Library' }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    expect(within(dialog).getByLabelText('Title')).toHaveProperty('value', 'Synthetic editorial');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open in Library' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith(prompt.id));
    expect(mutate).toHaveBeenLastCalledWith({
      action: 'update', kind: 'prompt', expectedRevision: 3,
      item: { ...prompt, editor: { ...prompt.editor, title: 'Synthetic editorial', folderId: 'portraits', tags: ['studio'] } },
    });
  });

  it('requires an explicit confirmation to remove an existing prompt', async () => {
    useSavedPromptStore.setState({ prompts: [prompt] });
    remove.mockImplementation(async () => useSavedPromptStore.setState({ prompts: [] }));
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove from Prompt Library' }));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect((await screen.findByRole('status')).textContent).toBe('Prompt removed');
    expect(remove).toHaveBeenCalledWith(prompt.id);
  });

  it('opens the existing prompt when the save reports a duplicate', async () => {
    save.mockResolvedValueOnce({ status: 'already-saved', prompt });
    const open = vi.fn();
    useSavedPromptStore.setState({
      save: async value => {
        const result = await save(value);
        useSavedPromptStore.setState({ prompts: [result.prompt] });
        return result;
      },
    });
    mount(open);
    fireEvent.click(screen.getByRole('button', { name: 'Save prompt' }));
    const dialog = await screen.findByRole('dialog', { name: 'Already saved' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open in Library' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith(prompt.id));
    expect(save).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps the save action available when persistence fails', async () => {
    save.mockRejectedValueOnce(new Error('Synthetic write failure'));
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Save prompt' }));
    const alert = await screen.findByRole('alert');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('dialog', { name: 'Prompt saved' })).toBeTruthy();
    expect(save).toHaveBeenCalledTimes(2);
  });
});
