import type { PromptFolder } from '../../types';

export function groupFolders(folders: PromptFolder[]): Map<string, PromptFolder[]>;
export function folderPath(byId: Map<string, PromptFolder>, id: string): PromptFolder[];
export function folderAndDescendants(children: Map<string, PromptFolder[]>, id: string): Set<string>;
export function orderImportedFolders(folders: unknown): PromptFolder[];
