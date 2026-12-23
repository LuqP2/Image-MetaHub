import { afterEach, expect, it, vi } from 'vitest';
import { discardClearedAutoTags, loadAutoTagGeneration, suppressAutoTags } from '../services/autoTagGeneration';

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
});
