import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useImageStore } from '../store/useImageStore';
import { loadExcludedFolders, saveExcludedFolders } from '../services/folderSelectionStorage';

vi.mock('../services/folderSelectionStorage', () => ({
  loadSelectedFolders: vi.fn().mockResolvedValue([]),
  saveSelectedFolders: vi.fn().mockResolvedValue(undefined),
  loadExcludedFolders: vi.fn().mockResolvedValue([]),
  saveExcludedFolders: vi.fn().mockResolvedValue(undefined),
}));

describe('folder selection', () => {
  beforeEach(() => {
    useImageStore.getState().resetState();
  });

  it('keeps a folder selected when clicking it again without a modifier', () => {
    const store = useImageStore.getState();

    store.toggleFolderSelection('/Output', false);
    store.toggleFolderSelection('/Output', false);

    expect(Array.from(useImageStore.getState().selectedFolders)).toEqual(['/Output']);
  });

  it('loads and removes legacy Windows exclusions while retaining the selected folder', async () => {
    vi.mocked(loadExcludedFolders).mockResolvedValueOnce(['D:\\Images\\', 'D:\\Images\\Private']);
    const store = useImageStore.getState();

    await store.initializeFolderSelection();
    await vi.waitFor(() => expect(useImageStore.getState().excludedFolders).toEqual(new Set(['D:/Images', 'D:/Images/Private'])));
    store.toggleFolderSelection('D:/Images', false);
    store.addExcludedFolder('D:\\Images\\');
    expect(useImageStore.getState().selectedFolders).toEqual(new Set(['D:/Images']));

    store.removeExcludedFolder('D:/Images');
    expect(useImageStore.getState().excludedFolders).toEqual(new Set(['D:/Images/Private']));
    expect(saveExcludedFolders).toHaveBeenLastCalledWith(['D:/Images/Private']);
  });
});
