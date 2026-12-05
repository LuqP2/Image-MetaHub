// Shared by the Electron main process and renderer cache manager. Keep this
// value monotonic whenever parser output changes so a newer cache is never
// rejected by another process from the same build.
// Reprocess ComfyUI metadata to recover prompts from A1111 Style Prompt and native image workflows.
export const PARSER_VERSION = 17;
