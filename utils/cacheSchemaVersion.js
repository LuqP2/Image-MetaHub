export const CACHE_SCHEMA_VERSION = 1;

/** @param {{ cacheSchemaVersion?: number, metadata?: unknown, chunkCount?: number }} record */
export function canReadMetadataCache(record) {
  return (record.cacheSchemaVersion === undefined || record.cacheSchemaVersion === CACHE_SCHEMA_VERSION)
    && (Array.isArray(record.metadata) || (typeof record.chunkCount === 'number'
      && Number.isInteger(record.chunkCount) && record.chunkCount >= 0));
}
