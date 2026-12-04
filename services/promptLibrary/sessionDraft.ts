import type { PromptBlock, SavedPrompt } from '../../types';
// Drafts survive app navigation, but are never automatically persisted.
export type PromptDraftContext = 'library' | 'comfyui' | 'comfyui-block' | 'comfyui-right' | 'comfyui-block-right';
type Draft = Partial<SavedPrompt & PromptBlock>;
type SessionDraft = { kind: 'prompt' | 'block'; initial: Draft; draft: Draft; pendingFile: File | null };
export let sessionDraft: SessionDraft | null = null;
const workspaceDrafts = new Map<PromptDraftContext, SessionDraft>();
const previewValues = new Map<string, Record<string, string>>();
export function getPreviewValues(context: PromptDraftContext, key: string) { return previewValues.get(context + ':' + key) || {}; }
export function rememberPreviewValues(context: PromptDraftContext, key: string, values: Record<string, string>) { previewValues.set(context + ':' + key, values); }
export function getDraft(context: PromptDraftContext = 'library') { return context === 'library' ? sessionDraft : workspaceDrafts.get(context) ?? null; }
export function rememberDraft(kind: 'prompt' | 'block', initial: Draft, draft: Draft, pendingFile: File | null = null, context: PromptDraftContext = 'library') {
  const entry = { kind, initial, draft, pendingFile };
  if (context === 'library') sessionDraft = entry; else workspaceDrafts.set(context, entry);
}
export function clearDraft(context: PromptDraftContext = 'library') {
  if (context === 'library') sessionDraft = null; else workspaceDrafts.delete(context);
  for (const key of previewValues.keys()) if (key.startsWith(context + ':edit:')) previewValues.delete(key);
}
