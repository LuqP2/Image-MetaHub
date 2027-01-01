export const normalizeLibraryFolderPath = (path: string): string => path.replace(/\\/g, '/').replace(/\/+$/, '');

export const isLibraryFolderWithin = (folder: string, parent: string): boolean =>
  folder === parent || folder.startsWith(`${parent}/`);

export function getExcludedFolderAncestor(path: string, excludedFolders?: ReadonlySet<string>): string | undefined {
  if (!excludedFolders?.size) return undefined;
  let parent = normalizeLibraryFolderPath(path);
  for (let separator = parent.lastIndexOf('/'); separator >= 0; separator = parent.lastIndexOf('/')) {
    parent = parent.slice(0, separator);
    if (excludedFolders.has(parent)) return parent;
  }
  return undefined;
}
