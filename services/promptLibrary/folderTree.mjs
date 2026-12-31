export function groupFolders(folders) {
  const children = new Map();
  for (const folder of folders) {
    const parentId = folder.parentId || '';
    const siblings = children.get(parentId) ?? [];
    if (!children.has(parentId)) children.set(parentId, siblings);
    siblings.push(folder);
  }
  return children;
}

export function folderPath(byId, id) {
  const path = [];
  const visited = new Set();
  for (let folder = byId.get(id); folder && !visited.has(folder.id); folder = byId.get(folder.parentId)) {
    visited.add(folder.id);
    path.push(folder);
  }
  return path.reverse();
}

export function folderAndDescendants(children, id) {
  const ids = new Set([id]);
  const pending = [id];
  while (pending.length) {
    for (const child of children.get(pending.pop()) ?? []) {
      if (ids.has(child.id)) continue;
      ids.add(child.id);
      pending.push(child.id);
    }
  }
  return ids;
}

/** Validate the whole import and return parents before children. */
export function orderImportedFolders(folders) {
  if (!Array.isArray(folders)) throw new Error('Invalid folders in Prompt Library JSON.');
  const known = new Set();
  for (const folder of folders) {
    if (!folder || typeof folder.id !== 'string' || !folder.id.trim() || known.has(folder.id)
      || typeof folder.name !== 'string' || !folder.name.trim() || folder.name.trim().length > 100
      || (folder.parentId !== undefined && (typeof folder.parentId !== 'string' || !folder.parentId.trim()))
      || (folder.sortOrder !== undefined && (!Number.isSafeInteger(folder.sortOrder) || folder.sortOrder < 0))) {
      throw new Error('Invalid folders in Prompt Library JSON.');
    }
    known.add(folder.id);
  }
  const children = groupFolders(folders);
  const ordered = [...(children.get('') ?? [])];
  for (let index = 0; index < ordered.length; index++) {
    for (const child of children.get(ordered[index].id) ?? []) ordered.push(child);
  }
  if (ordered.length !== folders.length) throw new Error('Invalid folder hierarchy in Prompt Library JSON.');
  return ordered;
}
