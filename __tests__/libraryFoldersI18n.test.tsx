import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import DirectoryList from '../components/DirectoryList';
import FolderSelector from '../components/FolderSelector';
import { formatMessage } from '../i18n/messages.mjs';
import { useSettingsStore } from '../store/useSettingsStore';
import type { Directory } from '../types';
import { version } from '../package.json';

vi.mock('../components/ImageGrid', () => ({
  getActiveDragImageIds: () => [],
  clearActiveDragImageIds: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  useSettingsStore.getState().resetState();
});

it('localizes the welcome action and invokes the existing folder picker', () => {
  useSettingsStore.getState().setLanguage('es');
  const onSelectFolder = vi.fn();
  render(<FolderSelector onSelectFolder={onSelectFolder} />);
  expect(screen.getByRole('heading', { level: 2 }).textContent).toContain(`Image MetaHub v${version.split('.').slice(0, 2).join('.')}`);
  fireEvent.click(screen.getByRole('button', { name: 'Seleccionar carpeta de imágenes' }));
  expect(onSelectFolder).toHaveBeenCalledOnce();
});

it('renders localized folder actions in place and preserves the folder name and path', () => {
  const path = 'C:\\Fixtures\\海辺 {raw}';
  const directory = { id: path, name: '海辺 {raw}', path } as Directory;
  const onRemoveDirectory = vi.fn();
  useSettingsStore.getState().setLanguage('en');
  render(<DirectoryList directories={[directory]} onRemoveDirectory={onRemoveDirectory} onUpdateDirectory={vi.fn()} />);

  expect(screen.getByRole('button', { name: directory.name }).getAttribute('title')).toBe(`Select folder: ${path}`);
  act(() => useSettingsStore.getState().setLanguage('ja'));
  expect(screen.getByRole('button', { name: directory.name }).getAttribute('title')).toBe(`フォルダーを選択：${path}`);
  fireEvent.click(screen.getByRole('button', { name: 'フォルダーを登録解除' }));
  expect(onRemoveDirectory).toHaveBeenCalledWith(directory.id);
});

it('preserves the selected root path and localizes the warning and clipboard count', () => {
  const path = 'C:\\';
  const warning = formatMessage('pt-BR', 'libraryFolders.rootDiskWarning', { path });
  expect(warning).toContain(`“${path}”`);
  expect(warning).toContain('\n• Levar horas ou dias');
  expect(formatMessage('pt-BR', 'libraryFolders.pasteImages', { count: 1 })).toBe('Colar 1 imagem');
  expect(formatMessage('pt-BR', 'libraryFolders.pasteImages', { count: 2 })).toBe('Colar 2 imagens');
});

it('renders and restores a leaf without a chevron while retaining expandable branches', async () => {
  const directory = { id: 'root', name: 'Images', path: 'D:/Images' } as Directory;
  const listSubfolders = vi.fn().mockResolvedValue({ success: true, subfolders: [
    { name: 'Leaf', path: 'D:/Images/Leaf', hasSubfolders: false },
    { name: 'Branch', path: 'D:/Images/Branch', hasSubfolders: true },
  ] });
  vi.stubGlobal('electronAPI', { listSubfolders });
  window.localStorage.setItem('image-metahub-expanded-library-folders', JSON.stringify(['root::.', 'root::Leaf']));
  const onToggleFolderSelection = vi.fn();
  render(<DirectoryList directories={[directory]} onRemoveDirectory={vi.fn()} onUpdateDirectory={vi.fn()}
    onToggleFolderSelection={onToggleFolderSelection} selectedFolders={new Set(['D:/Images/Leaf'])} scanSubfolders />);

  const leaf = await screen.findByText('Leaf');
  expect(leaf.parentElement?.querySelector('button[aria-expanded]')).toBeNull();
  expect(screen.getByText('Branch').parentElement?.querySelector('button[aria-expanded="false"]')).not.toBeNull();
  fireEvent.click(leaf);
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'ArrowRight' });
  expect(listSubfolders).toHaveBeenCalledExactlyOnceWith('D:/Images', { includeChildPresence: true });
});

it('reveals the excluded ancestor and provides Include Folder on its row', async () => {
  const directory = { id: 'root', name: 'Images', path: 'D:/Images' } as Directory;
  const onIncludeFolder = vi.fn();
  const onToggleFolderSelection = vi.fn();
  render(<DirectoryList directories={[directory]} onRemoveDirectory={vi.fn()} onUpdateDirectory={vi.fn()}
    excludedFolders={new Set(['D:/Images'])} folderToReveal={{ path: 'D:/Images' }}
    onToggleFolderSelection={onToggleFolderSelection} onIncludeFolder={onIncludeFolder} />);

  const name = screen.getByRole('button', { name: 'Images' });
  expect(name.classList.contains('line-through')).toBe(true);
  expect(onToggleFolderSelection).toHaveBeenCalledExactlyOnceWith('D:/Images', false);
  expect(document.activeElement?.contains(name)).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Include folder' }));
  expect(onIncludeFolder).toHaveBeenCalledExactlyOnceWith('D:/Images');
});
