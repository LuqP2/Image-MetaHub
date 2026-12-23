import { afterEach, expect, it, vi } from 'vitest';
import { discardClearedAutoTags, loadAutoTagGeneration, suppressAutoTags, transferAutoTagOverrides } from '../services/autoTagGeneration';

afterEach(() => vi.unstubAllGlobals());

it('applies persisted and newly removed auto-tags to rebuilt entries for the matching image', async () => {
  const bridge = vi.fn(async request => request.action === 'status' ? { ready: true } : {
    records: [{ imageId: 'fixture', tags: ['trees'] }],
  });
  vi.stubGlobal('electronAPI', { libraryPersonalRecords: bridge });
  await loadAutoTagGeneration();
  const entry = { id: 'fixture', autoTags: ['trees', 'rocks', 'water'] };
  expect(discardClearedAutoTags(entry).autoTags).toEqual(['rocks', 'water']);
  await suppressAutoTags('fixture', ['rocks']);
  expect(bridge).toHaveBeenCalledWith({
    action: 'suppress-auto-tags', domain: 'autoTagOverrides', id: 'fixture', tags: ['rocks'],
  });
  expect(discardClearedAutoTags(entry).autoTags).toEqual(['water']);
  expect(discardClearedAutoTags({ ...entry, id: 'other' }).autoTags).toEqual(entry.autoTags);

  bridge.mockResolvedValueOnce({ records: [{ imageId: 'copy', tags: ['trees', 'rocks'] }] });
  await transferAutoTagOverrides([{ sourceImageId: 'fixture', targetImageId: 'copy' }], 'copy');
  expect(discardClearedAutoTags({ ...entry, id: 'copy' }).autoTags).toEqual(['water']);
  expect(discardClearedAutoTags(entry).autoTags).toEqual(['water']);

  bridge.mockResolvedValueOnce({ records: [
    { imageId: 'fixture', tags: [] }, { imageId: 'moved', tags: ['trees', 'rocks'] },
  ] });
  await transferAutoTagOverrides([{ sourceImageId: 'fixture', targetImageId: 'moved' }], 'move');
  expect(discardClearedAutoTags(entry).autoTags).toEqual(entry.autoTags);
  expect(discardClearedAutoTags({ ...entry, id: 'moved' }).autoTags).toEqual(['water']);
});
