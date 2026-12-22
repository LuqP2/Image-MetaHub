export function applyLibraryUserDataPatch(isAnnotation, current, patch) {
  if (patch.deleteRecord) return null;
  const timestamp = Number(patch.set?.updatedAt ?? patch.set?.addedAt ?? Date.now());
  const next = current
    ? structuredClone(current)
    : isAnnotation
      ? { isFavorite: false, tags: [], addedAt: timestamp, updatedAt: timestamp, suppressedMetadataTags: [] }
      : { updatedAt: timestamp };
  for (const [key, value] of Object.entries(patch.set ?? {})) next[key] = structuredClone(value);
  for (const key of patch.remove ?? []) delete next[key];
  if (isAnnotation) {
    const removed = new Set(patch.removeTags ?? []);
    const tags = new Set((Array.isArray(next.tags) ? next.tags : []).filter((tag) => typeof tag === 'string' && !removed.has(tag)));
    for (const tag of patch.addTags ?? []) tags.add(tag);
    const unsuppressed = new Set(patch.unsuppressTags ?? []);
    const suppressed = new Set((Array.isArray(next.suppressedMetadataTags) ? next.suppressedMetadataTags : [])
      .filter((tag) => typeof tag === 'string' && !unsuppressed.has(tag)));
    for (const tag of patch.suppressTags ?? []) suppressed.add(tag);
    for (const tag of patch.importTags ?? []) {
      if (!suppressed.has(tag)) tags.add(tag);
    }
    next.tags = [...tags];
    next.suppressedMetadataTags = [...suppressed];
  }
  return next;
}
