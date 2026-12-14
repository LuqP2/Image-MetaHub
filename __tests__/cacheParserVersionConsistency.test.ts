import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CACHE_SCHEMA_VERSION, canReadMetadataCache } from '../utils/cacheSchemaVersion.js';

describe('metadata cache format compatibility', () => {
  it('shares the structural version in the renderer and Electron', () => {
    const electronSource = fs.readFileSync(path.resolve(process.cwd(), 'electron.mjs'), 'utf8');

    expect(electronSource).toContain("import { CACHE_SCHEMA_VERSION, canReadMetadataCache } from './utils/cacheSchemaVersion.js';");
    expect(electronSource).not.toMatch(/parserVersion\s*!==/);
  });

  it('reads recognized legacy formats regardless of parser revision', () => {
    for (const parserVersion of [7, 17, 18, 99]) {
      const legacy = { parserVersion, chunkCount: 1 };
      expect(canReadMetadataCache(legacy)).toBe(true);
    }
    expect(canReadMetadataCache({ metadata: [] })).toBe(true);
    expect(canReadMetadataCache({ cacheSchemaVersion: CACHE_SCHEMA_VERSION + 1, chunkCount: 1 })).toBe(false);
    expect(canReadMetadataCache({})).toBe(false);
  });
});
