import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import PromptLibrary from '../components/PromptLibrary';
import { useSavedPromptStore } from '../store/useSavedPromptStore';
import { applyMutation, emptyEditor, makeDocument, snapshotBlock } from '../services/promptLibrary/core.mjs';
import { clearDraft, getDraft } from '../services/promptLibrary/sessionDraft';
import { usePromptBlockExtraction } from '../hooks/usePromptBlockExtraction';
import type { SavedPrompt, PromptBlock, PromptLibrarySnapshot } from '../types';
const mocks = vi.hoisted(() => ({ list: vi.fn(), mutate: vi.fn(), copy: vi.fn(), gate: vi.fn(), advanced: true }));
vi.mock('../services/savedPromptService', () => ({ listSavedPrompts: vi.fn(), listPromptLibrary: mocks.list, mutatePromptLibrary: mocks.mutate, removeSavedPrompt: vi.fn(), savePrompt: vi.fn(), subscribeSavedPromptChanges: vi.fn() }));
vi.mock('../hooks/useFeatureAccess', () => ({ useFeatureAccess: () => ({ canUseAdvancedPromptLibrary: mocks.advanced, showProModal: mocks.gate }) }));
vi.mock('../hooks/usePromptLibraryPreview', () => ({ usePromptLibraryPreview: () => ({ url: null, status: 'No preview' }), linkSessionPreview: vi.fn() }));
vi.mock('../utils/imageUtils', () => ({ copyTextToClipboard: mocks.copy }));
vi.mock('react-virtualized-auto-sizer', () => ({ default: ({ children }: { children: (dimensions: { width: number; height: number }) => React.ReactNode }) => children({ width: 500, height: 500 }) }));
const prompt = (id: string, text: string): SavedPrompt => ({ id, createdAt: 123, sourceCreatedAt: null, positivePrompt: text, negativePrompt: 'bad hands', textBasis: 'authored', source: null, revision: 1, updatedAt: 123, editor: { ...emptyEditor(), title: text } });
let data: PromptLibrarySnapshot;
beforeEach(() => {
  for (const key of ['imh-prompt-sidebar-open', 'imh-prompt-sidebar-width', 'imh-prompt-sidebar-filters', 'image-metahub-prompt-folders-expanded']) localStorage.removeItem(key);
  clearDraft(); data = { prompts: [prompt('one', 'Studio portrait'), prompt('two', 'Golden landscape')], blocks: [] };
  mocks.list.mockReset().mockImplementation(async () => data);
  mocks.mutate.mockReset().mockImplementation(async (command) => { const result = applyMutation(data, command); data = result; return result; });
  mocks.copy.mockReset().mockResolvedValue({ success: true }); mocks.gate.mockClear(); mocks.advanced = true;
  useSavedPromptStore.setState({ prompts: [], blocks: [], isLoading: false, error: null, selectedPromptId: null });
  Object.defineProperty(window, 'electronAPI', { value: undefined, configurable: true, writable: true });
});
afterEach(() => { cleanup(); clearDraft(); vi.restoreAllMocks(); });
async function editItem(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Open ${name}` }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
}
function fieldBlock(): PromptBlock {
  return { id: 'fields', text: 'She has {{color}} hair and is wearing {{clothes}}', createdAt: 1, revision: 1, editor: { ...emptyEditor(), title: 'Hair and clothes', tags: ['portrait'], variables: [
    { name: 'color', label: 'Color', type: 'text', required: true, defaultValue: '', options: ['red', 'blue'] },
    { name: 'clothes', label: 'Clothes', type: 'select', required: true, defaultValue: 'a dress', options: ['a dress', 'a jacket'] },
  ] } };
}
async function openFieldBlock() {
  render(<PromptLibrary onViewSource={vi.fn()} />);
  await screen.findByRole('button', { name: 'Open Studio portrait' });
  fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Open Hair and clothes' }));
}
describe('integrated Prompt Library', () => {
  it.each((['prompt', 'block'] as const).flatMap(kind => (['Edit', 'favorite', 'card favorite', 'card Edit'] as const).map(action => ({ kind, action }))))('waits for tag saves before $action on a $kind and uses the latest revision', async ({ kind, action }) => {
      data.blocks = [fieldBlock()];
      if (kind === 'block') await openFieldBlock();
      else { render(<PromptLibrary onViewSource={vi.fn()} />); fireEvent.click(await screen.findByRole('button', { name: 'Open Studio portrait' })); }
      let finish: () => void = () => {};
      mocks.mutate.mockImplementationOnce(command => new Promise(resolve => { finish = () => { data = applyMutation(data, command); resolve(data); }; }));
      fireEvent.click(screen.getByRole('button', { name: '+ Tag' }));
      fireEvent.change(screen.getByLabelText('Search or create tag'), { target: { value: 'new-tag' } });
      fireEvent.keyDown(screen.getByLabelText('Search or create tag'), { key: 'Enter' });
      await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
      const title = kind === 'block' ? 'Hair and clothes' : 'Studio portrait';
      if (action === 'Edit') fireEvent.click(screen.getByRole('button', { name: 'Edit content', exact: true }));
      else if (action === 'favorite') fireEvent.click(screen.getByRole('button', { name: 'Toggle favorite' }));
      else if (action === 'card favorite') fireEvent.click(screen.getByRole('button', { name: `Favorite ${title}` }));
      else { fireEvent.contextMenu(screen.getByRole('button', { name: `Open ${title}` }).closest('article')!); fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' })); }
      expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
      expect(mocks.mutate).toHaveBeenCalledTimes(1);
      await act(async () => { finish(); });
      const saved = () => (kind === 'block' ? data.blocks : data.prompts).find(item => item.id === (kind === 'block' ? 'fields' : 'one'))!;
      if (action.endsWith('Edit')) {
        const editor = await screen.findByRole('region', { name: 'Prompt editor' });
        expect(within(editor).getByRole('button', { name: 'Remove tag new-tag' })).toBeTruthy();
        expect(saved().revision).toBe(2);
      } else {
        await waitFor(() => expect(saved().revision).toBe(3));
        expect(saved().editor?.favorite).toBe(true);
        expect(mocks.mutate.mock.calls.map(([command]) => command.expectedRevision)).toEqual([1, 2]);
      }
      expect(saved().editor?.tags).toContain('new-tag');
      expect(screen.queryByRole('alert')).toBeNull();
    });
  it.each([true, false])('opens context-menu Edit from the latest block after suggestion saving, already finished=%s', async finishedBeforeClick => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    let finish: () => void = () => {};
    mocks.mutate.mockImplementationOnce(command => new Promise(resolve => { finish = () => { data = applyMutation(data, command); resolve(data); }; }));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Open Hair and clothes' }).closest('article')!);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    if (finishedBeforeClick) await act(async () => { finish(); });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    if (!finishedBeforeClick) {
      expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
      await act(async () => { finish(); });
    }
    await screen.findByRole('region', { name: 'Prompt editor' });
    expect((screen.getByLabelText('Suggested values for color') as HTMLTextAreaElement).value).toBe('green');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it.each([true, false])('composes from the latest block suggestions after saving, already finished=%s', async finishedBeforeClick => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    let finish: () => void = () => {};
    mocks.mutate.mockImplementationOnce(command => new Promise(resolve => { finish = () => { data = applyMutation(data, command); resolve(data); }; }));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Open Hair and clothes' }).closest('article')!);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    if (finishedBeforeClick) await act(async () => { finish(); });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to Compose' }));
    if (!finishedBeforeClick) {
      expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
      expect(getDraft()).toBeNull();
      await act(async () => { finish(); });
    }
    await screen.findByRole('region', { name: 'Prompt editor' });
    const snapshot = getDraft()?.draft.editor?.document?.positive.find(part => part.kind === 'block');
    expect(snapshot).toMatchObject({ blockId: 'fields', blockRevision: 2, variables: [
      { name: 'color', options: ['green'] }, { name: 'clothes', options: ['a dress', 'a jacket'] },
    ] });
    expect(data.blocks[0].editor.variables[0].options).toEqual(['green']);
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Color *')).toBeTruthy();
  });
  it.each([true, false])('searches from the latest card suggestions after saving, already finished=%s', async finishedBeforeClick => {
    data.blocks = [fieldBlock()];
    data.blocks[0].editor.variables[0].options = [];
    const findImages = vi.fn();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    render(<PromptLibrary onViewSource={vi.fn()} onFindImages={findImages} />);
    fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open Hair and clothes' }));
    let finish: () => void = () => {};
    mocks.mutate.mockImplementationOnce(command => new Promise(resolve => { finish = () => { data = applyMutation(data, command); resolve(data); }; }));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Open Hair and clothes' }).closest('article')!);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    if (finishedBeforeClick) await act(async () => { finish(); });
    random.mockClear();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Find images' }));
    if (!finishedBeforeClick) {
      expect(findImages).not.toHaveBeenCalled();
      expect(random).not.toHaveBeenCalled();
      await act(async () => { finish(); });
    }
    await waitFor(() => expect(findImages).toHaveBeenCalledWith('She has green hair and is wearing a dress'));
    expect(findImages).toHaveBeenCalledTimes(1);
    expect(random).toHaveBeenCalledTimes(2);
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it.each(['Add to Compose', 'Find images'])('cancels card action %s and preserves suggestions when saving fails', async action => {
    data.blocks = [fieldBlock()];
    const findImages = vi.fn();
    render(<PromptLibrary onViewSource={vi.fn()} onFindImages={findImages} />);
    fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open Hair and clothes' }));
    let fail: () => void = () => {};
    mocks.mutate.mockImplementationOnce(() => new Promise((_, reject) => { fail = () => reject(new Error('Disk full')); }));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Open Hair and clothes' }).closest('article')!);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('menuitem', { name: action }));
    await act(async () => { fail(); });
    expect(screen.getAllByText('Disk full').length).toBeGreaterThan(0);
    expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
    expect(getDraft()).toBeNull();
    expect(findImages).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Suggested values for color') as HTMLTextAreaElement).value).toBe('green');
    expect(screen.getByRole('button', { name: 'Retry saving color' })).toBeTruthy();
    expect(data.blocks[0].revision).toBe(1);
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
  });
  it.each(['card', 'close', 'tab', 'new'] as const)('waits for suggestion saving before navigating via %s and preserves retry after failure', async action => {
    data.blocks = [fieldBlock(), { ...fieldBlock(), id: 'other', editor: { ...fieldBlock().editor, title: 'Other block' } }]; await openFieldBlock();
    let fail: () => void = () => {};
    mocks.mutate.mockImplementationOnce(() => new Promise((_, reject) => { fail = () => reject(new Error('Disk full')); }));
    const navigate = () => {
      if (action === 'card') fireEvent.click(screen.getByRole('button', { name: 'Open Other block' }));
      else if (action === 'close') fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
      else if (action === 'tab') fireEvent.click(screen.getByRole('button', { name: 'Prompts', exact: true }));
      else fireEvent.click(screen.getByRole('button', { name: 'New block' }));
    };
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green\npurple' } }); fireEvent.blur(color);
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    navigate();
    expect(useSavedPromptStore.getState().selectedPromptId).toBe('fields');
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
    await act(async () => { fail(); });
    expect(screen.getAllByText('Disk full').length).toBeGreaterThan(0);
    expect((screen.getByLabelText('Suggested values for color') as HTMLTextAreaElement).value).toBe('green\npurple');
    expect(screen.getByRole('button', { name: 'Retry saving color' })).toBeTruthy();
    navigate();
    expect(useSavedPromptStore.getState().selectedPromptId).toBe('fields');
    expect(screen.getByRole('button', { name: 'Retry saving color' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry saving color' }));
    await waitFor(() => expect(data.blocks[0].editor.variables[0].options).toEqual(['green', 'purple']));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry saving color' })).toBeNull());
    navigate();
    expect(useSavedPromptStore.getState().selectedPromptId).toBe(action === 'card' ? 'other' : null);
    if (action === 'new') expect(screen.getByRole('region', { name: 'Prompt editor' })).toBeTruthy();
    else if (action === 'card') expect(within(screen.getByRole('button', { name: 'Edit title' })).getByText('Other block')).toBeTruthy();
    else expect(screen.queryByRole('region', { name: 'Prompt details' })).toBeNull();
  });
  it('executes only the last navigation request after chained field saves succeed', async () => {
    data.blocks = [fieldBlock(), ...['second', 'third'].map(id => ({ ...fieldBlock(), id, editor: { ...fieldBlock().editor, title: id } }))]; await openFieldBlock();
    const finishes: Array<() => void> = [];
    mocks.mutate.mockImplementation(command => new Promise(resolve => { finishes.push(() => { data = applyMutation(data, command); resolve(data); }); }));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    const clothes = screen.getByLabelText('Suggested values for clothes');
    fireEvent.change(clothes, { target: { value: 'a coat' } }); fireEvent.blur(clothes);
    fireEvent.click(screen.getByRole('button', { name: 'Open second' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open third' }));
    await waitFor(() => expect(finishes).toHaveLength(1));
    await act(async () => { finishes[0](); });
    expect(useSavedPromptStore.getState().selectedPromptId).toBe('fields');
    await waitFor(() => expect(finishes).toHaveLength(2));
    await act(async () => { finishes[1](); });
    await waitFor(() => expect(useSavedPromptStore.getState().selectedPromptId).toBe('third'));
    expect(data.blocks[0].editor.variables.map(variable => variable.options)).toEqual([['green'], ['a coat']]);
  });
  it('does not discard a failed field draft after a different field saves successfully', async () => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    mocks.mutate.mockRejectedValueOnce(new Error('Disk full'));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    await screen.findByRole('button', { name: 'Retry saving color' });
    const clothes = screen.getByLabelText('Suggested values for clothes');
    fireEvent.change(clothes, { target: { value: 'a coat' } }); fireEvent.blur(clothes);
    await waitFor(() => expect(data.blocks[0].editor.variables[1].options).toEqual(['a coat']));
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(screen.getByRole('button', { name: 'Retry saving color' })).toBeTruthy();
    expect((screen.getByLabelText('Suggested values for color') as HTMLTextAreaElement).value).toBe('green');
    expect(useSavedPromptStore.getState().selectedPromptId).toBe('fields');
  });
  it('allows leaving after a failed suggestion edit is reverted to the saved options', async () => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    mocks.mutate.mockRejectedValueOnce(new Error('Disk full'));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    await screen.findByRole('button', { name: 'Retry saving color' });
    fireEvent.change(color, { target: { value: 'red\nblue' } }); fireEvent.blur(color);
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    expect(screen.queryByRole('region', { name: 'Prompt details' })).toBeNull();
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
  });
  it('serializes suggestion saves behind pending tag saves too', async () => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    let finish: () => void = () => {};
    mocks.mutate.mockImplementationOnce(command => new Promise(resolve => { finish = () => { data = applyMutation(data, command); resolve(data); }; }));
    fireEvent.click(screen.getByRole('button', { name: '+ Tag' }));
      fireEvent.change(screen.getByLabelText('Search or create tag'), { target: { value: 'new-tag' } });
    fireEvent.keyDown(screen.getByLabelText('Search or create tag'), { key: 'Enter' });
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    await waitFor(() => expect(data.blocks[0].revision).toBe(3));
    expect(data.blocks[0].editor.tags).toContain('new-tag');
    expect(data.blocks[0].editor.variables[0].options).toEqual(['green']);
    expect(mocks.mutate.mock.calls.map(([command]) => command.expectedRevision)).toEqual([1, 2]);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it.each(['Edit', 'Toggle favorite'])('does not run %s when the pending tag save fails', async action => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    let fail: () => void = () => {};
    mocks.mutate.mockImplementationOnce(() => new Promise((_, reject) => { fail = () => reject(new Error('Disk full')); }));
    fireEvent.click(screen.getByRole('button', { name: '+ Tag' }));
      fireEvent.change(screen.getByLabelText('Search or create tag'), { target: { value: 'new-tag' } });
    fireEvent.keyDown(screen.getByLabelText('Search or create tag'), { key: 'Enter' });
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: action === 'Edit' ? 'Edit content' : action, exact: true }));
    await act(async () => { fail(); });
    expect(await screen.findByText('Disk full')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    expect(data.blocks[0].revision).toBe(1);
  });
  it.each([true, false])('finds images from suggested block values through the card menu and details, Pro=%s', async advanced => {
    mocks.advanced = advanced;
    data.blocks = [fieldBlock()];
    data.blocks[0].editor.variables[1].defaultValue = '';
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    const findImages = vi.fn();
    render(<PromptLibrary onViewSource={vi.fn()} onFindImages={findImages} />);
    fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    const card = await screen.findByRole('button', { name: 'Open Hair and clothes' });
    fireEvent.contextMenu(card.closest('article')!);
    random.mockClear();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Find images' }));
    expect(findImages).toHaveBeenLastCalledWith('She has blue hair and is wearing a jacket');
    expect(random).toHaveBeenCalledTimes(2);
    fireEvent.click(card);
    const find = screen.getByRole('button', { name: 'Find images' });
    expect((find as HTMLButtonElement).disabled).toBe(false);
    random.mockClear(); fireEvent.click(find);
    expect(findImages).toHaveBeenCalledTimes(2);
    expect(findImages).toHaveBeenLastCalledWith('She has blue hair and is wearing a jacket');
    expect(random).toHaveBeenCalledTimes(2);
    expect(mocks.mutate).not.toHaveBeenCalled(); expect(mocks.gate).not.toHaveBeenCalled();
    expect(data.blocks[0].text).toBe(fieldBlock().text);
  });
  it.each(['favorite', 'card favorite', 'tags'] as const)('waits for a pending suggestion save before changing %s', async action => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    let finish: () => void = () => {};
    mocks.mutate.mockImplementationOnce(command => new Promise(resolve => { finish = () => { data = applyMutation(data, command); resolve(data); }; }));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    if (action === 'favorite') fireEvent.click(screen.getByRole('button', { name: 'Toggle favorite' }));
    else if (action === 'card favorite') fireEvent.click(screen.getByRole('button', { name: 'Favorite Hair and clothes' }));
    else {
      fireEvent.click(screen.getByRole('button', { name: '+ Tag' }));
      fireEvent.change(screen.getByLabelText('Search or create tag'), { target: { value: 'new-tag' } });
      fireEvent.keyDown(screen.getByLabelText('Search or create tag'), { key: 'Enter' });
    }
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    await act(async () => { finish(); });
    await waitFor(() => expect(data.blocks[0].revision).toBe(3));
    expect(data.blocks[0].editor.variables[0].options).toEqual(['green']);
    expect(action !== 'tags' ? data.blocks[0].editor.favorite : data.blocks[0].editor.tags.includes('new-tag')).toBe(true);
    expect(mocks.mutate.mock.calls.map(([command]) => command.expectedRevision)).toEqual([1, 2]);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it.each(['prompt', 'block'] as const)('recovers an edited %s as a copy after its card is deleted', async kind => {
    data.blocks = [fieldBlock()];
    if (kind === 'block') { await openFieldBlock(); fireEvent.click(screen.getByRole('button', { name: 'Edit content' })); }
    else { render(<PromptLibrary onViewSource={vi.fn()} />); await editItem('Studio portrait'); }
    fireEvent.change(screen.getByLabelText(kind === 'block' ? 'Block text' : 'Prompt'), { target: { value: 'Draft to keep' } });
    const oldId = kind === 'block' ? 'fields' : 'one';
    const title = kind === 'block' ? 'Hair and clothes' : 'Studio portrait';
    act(() => {
      data = {
        ...data,
        prompts: data.prompts.filter(item => item.id !== oldId),
        blocks: data.blocks.filter(item => item.id !== oldId),
      };
      useSavedPromptStore.setState({ prompts: data.prompts, blocks: data.blocks });
    });
    await screen.findByText('This saved item was deleted. Save a copy to keep your draft.');
    expect((screen.getByLabelText(kind === 'block' ? 'Block text' : 'Prompt') as HTMLTextAreaElement).value).toBe('Draft to keep');
    expect((screen.getByRole('button', { name: kind === 'block' ? 'Save block' : 'Save', exact: true }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save as a copy' }));
    await screen.findByRole('region', { name: 'Prompt details' });
    const saved = (kind === 'block' ? data.blocks : data.prompts).find(item => item.editor?.title === title)!;
    expect(saved.id).not.toBe(oldId);
    expect('text' in saved ? saved.text : saved.positivePrompt).toBe('Draft to keep');
    expect((kind === 'block' ? data.blocks : data.prompts).some(item => item.id === oldId)).toBe(false);
  });
  it.each(['prompt', 'block'] as const)('edits a saved %s in the dedicated editor and returns to its details', async kind => {
    data.blocks = [fieldBlock()];
    if (kind === 'block') await openFieldBlock();
    else { render(<PromptLibrary onViewSource={vi.fn()} />); fireEvent.click(await screen.findByRole('button', { name: 'Open Studio portrait' })); }
    const panel = screen.getByLabelText('Selected library item');
    const panelClass = panel.className;
    fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
    expect(screen.getByRole('region', { name: 'Prompt editor' })).toBeTruthy();
    expect(screen.queryByLabelText('Selected library item')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    const content = screen.getByLabelText(kind === 'block' ? 'Block text' : 'Prompt');
    fireEvent.change(content, { target: { value: 'Edited in place' } });
    fireEvent.keyDown(content, { key: 's', ctrlKey: true });
    await screen.findByRole('region', { name: 'Prompt details' });
    expect(screen.getByLabelText('Selected library item').className).toBe(panelClass);
    expect(kind === 'block' ? data.blocks[0].text : data.prompts.find(entry => entry.id === 'one')!.positivePrompt).toBe('Edited in place');
  });
  it('shows editable suggestions immediately and saves quick edits to separate fields without overwriting either', async () => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    const color = screen.getByLabelText('Suggested values for color');
    const clothes = screen.getByLabelText('Suggested values for clothes');
    expect((color as HTMLTextAreaElement).value).toBe('red\nblue');
    expect((clothes as HTMLTextAreaElement).value).toBe('a dress\na jacket');
    fireEvent.change(color, { target: { value: 'green\npurple' } });
    expect(mocks.mutate).not.toHaveBeenCalled();
    fireEvent.blur(color, { relatedTarget: clothes });
    fireEvent.change(clothes, { target: { value: 'a coat\na suit' } });
    fireEvent.blur(clothes);
    await waitFor(() => expect(data.blocks[0].revision).toBe(3));
    expect(data.blocks[0].editor.variables.map(field => field.options)).toEqual([['green', 'purple'], ['a coat', 'a suit']]);
    expect(data.blocks[0].text).toBe(fieldBlock().text);
    expect(data.blocks[0].editor.tags).toEqual(['portrait']);
    expect(data.blocks[0].editor.variables[1].defaultValue).toBe('a dress');
    expect(mocks.mutate.mock.calls.map(([command]) => command.expectedRevision)).toEqual([1, 2]);
    expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
  });
  it('keeps failed suggestion edits visible and lets the user retry without entering Edit', async () => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    mocks.mutate.mockRejectedValueOnce(new Error('Disk full'));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    await screen.findByRole('alert');
    expect((color as HTMLTextAreaElement).value).toBe('green');
    expect(data.blocks[0].editor.variables[0].options).toEqual(['red', 'blue']);
    fireEvent.click(screen.getByRole('button', { name: 'Retry saving color' }));
    await waitFor(() => expect(data.blocks[0].editor.variables[0].options).toEqual(['green']));
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('keeps an external field change instead of silently overwriting it with a local suggestion edit', async () => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'local green' } });
    const updated = structuredClone(data.blocks[0]); updated.revision = 2; updated.editor.variables[0].options = ['external blue'];
    act(() => { data.blocks = [updated]; useSavedPromptStore.setState({ blocks: [updated] }); });
    fireEvent.blur(color);
    expect(await screen.findByText(/This field changed elsewhere/)).toBeTruthy();
    expect((color as HTMLTextAreaElement).value).toBe('local green');
    expect(data.blocks[0].editor.variables[0].options).toEqual(['external blue']);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it('waits for a suggestion save before opening Edit with the latest revision', async () => {
    data.blocks = [fieldBlock()]; await openFieldBlock();
    let finish: () => void = () => {};
    mocks.mutate.mockImplementationOnce(command => new Promise(resolve => { finish = () => { data = applyMutation(data, command); resolve(data); }; }));
    const color = screen.getByLabelText('Suggested values for color');
    fireEvent.change(color, { target: { value: 'green' } }); fireEvent.blur(color);
    fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
    expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
    await waitFor(() => expect(mocks.mutate).toHaveBeenCalledTimes(1));
    await act(async () => { finish(); });
    await screen.findByRole('region', { name: 'Prompt editor' });
    expect((screen.getByLabelText('Suggested values for color') as HTMLTextAreaElement).value).toBe('green');
    expect(screen.queryByText(/This item changed in another window/)).toBeNull();
  });
  it('finds images from the card menu and opened details without changing the saved prompt', async () => {
    const findImages = vi.fn();
    render(<PromptLibrary onViewSource={vi.fn()} onFindImages={findImages} />);
    const card = await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.contextMenu(card.closest('article')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Find images' }));
    expect(findImages).toHaveBeenLastCalledWith('Studio portrait');
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(card);
    fireEvent.click(screen.getByRole('button', { name: 'Find images' }));
    expect(findImages).toHaveBeenCalledTimes(2);
    expect(findImages).toHaveBeenLastCalledWith('Studio portrait');
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it('opens templates to fill required values before finding images, including on Free', async () => {
    mocks.advanced = false;
    data.prompts[0].editor!.title = 'Template';
    data.prompts[0].editor!.document = { ...makeDocument('Hello {{subject}}'), mode: 'template', variables: [{ name: 'subject', label: 'Subject', type: 'text', required: true, defaultValue: '', options: [] }] };
    const findImages = vi.fn();
    render(<PromptLibrary onViewSource={vi.fn()} onFindImages={findImages} />);
    fireEvent.contextMenu((await screen.findByRole('button', { name: 'Open Template' })).closest('article')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Find images' }));
    expect(findImages).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Find images' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Subject *'), { target: { value: 'world' } });
    fireEvent.click(screen.getByRole('button', { name: 'Find images' }));
    expect(findImages).toHaveBeenLastCalledWith('Hello world');
    expect(mocks.gate).not.toHaveBeenCalled();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it('opens an optional-only template when its compiled search text is empty', async () => {
    data.prompts[0].editor!.title = 'Optional template';
    data.prompts[0].editor!.document = { ...makeDocument('{{subject}}'), mode: 'template', variables: [{ name: 'subject', label: 'Subject', type: 'text', required: false, defaultValue: '', options: [] }] };
    const findImages = vi.fn();
    render(<PromptLibrary onViewSource={vi.fn()} onFindImages={findImages} />);
    fireEvent.contextMenu((await screen.findByRole('button', { name: 'Open Optional template' })).closest('article')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Find images' }));
    expect(findImages).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Find images' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'portrait' } });
    fireEvent.click(screen.getByRole('button', { name: 'Find images' }));
    expect(findImages).toHaveBeenCalledWith('portrait');
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it.each(['', '   \n\t '])('finds images using negative text when positive text is blank (%j)', async (positive) => {
    data.prompts[0].positivePrompt = positive;
    const findImages = vi.fn();
    render(<PromptLibrary onViewSource={vi.fn()} onFindImages={findImages} />);
    const card = await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.contextMenu(card.closest('article')!);
    expect((screen.getByRole('menuitem', { name: 'Find images' }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Find images' }));
    expect(findImages).toHaveBeenCalledWith('bad hands');
    fireEvent.click(card);
    fireEvent.click(screen.getByRole('button', { name: 'Find images' }));
    expect(findImages).toHaveBeenCalledWith('bad hands');
    expect(findImages).toHaveBeenCalledTimes(2);
  });
  it('lets saved legacy Options fields use custom text and random suggestions without changing the saved prompt', async () => {
    data.prompts[0].editor!.document = { ...makeDocument('A {{color}} car'), mode: 'template', variables: [
      { name: 'color', label: 'Color', type: 'select', defaultValue: 'red', required: true, options: ['red', 'green', 'blue'] },
    ] };
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.99);
    try {
      render(<PromptLibrary onViewSource={vi.fn()} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Open Studio portrait' }));
      const input = screen.getByRole('combobox', { name: 'Color *' });
      fireEvent.change(input, { target: { value: 'burgundy' } });
      fireEvent.click(screen.getByRole('button', { name: 'Copy prompt' }));
      await waitFor(() => expect(mocks.copy).toHaveBeenLastCalledWith('A burgundy car'));
      fireEvent.click(screen.getByRole('button', { name: 'Randomize Color' }));
      fireEvent.click(screen.getByRole('button', { name: 'Copy prompt' }));
      await waitFor(() => expect(mocks.copy).toHaveBeenLastCalledWith('A blue car'));
      expect(random).toHaveBeenCalledTimes(1);
      expect(mocks.mutate).not.toHaveBeenCalled();
    } finally { random.mockRestore(); }
  });
  it('selects cards in list and grid without opening details or toggling twice', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select card Studio portrait' }));
    expect((screen.getByLabelText('Select Studio portrait') as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByRole('region', { name: 'Prompt details' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Select Studio portrait'));
    expect((screen.getByLabelText('Select Studio portrait') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Select card Studio portrait' }).closest('article')!);
    expect((screen.getByLabelText('Select Studio portrait') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select card Studio portrait' }));
    expect((screen.getByLabelText('Select Studio portrait') as HTMLInputElement).checked).toBe(false);
    expect(mocks.mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Done selecting' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Studio portrait' }));
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
  });
  it('opens details without the content editor and keeps favorite changes independent of editing', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Studio portrait' }));
    expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    expect(mocks.mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Toggle favorite' }));
    await waitFor(() => expect(data.prompts.find(p => p.id === 'one')?.editor?.favorite).toBe(true));
    expect(data.prompts.find(p => p.id === 'one')?.positivePrompt).toBe('Studio portrait');
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
  });
  it('shows real card information without placeholder titles or unknown-model noise', async () => {
    data.prompts[0].editor!.title = '';
    data.prompts[1].editor!.metadata.model = 'Flux';
    render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    expect(screen.queryByText(/Untitled prompt/i)).toBeNull();
    expect(screen.getByText('Studio portrait')).toBeTruthy();
    expect(screen.getByText('Flux')).toBeTruthy();
    expect(screen.queryByText(/Unknown model/)).toBeNull();
    expect(screen.queryByText(/^prompt ·/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
    expect(screen.getAllByRole('button', { name: 'Open Studio portrait' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Open Golden landscape' })).toHaveLength(1);
    expect(screen.queryByText(/Untitled prompt/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Studio portrait' }));
    expect(within(screen.getByRole('button', { name: 'Edit title' })).getByText('Untitled prompt')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add a title/ })).toBeNull();
  });
  it('discards only the draft when cancelling an edit', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />); await editItem('Studio portrait');
    fireEvent.click(screen.getByRole('button', { name: 'Show result' }));
    expect(screen.getByRole('complementary', { name: 'Composition result' })).toBeTruthy();
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Composition result' })).getByRole('button', { name: 'Close' }));
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'changed draft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Unsaved changes' })).getByRole('button', { name: 'Discard' }));
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
    expect(data.prompts.find(p => p.id === 'one')?.positivePrompt).toBe('Studio portrait');
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it('reveals bulk selection on demand and applies normalized tag chips to chosen items', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    expect(screen.queryByLabelText('Select Studio portrait')).toBeNull();
    expect(screen.queryByText('0 selected')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    fireEvent.click(screen.getByLabelText('Select Studio portrait'));
    fireEvent.click(screen.getByRole('button', { name: '+ Tag' }));
    fireEvent.change(screen.getByLabelText('Search or create tag'), { target: { value: ' Lighting ' } });
    fireEvent.keyDown(screen.getByLabelText('Search or create tag'), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Add tags' }));
    await waitFor(() => expect(data.prompts.find(p => p.id === 'one')?.editor?.tags).toEqual(['lighting']));
    expect(data.prompts.find(p => p.id === 'two')?.editor?.tags).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(screen.queryByLabelText('Select Studio portrait')).toBeNull();
  });
  it('filters using independent tag and model groups and resets without leaving details', async () => {
    data.prompts[0].editor!.tags = ['portrait']; data.prompts[0].editor!.metadata.model = 'Flux';
    data.prompts[1].editor!.tags = ['landscape'];
    render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Studio portrait' }));
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const panel = screen.getByRole('complementary', { name: 'Prompt filters' });
    fireEvent.click(within(panel).getByRole('button', { name: 'landscape' }));
    expect(screen.queryByRole('button', { name: 'Open Studio portrait' })).toBeNull();
    fireEvent.click(within(panel).getByLabelText('Flux'));
    expect(screen.getByText('No matching prompts')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByRole('button', { name: 'Open Studio portrait' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
  });
  it('inserts a block through the searchable picker and preserves its snapshot', async () => {
    data.blocks = [{ id: 'light', createdAt: 1, updatedAt: 1, revision: 3, text: 'soft light', editor: { ...emptyEditor(), title: 'Studio light', category: 'Lighting', tags: ['soft'] } }];
    render(<PromptLibrary onViewSource={vi.fn()} />); await editItem('Studio portrait');
    fireEvent.click(screen.getByRole('button', { name: 'Compose with blocks' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add positive blocks' }));
    const dialog = screen.getByRole('dialog', { name: 'Choose prompt blocks' });
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'missing' } });
    expect(within(dialog).getByText('No matching blocks.')).toBeTruthy();
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'soft' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Studio light/ }));
    expect(mocks.mutate).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add 1 block' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Final prompt preview' })).getByText('Studio portrait, soft light')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(data.prompts.find(p => p.id === 'one')?.editor?.document?.positive[1]).toMatchObject({ text: 'soft light', blockRevision: 3, blockId: 'light' }));
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
  });
  it('opens a new unsaved composition from the Blocks context menu', async () => {
    data.blocks = [{ id: 'light', createdAt: 1, revision: 2, text: 'soft light', editor: { ...emptyEditor(), title: 'Lighting' } }];
    render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    const card = await screen.findByRole('button', { name: 'Open Lighting' });
    fireEvent.contextMenu(card.closest('article')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to Compose' }));
    expect(screen.getByRole('button', { name: 'Compose with blocks' }).getAttribute('aria-pressed')).toBe('true');
    expect(within(screen.getByRole('region', { name: 'Final prompt preview' })).getByText('soft light')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save', exact: true }) as HTMLButtonElement).disabled).toBe(false);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it('requires a missing legacy field when composing from the card menu', async () => {
    const legacy: PromptBlock = { id: 'legacy', createdAt: 1, revision: 2, text: 'portrait of {{subject}}', editor: { ...emptyEditor(), title: 'Legacy' } };
    data.blocks = [legacy];
    const before = structuredClone(legacy);
    render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    fireEvent.contextMenu((await screen.findByRole('button', { name: 'Open Legacy' })).closest('article')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to Compose' }));
    await screen.findByRole('region', { name: 'Prompt editor' });
    expect(getDraft()?.draft.editor?.document).toMatchObject({ mode: 'template', positive: [
      { blockId: 'legacy', blockRevision: 2, variables: [{ name: 'subject', required: true }] },
    ] });
    expect((screen.getByRole('button', { name: 'Copy prompt' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('subject *'), { target: { value: 'fox' } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy prompt' }));
    await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith('portrait of fox'));
    expect(data.blocks[0]).toEqual(before);
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it('keeps a card-menu composition plain when all saved block fields are inactive', async () => {
    const stale = fieldBlock(); stale.text = 'soft light'; data.blocks = [stale];
    render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    fireEvent.contextMenu((await screen.findByRole('button', { name: 'Open Hair and clothes' })).closest('article')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to Compose' }));
    await screen.findByRole('region', { name: 'Prompt editor' });
    expect(getDraft()?.draft.editor?.document).toMatchObject({ mode: 'plain', positive: [{ text: 'soft light', variables: [] }] });
    expect(screen.queryByText('Fill values')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Copy prompt' }));
    await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith('soft light'));
    expect(data.blocks[0].editor.variables).toHaveLength(2);
  });
  it('omits stale card-menu fields so a later active definition can be added without a false conflict', async () => {
    const mixed = fieldBlock(); mixed.text = '{{clothes}}'; data.blocks = [mixed];
    render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    fireEvent.contextMenu((await screen.findByRole('button', { name: 'Open Hair and clothes' })).closest('article')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add to Compose' }));
    await screen.findByRole('region', { name: 'Prompt editor' });
    expect(getDraft()?.draft.editor?.document?.positive[0].variables).toEqual([mixed.editor.variables[1]]);
    const active: PromptBlock = { ...mixed, id: 'new-color', text: '{{color}}', editor: { ...mixed.editor, title: 'New color', variables: [{ ...mixed.editor.variables[0], defaultValue: 'green' }] } };
    act(() => useSavedPromptStore.setState({ blocks: [mixed, active] }));
    fireEvent.click(screen.getByRole('button', { name: 'Add positive blocks' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add block New color' }));
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 block' }));
    expect(within(screen.getByRole('region', { name: 'Final prompt preview' })).getByText('a dress, green')).toBeTruthy();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it('offers explicit selected, filtered and entire-library export scopes', async () => {
    data.blocks = [{ id: 'block', createdAt: 1, updatedAt: 1, revision: 1, text: 'soft light', editor: emptyEditor() }];
    render(<PromptLibrary onViewSource={vi.fn()} />); await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.click(screen.getByRole('button', { name: 'Select' })); fireEvent.click(screen.getByLabelText('Select Studio portrait'));
    fireEvent.click(screen.getByRole('button', { name: 'Export selected' }));
    const dialog = screen.getByRole('dialog', { name: 'Import and export prompts' });
    expect(within(dialog).getByText(/1 prompts and 0 blocks/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Export scope'), { target: { value: 'filtered' } });
    expect(within(dialog).getByText(/2 prompts and 0 blocks/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Export scope'), { target: { value: 'library' } });
    expect(within(dialog).getByText(/2 prompts and 1 blocks/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import' }));
    expect(within(dialog).getByLabelText('Import styles.csv or Prompt Library JSON')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Export file' })).toBeNull();
  });
  it('copies literal blocks and keeps node-only drag out of the library, including on Free', async () => {
    mocks.advanced = false;
    const template = 'She has {{color}} hair and is wearing {{clothes}}';
    data.blocks = [{ id: 'synthetic-template', text: template, createdAt: 1, revision: 1, editor: { ...emptyEditor(), title: 'Hair and clothes', variables: [
      { name: 'color', label: 'Color', type: 'text', required: true, defaultValue: '', options: ['red', 'blue'] },
      { name: 'clothes', label: 'Clothes', type: 'select', required: true, defaultValue: '', options: ['a dress', 'a jacket'] },
    ] } }];
    render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    const card = await screen.findByRole('button', { name: 'Open Hair and clothes' });
    expect(card.closest('article')!.draggable).toBe(false);
    fireEvent.contextMenu(card.closest('article')!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy text' }));
    await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith(template));
    fireEvent.click(card);
    expect(screen.queryByText('Fill values')).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy block' })); });
    expect(mocks.copy).toHaveBeenLastCalledWith(template);
    expect(screen.queryByLabelText('Drag to node')).toBeNull();
    expect(screen.queryByText(/Drag to a node/)).toBeNull();
    expect(screen.getByRole('region', { name: 'Final prompt preview' }).parentElement!.draggable).toBe(false);
    expect(screen.getByLabelText('Suggested values for color').matches(':disabled')).toBe(true);
    expect(data.blocks[0].text).toBe(template);
    expect(mocks.mutate).not.toHaveBeenCalled(); expect(mocks.gate).not.toHaveBeenCalled();
  });
  it('shows an empty state and disables Random', async () => {
    data.prompts = []; render(<PromptLibrary onViewSource={vi.fn()} />);
    expect(await screen.findByText('No saved prompts yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Library tools' }));
    expect((screen.getByRole('button', { name: 'Random' }) as HTMLButtonElement).disabled).toBe(true);
  });
  it('searches metadata and negative text, restores the query after editing, and copies both channels', async () => {
    data.prompts[0].editor!.metadata.model = 'Flux'; render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'flux "bad hands"' } });
    expect(screen.queryByRole('button', { name: 'Open Golden landscape' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open Studio portrait' }));
    expect(screen.queryByLabelText('Prompt')).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Prompt details' })).getByText('bad hands')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Copy both' }));
    await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith('Studio portrait\nNegative prompt: bad hands'));
    fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My portrait' } }); fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByRole('button', { name: 'Open My portrait' });
    expect(screen.getByRole('searchbox')).toHaveProperty('value', 'flux "bad hands"');
    expect(data.prompts.find((p) => p.id === 'one')?.revision).toBe(2);
  });
  it('creates a negative-only prompt on Free and gates advanced creation', async () => {
    mocks.advanced = false; render(<PromptLibrary onViewSource={vi.fn()} />); fireEvent.click(screen.getByRole('button', { name: 'New prompt' }));
    expect(screen.queryByLabelText('Negative prompt')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add negative' }));
    fireEvent.change(screen.getByLabelText('Negative prompt'), { target: { value: 'negative only' } }); expect((screen.getByRole('button', { name: 'Add field', hidden: true }) as HTMLButtonElement).disabled).toBe(true); fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(data.prompts.some((p) => p.positivePrompt === '' && p.negativePrompt === 'negative only')).toBe(true));
  });
  it('opens details after a single pointer click on an editable card', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />);
    const card = await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.click(card, { detail: 1 });
    expect(screen.queryByRole('region', { name: 'Prompt details' })).toBeNull();
    expect(await screen.findByRole('region', { name: 'Prompt details' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
  });
  it('guards leaving with Escape and restores the grid after saving', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.click(screen.getByRole('button', { name: 'Grid view' }));
    const card = screen.getByRole('button', { name: 'Open Studio portrait' });
    fireEvent.click(card, { detail: 1 });
    expect(screen.queryByRole('region', { name: 'Prompt details' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open Studio portrait' })).toBe(card);
    fireEvent.click(card, { detail: 2 });
    fireEvent.doubleClick(card, { detail: 2 });
    const title = await screen.findByLabelText('Title');
    fireEvent.change(title, { target: { value: 'Changed' } });
    fireEvent.keyDown(title, { key: 'Escape' });
    const dialog = screen.getByRole('dialog', { name: 'Unsaved changes' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(title).toHaveProperty('value', 'Changed');
    fireEvent.keyDown(title, { key: 'Escape' });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    await screen.findByRole('region', { name: 'Prompt details' });
    expect(screen.getByRole('button', { name: 'Grid view' }).getAttribute('aria-pressed')).toBe('true');
    expect(data.prompts.find((p) => p.id === 'one')?.editor?.title).toBe('Changed');
  });
  it('restores the virtual list scroll offset after closing the editor', async () => {
    data.prompts = Array.from({ length: 30 }, (_, index) => ({
      ...prompt('scroll-' + index, 'Scroll item ' + index),
      createdAt: 100 - index,
    }));
    render(<PromptLibrary onViewSource={vi.fn()} />);
    const card = await screen.findByRole('button', { name: 'Open Scroll item 0' });
    const list = card.closest<HTMLElement>('div[style*="will-change"]')!;
    Object.defineProperties(list, { clientHeight: { value: 500 }, scrollHeight: { value: 3360 } });
    fireEvent.scroll(list, { target: { scrollTop: 224 } });
    await editItem('Scroll item 2');
    fireEvent.click(within(screen.getByRole('region', { name: 'Prompt editor' })).getByRole('button', { name: 'Cancel' }));
    const restored = await screen.findByRole('button', { name: 'Open Scroll item 2' });
    expect(restored.closest<HTMLElement>('div[style*="will-change"]')?.scrollTop).toBe(224);
  });
  it('saves a copy from the keyboard and offers to locate it outside the current search', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'bad hands' } });
    await editItem('Studio portrait');
    const title = screen.getByLabelText('Title');
    fireEvent.change(title, { target: { value: 'Variant' } });
    fireEvent.change(screen.getByLabelText('Negative prompt'), { target: { value: 'soft blur' } });
    fireEvent.keyDown(title, { key: 'S', ctrlKey: true, shiftKey: true });
    const locate = await screen.findByRole('button', { name: 'Open Variant Copy' });
    expect(screen.getByRole('searchbox')).toHaveProperty('value', 'bad hands');
    expect(data.prompts.find(p => p.id === 'one')?.editor?.title).toBe('Studio portrait');
    expect(data.prompts.find(p => p.editor?.title === 'Variant Copy')?.negativePrompt).toBe('soft blur');
    fireEvent.click(locate);
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
  });
  it('recovers unsaved edits when the Library section remounts', async () => {
    const view = render(<PromptLibrary onViewSource={vi.fn()} />); await editItem('Studio portrait');
    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'draft only' } }); view.unmount(); render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('region', { name: 'Prompt editor' }); expect((screen.getByLabelText('Prompt') as HTMLTextAreaElement).value).toBe('draft only'); expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it.each(['Save', 'Discard', 'Cancel'] as const)('guards a restored block draft when opening a Canvas source: %s', async action => {
    data.blocks = [fieldBlock()];
    const view = render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    await editItem('Hair and clothes');
    fireEvent.change(screen.getByLabelText('Block text'), { target: { value: 'Unsaved block text' } });
    view.unmount();

    render(<PromptLibrary onViewSource={vi.fn()} sourcePromptId="two" />);
    const dialog = await screen.findByRole('dialog', { name: 'Unsaved changes' });
    expect((screen.getByLabelText('Block text') as HTMLTextAreaElement).value).toBe('Unsaved block text');
    expect(useSavedPromptStore.getState().selectedPromptId).toBe('fields');
    fireEvent.click(within(dialog).getByRole('button', { name: action }));

    if (action === 'Cancel') {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(getDraft()?.draft.text).toBe('Unsaved block text');
      expect(useSavedPromptStore.getState().selectedPromptId).toBe('fields');
    } else {
      await screen.findByRole('region', { name: 'Prompt details' });
      expect(useSavedPromptStore.getState().selectedPromptId).toBe('two');
      expect(getDraft()).toBeNull();
    }
    expect(data.blocks[0].text).toBe(action === 'Save' ? 'Unsaved block text' : fieldBlock().text);
    expect(mocks.mutate).toHaveBeenCalledTimes(action === 'Save' ? 1 : 0);
  });
  it('reveals a save failure while preserving the draft and cancelling pending navigation', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />); await editItem('Studio portrait');
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Draft' } });
    mocks.mutate.mockRejectedValueOnce(new Error('Disk full'));
    fireEvent.keyDown(screen.getByLabelText('Title'), { key: 'Escape' });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }));
    await screen.findByText('Disk full'); expect(screen.queryByRole('dialog')).toBeNull();
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Draft');
    expect(data.prompts[0].editor?.title).toBe('Studio portrait');
  });
  it('gates bulk and structure edits but retains metadata editing and template filling on Free', async () => {
    mocks.advanced = false; const editor = emptyEditor(); editor.title = 'Template'; editor.document = { ...makeDocument('Hello {{subject}}'), mode: 'template', variables: [{ name: 'subject', label: 'Subject', type: 'text', required: true, defaultValue: '', options: [] }] };
    data.prompts[0].editor = editor; data.prompts[0].positivePrompt = 'Hello {{subject}}'; render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Template' })); fireEvent.change(screen.getByLabelText('Subject *'), { target: { value: 'world' } }); fireEvent.click(screen.getByRole('button', { name: 'Copy prompt' }));
    await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith('Hello world')); fireEvent.click(screen.getByRole('button', { name: 'Edit content' }));
    expect(screen.getAllByRole('button', { name: /Add (prompt|negative) text/ }).every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Renamed template' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByRole('button', { name: 'Open Renamed template' });
    mocks.mutate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Select', hidden: true }));
    fireEvent.click(screen.getByLabelText('Select Renamed template'));
    fireEvent.click(screen.getByRole('button', { name: 'Add tags' }));
    expect(mocks.gate).toHaveBeenCalled();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
  it('updates and reorders only a chosen snapshot instance', async () => {
    const block = { id: 'block', createdAt: 1, updatedAt: 1, revision: 1, text: 'soft light', editor: { ...emptyEditor(), title: 'Light' } };
    const editor = emptyEditor(); editor.title = 'Composition'; editor.document = makeDocument('portrait'); editor.document.positive.push(snapshotBlock(block));
    data.prompts[0].editor = editor; data.prompts[0].positivePrompt = 'portrait, soft light'; data.blocks = [{ ...block, revision: 2, text: 'hard light' }];
    render(<PromptLibrary onViewSource={vi.fn()} />); await editItem('Composition');
    fireEvent.click(screen.getByRole('button', { name: 'Show text' }));
    expect((screen.getByLabelText('positive part 2') as HTMLTextAreaElement).value).toBe('soft light'); vi.spyOn(window, 'confirm').mockReturnValue(true); fireEvent.click(screen.getByText('Update available')); fireEvent.click(screen.getByRole('button', { name: 'Update this block' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move positive part 2 up' })); fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(data.prompts.find((p) => p.id === 'one')?.positivePrompt).toBe('hard light, portrait'));
  });
  it('keeps a draft after deletion failure and permits an explicit duplicate', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />); fireEvent.click(await screen.findByRole('button', { name: 'Open Studio portrait' }));
    fireEvent.click(screen.getByRole('button', { name: 'Item actions' }));
    mocks.mutate.mockRejectedValueOnce(new Error('Disk full')); vi.spyOn(window, 'confirm').mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Remove' })); await screen.findByText('Disk full');
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy(); fireEvent.click(screen.getByRole('button', { name: 'Item actions' })); fireEvent.click(screen.getByRole('button', { name: 'Duplicate' })); await screen.findByRole('button', { name: 'Open Studio portrait Copy' }); expect(data.prompts).toHaveLength(3);
  });
  it('preserves the local draft after another window changes its revision', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />); await editItem('Studio portrait'); fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Local draft' } });
    act(() => useSavedPromptStore.setState({ prompts: data.prompts.map((p) => p.id === 'one' ? { ...p, revision: 2 } : p) })); await screen.findByText(/This item changed in another window/);
    expect((screen.getByLabelText('Title') as HTMLInputElement).value).toBe('Local draft');
  });
  it('extracts literal text and restores focus after Escape', async () => {
    function Extract() { const extraction = usePromptBlockExtraction(); return <><button onClick={() => extraction.open('  selected\ntext  ')}>Extract</button>{extraction.dialog}</>; }
    render(<Extract />); const trigger = screen.getByRole('button', { name: 'Extract' }); trigger.focus(); fireEvent.click(trigger);
    expect((screen.getByLabelText('Block text') as HTMLTextAreaElement).value).toBe('  selected\ntext  '); fireEvent.keyDown(window, { key: 'Escape' }); expect(screen.queryByRole('dialog')).toBeNull(); expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger); fireEvent.click(screen.getByRole('button', { name: 'Save block' })); await waitFor(() => expect(data.blocks[0]?.text).toBe('  selected\ntext  '));
    expect(await screen.findByText('Block saved.')).toBeTruthy();
    expect(screen.queryByLabelText('Block text')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Edit block' }));
    expect((screen.getByLabelText('Block text') as HTMLTextAreaElement).value).toBe('  selected\ntext  ');
    expect(data.blocks).toHaveLength(1);
  });
  it('copies, duplicates, edits and deletes saved items directly from their card menu', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />);
    const card = await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.contextMenu(card);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy text' }));
    await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith('Studio portrait\nNegative prompt: bad hands'));
    expect(screen.queryByRole('region', { name: 'Prompt details' })).toBeNull();
    fireEvent.contextMenu(card); fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    const duplicate = await screen.findByRole('button', { name: 'Open Studio portrait Copy' });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.contextMenu(duplicate); fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(data.prompts).toHaveLength(2));
    fireEvent.contextMenu(card); fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(screen.getByLabelText('Prompt')).toBeTruthy();
  });
  it.each([false, true])('dismisses the composition menu before leaving the editor, dirty=%s', async dirty => {
    const prompt = data.prompts[0];
    prompt.editor!.document = makeDocument(prompt.positivePrompt, prompt.negativePrompt);
    render(<PromptLibrary onViewSource={vi.fn()} />);
    await editItem('Studio portrait');

    const part = screen.getByLabelText('positive part 1') as HTMLTextAreaElement;
    if (dirty) fireEvent.change(part, { target: { value: 'Changed composition' } });
    part.focus();
    part.setSelectionRange(0, 6);
    fireEvent.contextMenu(part);
    expect(screen.getByRole('menu', { name: 'Selected text actions' })).toBeTruthy();
    expect(document.activeElement).toBe(part);

    fireEvent.keyDown(part, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('region', { name: 'Prompt editor' })).toBeTruthy();
    expect(part.value).toBe(dirty ? 'Changed composition' : 'Studio portrait');

    fireEvent.keyDown(part, { key: 'Escape' });
    if (dirty) expect(screen.getByRole('dialog', { name: 'Unsaved changes' })).toBeTruthy();
    else expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull();
  });

  it('turns selected text into a field and preserves the rendered text through its default', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />); await editItem('Studio portrait');
    const text = screen.getByLabelText('Prompt') as HTMLTextAreaElement;
    text.setSelectionRange(0, 6); fireEvent.contextMenu(text);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Make selection a fillable field' }));
    expect((screen.getByLabelText('positive part 1') as HTMLTextAreaElement).value).toBe('{{subject}} portrait');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(data.prompts[0].editor?.document?.variables[0]).toMatchObject({ name: 'subject', defaultValue: 'Studio', required: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy prompt' }));
    await waitFor(() => expect(mocks.copy).toHaveBeenCalledWith('Studio portrait'));
  });

  it('reorders prompts in manual sort and moves a dragged prompt to another folder tab', async () => {
    data.folders = [{ id: 'work', name: 'Work' }, { id: 'other', name: 'Other' }];
    data.prompts.forEach((item, index) => {
      item.createdAt = index + 1;
      item.editor!.folderId = 'work';
    });
    render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Work', exact: true }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort prompts' }), { target: { value: 'manual' } });
    const studio = screen.getByRole('button', { name: 'Open Studio portrait' });
    fireEvent.keyDown(studio, { key: 'ArrowUp', altKey: true });
    await waitFor(() => expect(screen.getAllByRole('button', { name: /^Open / })[0].getAttribute('aria-label')).toBe('Open Studio portrait'));

    const transferred = new Map<string, string>();
    const dataTransfer = { setData: (type: string, value: string) => transferred.set(type, value), getData: (type: string) => transferred.get(type) || '' };
    fireEvent.dragStart(screen.getByRole('button', { name: 'Open Studio portrait' }).closest('article')!, { dataTransfer });
    fireEvent.drop(screen.getByRole('button', { name: 'Other', exact: true }), { dataTransfer });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Open Studio portrait' })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Other', exact: true }));
    expect(await screen.findByRole('button', { name: 'Open Studio portrait' })).toBeTruthy();
  });

  it('browses descendant folders and can search globally without changing the selected folder', async () => {
    data.folders = [
      { id: 'portraits', name: 'Portraits' },
      { id: 'studio', name: 'Studio', parentId: 'portraits' },
      { id: 'landscape', name: 'Landscape' },
    ];
    data.prompts[0].editor!.folderId = 'studio';
    data.prompts[1].editor!.folderId = 'landscape';
    render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Portraits' }));
    expect(screen.getByRole('button', { name: 'Open Studio portrait' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open Golden landscape' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include subfolders' }));
    expect(screen.queryByRole('button', { name: 'Open Studio portrait' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand folder Portraits' }));
    fireEvent.click(screen.getByRole('button', { name: 'Studio' }));
    expect(screen.getByRole('button', { name: 'Open Studio portrait' })).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Golden' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Search all folders' }));
    expect(screen.getByRole('button', { name: 'Open Golden landscape' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Studio' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Open Studio portrait' })).toBeTruthy();
  });

  it('moves a prompt through a qualified folder picker and undoes the move', async () => {
    data.folders = [{ id: 'parent', name: 'Portraits' }, { id: 'studio', name: 'Studio', parentId: 'parent' }];
    render(<PromptLibrary onViewSource={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open Studio portrait' }));
    const picker = screen.getByRole('combobox', { name: 'Move item to folder' });
    expect(within(picker).getByRole('option', { name: 'Portraits / Studio' })).toBeTruthy();
    fireEvent.change(picker, { target: { value: 'studio' } });
    await screen.findByText('Items moved');
    expect(data.prompts.find(item => item.id === 'one')?.editor?.folderId).toBe('studio');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(data.prompts.find(item => item.id === 'one')?.editor?.folderId).toBeUndefined());
  });

  it('organizes prompts with persistent empty folders, single-item moves and safe folder deletion', async () => {
    render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    fireEvent.click(screen.getByRole('button', { name: 'New folder' }));
    fireEvent.change(screen.getByLabelText('Folder name'), { target: { value: 'Portraits' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save folder' }));
    await screen.findByRole('button', { name: 'Portraits', exact: true });
    const id = data.folders![0].id;
    fireEvent.click(screen.getByRole('button', { name: 'Open Studio portrait' }));
    fireEvent.change(screen.getByLabelText('Move item to folder'), { target: { value: id } });
    await waitFor(() => expect(data.prompts[0].editor?.folderId).toBe(id));
    fireEvent.click(screen.getByRole('button', { name: 'Portraits', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Rename folder' }));
    fireEvent.change(screen.getByLabelText('Folder name'), { target: { value: 'Favorites' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save folder' }));
    await waitFor(() => expect(data.folders![0].name).toBe('Favorites')); 
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete folder' }));
    await waitFor(() => expect(data.folders).toEqual([]));
    expect(data.prompts).toHaveLength(2);
    expect(data.prompts[0].editor?.folderId).toBeUndefined();
  });

  it.each(['prompt', 'block'] as const)('preserves the folder when closing the dedicated %s editor', async kind => {
    data.folders = [{ id: 'work', name: 'Work' }];
    data.prompts[0].editor!.folderId = 'work';
    data.blocks = [{ ...fieldBlock(), editor: { ...fieldBlock().editor, folderId: 'work' } }];
    render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    if (kind === 'block') fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Work', exact: true }));
    await editItem(kind === 'prompt' ? 'Studio portrait' : 'Hair and clothes');
    const editor = screen.getByRole('region', { name: 'Prompt editor' });
    fireEvent.change(screen.getByLabelText(kind === 'prompt' ? 'Prompt' : 'Block text'), { target: { value: 'Draft' } });
    expect(screen.queryByRole('button', { name: 'Delete folder' })).toBeNull();
    fireEvent.click(within(editor).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Discard' }));
    expect(screen.getByRole('button', { name: 'Work', exact: true }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('region', { name: 'Prompt details' })).toBeTruthy();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it.each(['prompt', 'block'] as const)('discards an unsaved new %s when leaving the editor without recovering it on remount', async kind => {
    data.folders = [{ id: 'work', name: 'Work' }, { id: 'other', name: 'Other' }];
    const first = render(<PromptLibrary onViewSource={vi.fn()} />); await screen.findByRole('button', { name: 'Open Studio portrait' });
    if (kind === 'block') fireEvent.click(screen.getByRole('button', { name: 'Blocks', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Work', exact: true }));
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: `New ${kind}` }));
    fireEvent.change(screen.getByLabelText(kind === 'prompt' ? 'Prompt' : 'Block text'), { target: { value: 'Unsaved item to discard' } });
    fireEvent.click(within(screen.getByRole('region', { name: 'Prompt editor' })).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Unsaved changes' })).getByRole('button', { name: 'Discard', exact: true }));
    expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull(); expect(getDraft()).toBeNull();
    expect(mocks.mutate).not.toHaveBeenCalled();
    first.unmount(); render(<PromptLibrary onViewSource={vi.fn()} />);
    await screen.findByRole('button', { name: 'Open Studio portrait' });
    expect(screen.queryByRole('region', { name: 'Prompt editor' })).toBeNull(); expect(getDraft()).toBeNull();
  });

});
