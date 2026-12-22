/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import { readLosslessSeed } from '../utils/losslessSeed';
import { IncrementalCacheWriter, type CacheImageMetadata } from './cacheManager';
import { PARSER_VERSION } from '../utils/parserVersion.js';
import { createEnrichmentCheckpoints } from './enrichmentCheckpoints';

import { type IndexedImage, type Directory, type ImageMetadata, type BaseMetadata, type VideoMetadata, type VideoInfo, type AudioInfo, isInvokeAIMetadata, isAutomatic1111Metadata, isComfyUIMetadata, hasUsableComfyGraphMetadata, isSwarmUIMetadata, isEasyDiffusionMetadata, isEasyDiffusionJson, isMidjourneyMetadata, isNijiMetadata, isForgeMetadata, isDalleMetadata, isFireflyMetadata, isDreamStudioMetadata, isDrawThingsMetadata, ComfyUIMetadata, InvokeAIMetadata, SwarmUIMetadata, EasyDiffusionMetadata, EasyDiffusionJson, MidjourneyMetadata, NijiMetadata, ForgeMetadata, DalleMetadata, FireflyMetadata, DrawThingsMetadata, FooocusMetadata } from '../types';
import { getFilesystemPathComparisonKey, normalizeFilesystemPath } from '../utils/filesystemPath';
import { readModelHashEvidence } from '../utils/modelHashEvidence';
import { parse } from 'exifr';
import { isLegacyKrea2FalsePromptPayload, isNonBlankPromptText, resolvePromptFromGraph, parseComfyUIMetadataEnhanced, resolveModel3DLineageFromGraph } from './parsers/comfyUIParser';
import { parseVideoMetaHubMetadata } from './parsers/videoMetaHubParser';
import { parseInvokeAIMetadata } from './parsers/invokeAIParser';
import { parseA1111Metadata } from './parsers/automatic1111Parser';
import { parseSwarmUIMetadata } from './parsers/swarmUIParser';
import { traceCacheDebug } from '../utils/cacheDebugTrace';
import { buildSupportedMediaRegex, getFileExtension, inferMimeTypeFromName, isAudioFileName, isModel3DFileName, isVideoFileName } from '../utils/mediaTypes.js';
import { isExrFileName } from '../utils/mediaTypes.js';
import { indexExrEntry } from './exr/indexing';
import { normalizeBirthtimeMs, resolveFileSortDate } from '../utils/fileTimestamps.js';
import { getAvifDimensions, isAvifBuffer, parseAvifMetadata } from '../utils/avifMetadata.mjs';
import { applyImageMetaHubAvifExtension } from '../utils/imageMetaHubAvifExtension.mjs';

type ThrottledFunction<T extends (...args: any[]) => any> = T & {
  cancel: () => void;
  flush: () => void;
};

// Simple throttle utility to avoid excessive progress updates
function throttle<T extends (...args: any[]) => any>(func: T, delay: number): ThrottledFunction<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let lastCall = 0;
  let pendingArgs: Parameters<T> | null = null;

  const invoke = (args: Parameters<T>) => {
    lastCall = Date.now();
    pendingArgs = null;
    func(...args);
  };

  const throttled = ((...args: Parameters<T>) => {
    const now = Date.now();
    pendingArgs = args;
    if (now - lastCall >= delay) {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      invoke(args);
    } else {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      timeoutId = setTimeout(() => {
        timeoutId = null;
        if (pendingArgs) {
          invoke(pendingArgs);
        }
      }, delay - (now - lastCall));
    }
  }) as ThrottledFunction<T>;

  throttled.cancel = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    pendingArgs = null;
  };

  throttled.flush = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (pendingArgs) {
      invoke(pendingArgs);
    }
  };

  return throttled;
}

function normalizeComfyLoras(resolvedParams: Record<string, any>): BaseMetadata['loras'] {
  if (Array.isArray(resolvedParams.loras) && resolvedParams.loras.length > 0) {
    return resolvedParams.loras;
  }

  if (Array.isArray(resolvedParams.lora)) {
    return resolvedParams.lora;
  }

  return resolvedParams.lora ? [resolvedParams.lora] : [];
}

// Extended FileSystemFileHandle interface for Electron compatibility
interface ElectronFileHandle extends FileSystemFileHandle {
  _filePath?: string;
}

interface CatalogFileEntry {
  handle: FileSystemFileHandle;
  path: string;
  lastModified: number;
  contentModifiedMs?: number;
  size?: number;
  type?: string;
  birthtimeMs?: number;
}
import { parseEasyDiffusionMetadata, parseEasyDiffusionJson } from './parsers/easyDiffusionParser';
import { parseMidjourneyMetadata } from './parsers/midjourneyParser';
import { parseNijiMetadata } from './parsers/nijiParser';
import { parseForgeMetadata } from './parsers/forgeParser';
import { parseDalleMetadata } from './parsers/dalleParser';
import { parseFireflyMetadata } from './parsers/fireflyParser';
import { parseDreamStudioMetadata } from './parsers/dreamStudioParser';
import { parseDrawThingsMetadata } from './parsers/drawThingsParser';
import { parseFooocusMetadata } from './parsers/fooocusParser';
import { parseSDNextMetadata } from './parsers/sdNextParser';
import { extractWorkflowNodeTypes, extractWorkflowNodeTypesFromMetadata } from './comfyUIWorkflowNodes';

function sanitizeJson(jsonString: string): string {
    // Replace NaN with null, as NaN is not valid JSON
    return jsonString.replace(/:\s*NaN/g, ': null');
}

function parseComfyExifGraphValue(
  value: unknown,
  prefix?: 'workflow' | 'prompt',
): ComfyUIMetadata['workflow'] | ComfyUIMetadata['prompt'] | undefined {
  if (value && typeof value === 'object') {
    return value as ComfyUIMetadata['workflow'] | ComfyUIMetadata['prompt'];
  }
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  const marker = prefix ? `${prefix}:` : '';
  if (marker && !trimmed.toLowerCase().startsWith(marker)) {
    return undefined;
  }

  const json = marker ? trimmed.slice(marker.length).trim() : trimmed;
  if (!json) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(sanitizeJson(json));
    return parsed && typeof parsed === 'object'
      ? parsed as ComfyUIMetadata['workflow'] | ComfyUIMetadata['prompt']
      : undefined;
  } catch {
    return undefined;
  }
}

export function extractComfyUIExifGraphMetadata(
  exifData: Record<string, unknown>,
): ComfyUIMetadata | null {
  const workflow = parseComfyExifGraphValue(exifData.workflow)
    ?? parseComfyExifGraphValue(exifData.Workflow)
    ?? parseComfyExifGraphValue(exifData.Make, 'workflow');
  const prompt = parseComfyExifGraphValue(exifData.prompt)
    ?? parseComfyExifGraphValue(exifData.Prompt)
    ?? parseComfyExifGraphValue(exifData.Model, 'prompt');

  const metadata = workflow || prompt ? { workflow, prompt } : null;
  return metadata && hasUsableComfyGraphMetadata(metadata) ? metadata : null;
}

const trimJsonChunkPadding = (value: string): string => {
  let end = value.length;
  while (end > 0) {
    const character = value[end - 1];
    if (character.charCodeAt(0) !== 0 && character.trim() !== '') break;
    end -= 1;
  }
  return value.slice(0, end);
};

// Electron detection for optimized batch reading
const isElectron = typeof window !== 'undefined' && (window as any).electronAPI;
const isProduction = Boolean(
  (typeof globalThis !== 'undefined' && (globalThis as any)?.process?.env?.NODE_ENV === 'production') ||
  (typeof import.meta !== 'undefined' && (import.meta as any)?.env?.PROD)
);
const shouldLogPngDebug = Boolean(
  (typeof globalThis !== 'undefined' && (globalThis as any)?.process?.env?.PNG_DEBUG === 'true') ||
  (typeof import.meta !== 'undefined' && (import.meta as any)?.env?.VITE_PNG_DEBUG)
);
const PNG_CHUNK_TYPE_tEXt = 0x74455874;
const PNG_CHUNK_TYPE_iTXt = 0x69545874;
const PNG_CHUNK_TYPE_eXIf = 0x65584966;
const PNG_CHUNK_TYPE_IEND = 0x49454E44;
const PNG_RELEVANT_TEXT_KEYS = new Set([
  'invokeai_metadata',
  'parameters',
  'workflow',
  'prompt',
  'description',
  'imagemetahub_data',
]);

// Helper function to chunk array into smaller arrays
function chunkArray<T>(array: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

function incrementCounter(counter: Record<string, number>, key: string) {
  counter[key] = (counter[key] ?? 0) + 1;
}

function resolveCatalogMimeType(fileName: string, ...declaredTypes: Array<string | undefined>): string {
  return declaredTypes.find((value) => /^(image|video|audio|model)\//.test(value ?? ''))
    ?? inferMimeTypeFromName(fileName);
}

function classifyFileType(source?: CatalogFileEntry): string {
  if (!source) {
    return 'unknown';
  }

  const type = resolveCatalogMimeType(source.handle.name, source.type);
  if (type === 'image/png') return 'png';
  if (type === 'image/webp') return 'webp';
  if (type === 'image/avif') return 'avif';
  if (type === 'image/jpeg') return 'jpeg';
  if (type.startsWith('video/')) return 'video';
  if (type.startsWith('audio/')) return 'audio';
  if (type.startsWith('model/') || isModel3DFileName(source.handle.name, type)) return 'model3d';
  return type || 'unknown';
}

function classifyMetadataKind(metadata?: IndexedImage['metadata'] | null): string {
  if (!metadata) {
    return 'none';
  }

  const rawMetadata = metadata as Record<string, unknown>;
  if ('imagemetahub_data' in rawMetadata) return 'metahub';
  if ('videometahub_data' in rawMetadata) return 'video_metahub';
  if (typeof rawMetadata.parameters === 'string') return 'parameters';
  if ('workflow' in rawMetadata) return 'workflow';
  if ('invokeai_metadata' in rawMetadata) return 'invokeai';
  if ('prompt' in rawMetadata) return 'prompt';
  return 'other';
}

function readPngTextKeyword(
  chunkData: Uint8Array,
  decoder: TextDecoder
): { keyword: string; keywordEndIndex: number } | null {
  const keywordEndIndex = chunkData.indexOf(0);
  if (keywordEndIndex === -1) {
    return null;
  }

  return {
    keyword: decoder.decode(chunkData.subarray(0, keywordEndIndex)),
    keywordEndIndex,
  };
}

function detectImageType(view: DataView): 'png' | 'jpeg' | 'webp' | 'avif' | null {
  if (view.byteLength < 12) {
    return null;
  }

  if (view.getUint32(0) === 0x89504E47 && view.getUint32(4) === 0x0D0A1A0A) {
    return 'png';
  }

  if (view.getUint16(0) === 0xFFD8) {
    return 'jpeg';
  }

  if (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) {
    return 'webp';
  }

  if (isAvifBuffer(view)) {
    return 'avif';
  }

  return null;
}

async function readMediaMetadataFromElectron(
  fileEntry: CatalogFileEntry
): Promise<{ rawMetadata: VideoMetadata | null; videoInfo?: VideoInfo | null; audioInfo?: AudioInfo | null }> {
  const handle = fileEntry.handle as ElectronFileHandle & { _boardId?: string };
  const absolutePath = handle?._filePath;
  const boardId = handle?._boardId;
  if (!isElectron || !absolutePath) {
    return { rawMetadata: null };
  }

  try {
    let result: any;
    if (boardId) {
      const boardReader = (window as any).electronAPI?.boardsReadMediaMetadata;
      if (!boardReader) return { rawMetadata: null };
      const reply = await boardReader({ boardId, filePath: absolutePath });
      result = reply?.success ? { success: true, ...reply.data } : { success: false };
    } else {
      const readMediaMetadata = (window as any).electronAPI?.readMediaMetadata ?? (window as any).electronAPI?.readVideoMetadata;
      if (!readMediaMetadata) return { rawMetadata: null };
      result = await readMediaMetadata({ filePath: absolutePath });
    }
    if (!result?.success) {
      return { rawMetadata: null };
    }

    const rawMetadata: VideoMetadata = {
      description: result.description || '',
      comment: result.comment || '',
      title: result.title || '',
    };
    let metaHubData: Record<string, any> | null = null;
    if (result.comment) {
      try {
        metaHubData = JSON.parse(result.comment);
      } catch {
        metaHubData = null;
      }
    }

    if (metaHubData) {
      rawMetadata.videometahub_data = metaHubData;
    }
    const readGraph = (key: 'prompt' | 'workflow', candidates: unknown[]) => {
      for (const candidate of candidates) {
        const value = parseMaybeJson(candidate);
        if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
        const graph = { [key]: value } as VideoMetadata;
        if (hasUsableComfyGraphMetadata(graph)) return value as Record<string, unknown>;
      }
      return undefined;
    };
    const prompt = readGraph('prompt', [result.prompt, metaHubData?.prompt_api, metaHubData?.prompt]);
    const workflow = readGraph('workflow', [result.workflow, metaHubData?.workflow]);
    if (prompt) rawMetadata.prompt = prompt;
    if (workflow) rawMetadata.workflow = workflow;

    return { rawMetadata, videoInfo: result.video || null, audioInfo: result.audio || null };
  } catch (error) {
    console.error('[FileIndexer] Failed to read media metadata:', error);
    return { rawMetadata: null };
  }
}

function extractJpegComment(buffer: ArrayBuffer): string | null {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xFFD8) {
    return null;
  }

  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xFF) {
      offset += 1;
      continue;
    }

    let marker = view.getUint8(offset + 1);
    while (marker === 0xFF && offset + 2 < view.byteLength) {
      offset += 1;
      marker = view.getUint8(offset + 1);
    }

    if (marker === 0xDA || marker === 0xD9) {
      break;
    }

    // Standalone markers without length
    if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) {
      offset += 2;
      continue;
    }

    const size = view.getUint16(offset + 2, false);
    if (size < 2 || offset + 2 + size > view.byteLength) {
      break;
    }

    if (marker === 0xFE) {
      const start = offset + 4;
      const end = offset + 2 + size;
      const bytes = new Uint8Array(buffer.slice(start, end));
      const utf8 = new TextDecoder('utf-8').decode(bytes).trim();
      if (utf8.includes('\uFFFD')) {
        return new TextDecoder('latin1').decode(bytes).trim();
      }
      return utf8;
    }

    offset += 2 + size;
  }

  return null;
}

function isMetaHubSaveNodePayload(payload: any): payload is Record<string, any> {
  if (!payload || typeof payload !== 'object') {
    return false;
  }

  const data = payload as Record<string, any>;
  const generator = data.generator ?? data.Generator;
  const hasMetaHubMarkers = Boolean(
    data.imh_pro ||
    data._metahub_pro ||
    data.analytics ||
    data._analytics ||
    data.workflow ||
    data.prompt_api
  );
  const hasCoreFields = Boolean(
    data.prompt ||
    data.negativePrompt ||
    data.seed !== undefined ||
    data.steps !== undefined ||
    data.sampler_name ||
    data.model
  );

  return (generator === 'ComfyUI' && (hasMetaHubMarkers || hasCoreFields)) || (hasMetaHubMarkers && hasCoreFields);
}

function wrapMetaHubData(payload: any): ImageMetadata | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const data = payload as Record<string, any>;
  if (data.imagemetahub_data) {
    return { imagemetahub_data: data.imagemetahub_data };
  }

  if (isMetaHubSaveNodePayload(data)) {
    return { imagemetahub_data: data };
  }

  return null;
}

function tryParseMetaHubJson(text: string): ImageMetadata | null {
  try {
    const parsed = JSON.parse(text);
    return wrapMetaHubData(parsed);
  } catch {
    return null;
  }
}

// Decode iTXt text payload (supports uncompressed and deflate-compressed)
async function decodeITXtText(
  data: Uint8Array,
  compressionFlag: number,
  decoder: TextDecoder
): Promise<string> {
  if (compressionFlag === 0) {
    return decoder.decode(data);
  }

  if (compressionFlag === 1) {
    // Deflate-compressed (zlib) text
    try {
      // Prefer browser-native DecompressionStream (Chromium/Electron)
      if (typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate');
        // Ensure we pass a real ArrayBuffer (not SharedArrayBuffer) to Blob to satisfy TS/DOM types
        const arrayCopy = new Uint8Array(data.byteLength);
        arrayCopy.set(data);
        const arrayBuf = arrayCopy.buffer;
        const decompressedStream = new Blob([arrayBuf]).stream().pipeThrough(ds);
        const decompressedBuffer = await new Response(decompressedStream).arrayBuffer();
        return decoder.decode(decompressedBuffer);
      }
      // Fallback for Node.js (should rarely be needed in renderer)
      if (typeof require !== 'undefined') {
        const zlib = await import('zlib');
        const inflated = zlib.inflateSync(Buffer.from(data));
        return decoder.decode(inflated);
      }
    } catch (err) {
      if (shouldLogPngDebug) {
        console.warn('[PNG DEBUG] Failed to decompress iTXt chunk', err);
      }
      return '';
    }
  }

  return '';
}

/**
 * Attempts to read a sidecar JSON file for Easy Diffusion metadata
 * @param imagePath Path to the image file (e.g., /path/to/image.png)
 * @returns Parsed JSON metadata or null if not found/valid
 */
async function tryReadEasyDiffusionSidecarJson(imagePath: string, absolutePath?: string, boardId?: string): Promise<EasyDiffusionJson | null> {
  try {
    const preferredPath = absolutePath && (absolutePath.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(absolutePath))
      ? absolutePath
      : imagePath;
    // Generate JSON path by replacing extension with .json
    const jsonPath = preferredPath.replace(/\.(png|jpg|jpeg|webp|avif)$/i, '.json');
    
    // Check if path is absolute (has drive letter on Windows or starts with / on Unix)
    const isAbsolutePath = /^[a-zA-Z]:[\\/]/.test(jsonPath) || jsonPath.startsWith('/');
    
    if (!isElectron || !jsonPath || jsonPath === preferredPath || !isAbsolutePath) {
      return null; // Only works in Electron environment with absolute paths
    }

    // Try to read the JSON file (silent - no logging)
    const result = boardId
      ? await (window as any).electronAPI?.boardsReadFile?.({ boardId, filePath: jsonPath })
      : await (window as any).electronAPI.readFile(jsonPath);
    if (!result?.success || !result.data) {
      return null;
    }

    // Parse the JSON
    const rawData = result.data instanceof Uint8Array ? result.data : new Uint8Array(result.data);
    const jsonText = new TextDecoder('utf-8').decode(rawData);
    const parsedJson = JSON.parse(jsonText);
    
    // Validate that it looks like Easy Diffusion JSON
    if (typeof parsedJson === 'object' && parsedJson) {
      const hasPrompt = 'prompt' in parsedJson && typeof parsedJson.prompt === 'string';
      const hasNegativePrompt = 'negative_prompt' in parsedJson && typeof parsedJson.negative_prompt === 'string';
      if (hasPrompt || hasNegativePrompt) {
        return parsedJson as EasyDiffusionJson;
      }
    }
    return null;
  } catch {
    // Silent error - most images won't have sidecar JSON
    return null;
  }
}

// Main parsing function for PNG files
//
// `truncationInfo`, when provided, is populated with `truncated: true` if the chunk
// walk had to stop early because a chunk's declared length ran past the end of the
// buffer we were given — i.e. `buffer` is a partial ("head read") slice of a larger
// file, not the whole PNG. This is distinct from a clean stop at IEND or from hitting
// the `maxChunks` early-exit optimization, both of which are NOT truncation and leave
// `truncated` as `false`. Callers use this to decide whether it's safe to trust a
// "no relevant metadata found" (or incomplete) result, or whether they need to re-read
// the full file to get chunks (e.g. a large ComfyUI `workflow` chunk) that were cut off.
export async function parsePNGMetadata(
  buffer: ArrayBuffer,
  truncationInfo?: { truncated: boolean }
): Promise<ImageMetadata | null> {
  const view = new DataView(buffer);
  let offset = 8;
  const decoder = new TextDecoder();
  const chunks: { [key: string]: string } = {};
  let shouldTryExif = false;
  
  // OPTIMIZATION: Stop early if we found all needed chunks
  let foundChunks = 0;
  const maxChunks = 6; // invokeai_metadata, parameters, workflow, prompt, description, imagemetahub_data

  while (offset < view.byteLength && foundChunks < maxChunks) {
    if (offset + 8 > view.byteLength) {
      // Not enough bytes left even for a chunk header. If this buffer is a partial
      // head-read of a larger file, there could be more (unread) chunks beyond this
      // point — flag it so the caller can decide to re-read the full file.
      if (truncationInfo) truncationInfo.truncated = true;
      break;
    }
    const length = view.getUint32(offset, false);
    const type = view.getUint32(offset + 4, false);
    if (offset + 12 + length > view.byteLength) {
      // This chunk's declared length extends past the end of our buffer, so it
      // was never inspected. Only treat this as *metadata* truncation when the
      // chunk is one that can carry the metadata we extract (tEXt/iTXt/eXIf).
      // A truncated IDAT (image pixel data) or other ancillary chunk does not
      // mean we lost metadata, and flagging it would force a needless full-file
      // re-read on nearly every PNG (IDAT is large and usually follows the text
      // chunks), defeating the head-read optimization. If metadata genuinely
      // lives beyond a huge truncated IDAT, no relevant chunk will have been
      // found and the caller's "no metadata" fallback still triggers a re-read.
      const isMetadataChunk =
        type === PNG_CHUNK_TYPE_tEXt ||
        type === PNG_CHUNK_TYPE_iTXt ||
        type === PNG_CHUNK_TYPE_eXIf;
      if (truncationInfo && isMetadataChunk) truncationInfo.truncated = true;
      break;
    }
    
    if (type === PNG_CHUNK_TYPE_tEXt) {
      const chunkData = new Uint8Array(buffer, offset + 8, length);
      const keywordInfo = readPngTextKeyword(chunkData, decoder);
      if (!keywordInfo) {
        offset += 12 + length;
        continue;
      }

      const keyword = keywordInfo.keyword.toLowerCase();
      if (keyword === 'xml:com.adobe.xmp') {
        shouldTryExif = true;
      }

      if (PNG_RELEVANT_TEXT_KEYS.has(keyword) && keywordInfo.keywordEndIndex + 1 < chunkData.length) {
        const text = decoder.decode(chunkData.subarray(keywordInfo.keywordEndIndex + 1));
        if (text) {
          if (keyword === 'imagemetahub_data') {
            try {
              return { imagemetahub_data: JSON.parse(text) };
            } catch (e) {
              console.warn('[PNG Parser] Failed to parse imagemetahub_data chunk:', e);
            }
          }
          chunks[keyword] = text;
          foundChunks++;
        }
      }
    } else if (type === PNG_CHUNK_TYPE_iTXt) {
      const chunkData = new Uint8Array(buffer, offset + 8, length);
      const keywordInfo = readPngTextKeyword(chunkData, decoder);
      if (!keywordInfo) {
        offset += 12 + length;
        continue;
      }

      const keyword = keywordInfo.keyword.toLowerCase();
      if (keyword === 'xml:com.adobe.xmp') {
        shouldTryExif = true;
      }

      if (PNG_RELEVANT_TEXT_KEYS.has(keyword)) {
        const compressionFlag = chunkData[keywordInfo.keywordEndIndex + 1];
        let currentIndex = keywordInfo.keywordEndIndex + 3; // Skip null separator, compression flag, and method

        const langTagEndIndex = chunkData.indexOf(0, currentIndex);
        if (langTagEndIndex === -1) {
          offset += 12 + length;
          continue;
        }
        currentIndex = langTagEndIndex + 1;

        const translatedKwEndIndex = chunkData.indexOf(0, currentIndex);
        if (translatedKwEndIndex === -1) {
          offset += 12 + length;
          continue;
        }
        currentIndex = translatedKwEndIndex + 1;

        const text = await decodeITXtText(chunkData.slice(currentIndex), compressionFlag, decoder);
        if (text) {
          if (keyword === 'imagemetahub_data') {
            try {
              return { imagemetahub_data: JSON.parse(text) };
            } catch (e) {
              console.warn('[PNG Parser] Failed to parse imagemetahub_data chunk:', e);
            }
          }
          chunks[keyword] = text;
          foundChunks++;
        }
      }
    } else if (type === PNG_CHUNK_TYPE_eXIf) {
      shouldTryExif = true;
    }
    if (type === PNG_CHUNK_TYPE_IEND) break;
    offset += 12 + length;
  }

  // PRIORITY 0: MetaHub Save Node chunk (highest priority)
  if (chunks.imagemetahub_data) {
    try {
      const metahubData = JSON.parse(chunks.imagemetahub_data);
      return { imagemetahub_data: metahubData };
    } catch (e) {
      console.warn('[PNG Parser] Failed to parse imagemetahub_data chunk:', e);
      // Fall through to other parsers
    }
  }

  // PRIORITY 1: Prioritize workflow for ComfyUI, then parameters for A1111, then InvokeAI
  if (chunks.workflow) {
    const comfyMetadata: ComfyUIMetadata = {};
    if (chunks.workflow) comfyMetadata.workflow = chunks.workflow;
    if (chunks.prompt) comfyMetadata.prompt = chunks.prompt;
    return comfyMetadata;
  } else if (chunks.parameters || chunks.description) {
    const paramsValue = chunks.parameters || chunks.description;
    if (shouldLogPngDebug) {
      console.log('[PNG DEBUG] Found parameters chunk:', {
        length: paramsValue.length,
        preview: paramsValue.substring(0, 150),
        hasSuiImageParams: paramsValue.includes('sui_image_params')
      });
    }
    return { parameters: paramsValue };
  } else if (chunks.invokeai_metadata) {
    return JSON.parse(chunks.invokeai_metadata);
  } else if (chunks.prompt) {
    return { prompt: chunks.prompt };
  }

  // Try EXIF/XMP extraction only when PNG has XMP or EXIF chunks present.
  if (shouldTryExif) {
    try {
      const exifResult = await parseJPEGMetadata(buffer);
      if (exifResult) {
        return exifResult;
      }
    } catch {
      // Silent error - EXIF extraction may fail
    }
  }

  // If no EXIF found, try PNG chunks as fallback
  // ...existing code...
}

// Main parsing function for JPEG files
async function parseJPEGMetadata(buffer: ArrayBuffer): Promise<ImageMetadata | null> {
  try {
    // Extract EXIF data with UserComment and XMP support
    const exifData = await parse(buffer, {
      userComment: true,
      xmp: true,
      mergeOutput: true,
      sanitize: false,
      reviveValues: true
    });

    const commentText = extractJpegComment(buffer);

    if (!exifData) {
      if (commentText) {
        const metaHubFromComment = tryParseMetaHubJson(commentText);
        if (metaHubFromComment) {
          return metaHubFromComment;
        }
        return { parameters: commentText };
      }
      return null;
    }

    // PRIORITY 0: Check for MetaHub Save Node JSON in ImageDescription (JPEG/WebP save format)
    // MetaHub Save Node stores the IMH metadata as JSON in EXIF ImageDescription for JPEG/WebP
    if (exifData.ImageDescription) {
      try {
        const imageDesc = typeof exifData.ImageDescription === 'string'
          ? exifData.ImageDescription
          : new TextDecoder('utf-8').decode(exifData.ImageDescription);

        const metaHubData = tryParseMetaHubJson(imageDesc);
        if (metaHubData) {
          return metaHubData;
        }
      } catch {
        // Not JSON or not MetaHub metadata, continue with normal parsing
      }
    }

    const comfyExifGraph = extractComfyUIExifGraphMetadata(exifData);
    if (comfyExifGraph) {
      return comfyExifGraph;
    }

    // Check all possible field names for UserComment (A1111 and SwarmUI store metadata here in JPEGs)
    // Also check XMP Description for Draw Things and other XMP-based metadata
    let metadataText: string | Uint8Array | undefined =
      exifData.UserComment ||
      exifData.userComment ||
      exifData['User Comment'] ||
      exifData.ImageDescription ||
      exifData.Parameters ||
      exifData.Description || // XMP Description
      commentText ||
      null;

    if (!metadataText) {
      if (exifData.imagemetahub_data) {
        try {
          const parsed = typeof exifData.imagemetahub_data === 'string'
            ? JSON.parse(exifData.imagemetahub_data)
            : exifData.imagemetahub_data;
          return { imagemetahub_data: parsed };
        } catch {
          return { imagemetahub_data: exifData.imagemetahub_data };
        }
      }

      const comfyMetadata: Partial<ComfyUIMetadata> = {};
      if (exifData.workflow) {
        comfyMetadata.workflow = exifData.workflow;
      }
      if (exifData.prompt) {
        comfyMetadata.prompt = exifData.prompt;
      }
      if (comfyMetadata.workflow || comfyMetadata.prompt) {
        return comfyMetadata;
      }

      return null;
    }
    
    // Convert Uint8Array to string if needed (exifr returns UserComment as Uint8Array)
    if (metadataText instanceof Uint8Array) {
      // UserComment in EXIF has 8-byte character code prefix (e.g., "ASCII\0\0\0", "UNICODE\0")
      // Find where the actual data starts (look for '{' character for JSON data)
      let startOffset = 0;
      for (let i = 0; i < Math.min(20, metadataText.length); i++) {
        if (metadataText[i] === 0x7B) { // '{' character
          startOffset = i;
          break;
        }
      }
      
      // If no JSON found at start, skip the standard 8-byte prefix
      if (startOffset === 0 && metadataText.length > 8) {
        startOffset = 8;
      }
      
      // Remove null bytes (0x00) that can interfere with decoding
      const cleanedData = Array.from(metadataText.slice(startOffset)).filter(byte => byte !== 0x00);
      metadataText = new TextDecoder('utf-8').decode(new Uint8Array(cleanedData));
    } else if (typeof metadataText !== 'string') {
      // Convert other types to string
      metadataText = typeof metadataText === 'object' ? JSON.stringify(metadataText) : String(metadataText);
    }

    if (!metadataText) {
      return null;
    }

    const metaHubFromText = tryParseMetaHubJson(metadataText);
    if (metaHubFromText) {
      return metaHubFromText;
    }

    // ========== CRITICAL FIX: Check for ComfyUI FIRST (before other patterns) ==========
    // ComfyUI images stored as JPEG with A1111-style parameters in EXIF
    if (metadataText.includes('Version: ComfyUI')) {
      return { parameters: metadataText };
    }

    // No ComfyUI detected, checking other patterns...

    // ========== DRAW THINGS XMP FORMAT DETECTION ==========
    // Draw Things stores metadata in XMP format: {"lang":"x-default","value":"{JSON}"}
    if (metadataText.includes('"lang":"x-default"') && metadataText.includes('"value":')) {
      try {
        const xmpData = JSON.parse(metadataText);
        if (xmpData.value && typeof xmpData.value === 'string') {
          const innerJson = xmpData.value;
          // Check if the inner JSON contains Draw Things characteristics
          if (innerJson.includes('"c":') && (innerJson.includes('"model":') || innerJson.includes('"sampler":') || innerJson.includes('"scale":'))) {
            // Return in the expected format with Draw Things indicators so it gets routed to Draw Things parser
            return { parameters: 'Draw Things ' + innerJson, userComment: innerJson };
          }
        }
      } catch {
        // Not valid JSON, continue with other checks
      }
    }

    // A1111-style data is often not valid JSON, so we check for its characteristic pattern first.
    // Check for Civitai resources format first (A1111 without Model hash but with Civitai resources)
    if (metadataText.includes('Civitai resources:') && metadataText.includes('Steps:')) {
      return { parameters: metadataText };
    }
    if (metadataText.includes('Steps:') && metadataText.includes('Sampler:') && metadataText.includes('Model hash:')) {
      return { parameters: metadataText };
    }

    // Easy Diffusion uses similar format but without Model hash
    if (metadataText.includes('Prompt:') && metadataText.includes('Steps:') && metadataText.includes('Sampler:') && !metadataText.includes('Model hash:')) {
      return { parameters: metadataText };
    }

    // Midjourney uses parameter flags like --v, --ar, --q, --s
    if (metadataText.includes('--v') || metadataText.includes('--ar') || metadataText.includes('--q') || metadataText.includes('--s') || metadataText.includes('Midjourney')) {
      return { parameters: metadataText };
    }

    // Forge uses A1111-style parameters but includes "Forge" or "Gradio" indicators
    if ((metadataText.includes('Forge') || metadataText.includes('Gradio')) && 
        metadataText.includes('Steps:') && metadataText.includes('Sampler:') && metadataText.includes('Model hash:')) {
      return { parameters: metadataText };
    }

    // Draw Things (iOS/Mac AI app) - SIMPLIFIED: If it has Guidance Scale + Steps + Sampler, it's Draw Things
    if (metadataText.includes('Guidance Scale:') && metadataText.includes('Steps:') && metadataText.includes('Sampler:') &&
        !metadataText.includes('Model hash:') && !metadataText.includes('Forge') && !metadataText.includes('Gradio') &&
        !metadataText.includes('DreamStudio') && !metadataText.includes('Stability AI') && !metadataText.includes('--niji')) {
      // Extract UserComment JSON if available
      let userComment: string | undefined;
      if (exifData.UserComment || exifData.userComment || exifData['User Comment']) {
        const comment = exifData.UserComment || exifData.userComment || exifData['User Comment'];
        if (typeof comment === 'string' && comment.includes('{')) {
          userComment = comment;
        }
      }
      return { parameters: metadataText, userComment };
    }

    // Try to parse as JSON for other formats like SwarmUI, InvokeAI, ComfyUI, or DALL-E
    try {
      const parsedMetadata = JSON.parse(metadataText);

      const wrappedMetaHub = wrapMetaHubData(parsedMetadata);
      if (wrappedMetaHub) {
        return wrappedMetaHub;
      }

      // Check for DALL-E C2PA manifest
      if (parsedMetadata.c2pa_manifest ||
          (parsedMetadata.exif_data && (parsedMetadata.exif_data['openai:dalle'] ||
                                        parsedMetadata.exif_data.Software?.includes('DALL-E')))) {
        return parsedMetadata;
      }

      // Check for SwarmUI format (sui_image_params)
      if (parsedMetadata.sui_image_params) {
        return parsedMetadata;
      }

      if (isInvokeAIMetadata(parsedMetadata)) {
        return parsedMetadata;
      } else if (isComfyUIMetadata(parsedMetadata)) {
        return parsedMetadata;
      } else {
        return parsedMetadata;
      }
    } catch {
      // JSON parsing failed - check for ComfyUI patterns in raw text
      // ComfyUI sometimes stores workflow/prompt as JSON strings in EXIF
      if (metadataText.includes('"workflow"') || metadataText.includes('"prompt"') ||
          metadataText.includes('last_node_id') || metadataText.includes('class_type') ||
          metadataText.includes('Version: ComfyUI')) {
        // Try to extract workflow and prompt from the text
        try {
          // Look for workflow JSON
          const workflowMatch = metadataText.match(/"workflow"\s*:\s*(\{[^}]*\}|\[[^\]]*\]|"[^"]*")/);
          const promptMatch = metadataText.match(/"prompt"\s*:\s*(\{[^}]*\}|\[[^\]]*\]|"[^"]*")/);

          const comfyMetadata: Partial<ComfyUIMetadata> = {};

          if (workflowMatch) {
            try {
              comfyMetadata.workflow = JSON.parse(workflowMatch[1]);
            } catch {
              comfyMetadata.workflow = workflowMatch[1];
            }
          }

          if (promptMatch) {
            try {
              comfyMetadata.prompt = JSON.parse(promptMatch[1]);
            } catch {
              comfyMetadata.prompt = promptMatch[1];
            }
          }

          // If we found either workflow or prompt, return as ComfyUI metadata
          if (comfyMetadata.workflow || comfyMetadata.prompt) {
            return comfyMetadata;
          }

          // Special case: If we detected "Version: ComfyUI" but couldn't extract workflow/prompt,
          // this might be a ComfyUI image with parameters stored in A1111-style format
          // Return it as parameters so it gets parsed by A1111 parser which can handle ComfyUI format
          if (metadataText.includes('Version: ComfyUI')) {
            return { parameters: metadataText };
          }
        } catch {
          // Silent error - pattern matching failed
        }
      }

      // Silent error - JSON parsing may fail
      return null;
    }
  } catch {
    // Silent error - EXIF parsing may fail
    return null;
  }
}

export async function parseWebPMetadata(
  buffer: ArrayBuffer,
  truncationInfo?: { truncated: boolean }
): Promise<ImageMetadata | null> {
  try {
    // WebP stores EXIF in an 'EXIF' chunk within the RIFF container
    // We need to extract the EXIF chunk first, then parse it with exifr
    const view = new DataView(buffer);
    const decoder = new TextDecoder();

    const findExifTiffHeaderOffset = (bytes: Uint8Array): number => {
      if (bytes.length < 4) {
        return -1;
      }

      // JPEG-style EXIF header ("Exif\0\0") prefix
      if (bytes.length >= 6 &&
          bytes[0] === 0x45 && bytes[1] === 0x78 && bytes[2] === 0x69 && bytes[3] === 0x66 &&
          bytes[4] === 0x00 && bytes[5] === 0x00) {
        return 6;
      }

      // TIFF header at start
      if ((bytes[0] === 0x49 && bytes[1] === 0x49) || (bytes[0] === 0x4d && bytes[1] === 0x4d)) {
        return 0;
      }

      // Scan for TIFF header within the first 64 bytes (handles extra padding)
      const limit = Math.min(64, bytes.length - 4);
      for (let i = 0; i <= limit; i++) {
        if (bytes[i] === 0x49 && bytes[i + 1] === 0x49 && bytes[i + 2] === 0x2a && bytes[i + 3] === 0x00) {
          return i;
        }
        if (bytes[i] === 0x4d && bytes[i + 1] === 0x4d && bytes[i + 2] === 0x00 && bytes[i + 3] === 0x2a) {
          return i;
        }
      }

      // Fallback: find II/MM without the 0x2a marker (last resort)
      const fallbackLimit = Math.min(64, bytes.length - 2);
      for (let i = 0; i <= fallbackLimit; i++) {
        if ((bytes[i] === 0x49 && bytes[i + 1] === 0x49) || (bytes[i] === 0x4d && bytes[i + 1] === 0x4d)) {
          return i;
        }
      }

      return -1;
    };

    // Verify RIFF header
    if (decoder.decode(buffer.slice(0, 4)) !== 'RIFF') {
      return null;
    }

    // Verify WEBP format
    if (decoder.decode(buffer.slice(8, 12)) !== 'WEBP') {
      return null;
    }

    // Search for EXIF chunk
    let offset = 12; // Skip RIFF header and WEBP signature
    let exifChunkData: ArrayBuffer | null = null;

    while (offset + 8 <= view.byteLength) {
      const chunkType = decoder.decode(buffer.slice(offset, offset + 4));
      const chunkSize = view.getUint32(offset + 4, true); // Little-endian

      if (chunkType === 'EXIF') {
        // Found EXIF chunk!
        const exifStart = offset + 8; // Skip chunk header (type + size)
        // If the declared chunk runs past the (possibly head-read) buffer, the metadata
        // was cut off mid-file. Signal truncation so Phase B forces a full-file re-read
        // instead of caching a partial/garbled parse of a large workflow (#448).
        if (truncationInfo && exifStart + chunkSize > view.byteLength) {
          truncationInfo.truncated = true;
        }
        const rawExifData = buffer.slice(exifStart, exifStart + chunkSize);
        const rawBytes = new Uint8Array(rawExifData);
        const tiffHeaderOffset = findExifTiffHeaderOffset(rawBytes);

        if (tiffHeaderOffset >= 0) {
          exifChunkData = rawExifData.slice(tiffHeaderOffset);
        } else {
          // No TIFF header detected; attempt JSON extraction (MetaHub Save Node payloads)
          let jsonStartOffset = -1;
          for (let i = 0; i < rawBytes.length - 1; i++) {
            if (rawBytes[i] === 0x7b && rawBytes[i + 1] === 0x22) { // '{"'
              jsonStartOffset = i;
              break;
            }
          }

          if (jsonStartOffset >= 0) {
            const jsonBytes = rawExifData.slice(jsonStartOffset);
            const jsonString = decoder.decode(jsonBytes).trim();
            let braceCount = 0;
            let jsonEnd = -1;
            for (let i = 0; i < jsonString.length; i++) {
              if (jsonString[i] === '{') braceCount++;
              if (jsonString[i] === '}') braceCount--;
              if (braceCount === 0) {
                jsonEnd = i + 1;
                break;
              }
            }

            if (jsonEnd > 0) {
              const completeJson = jsonString.substring(0, jsonEnd);
              try {
                const parsed = JSON.parse(completeJson);
                const metaHubData = wrapMetaHubData(parsed);
                if (metaHubData) {
                  return metaHubData;
                }
              } catch {
                // Failed to parse JSON, continue
              }
            }
          }

          exifChunkData = rawExifData; // Try exifr anyway as fallback
        }

        break;
      }

      // Move to next chunk (align to even byte boundary)
      offset += 8 + chunkSize;
      if (chunkSize % 2 !== 0) offset += 1;
    }

    if (!exifChunkData) {
      return null;
    }

    // Now parse the EXIF data with exifr
    const exifData = await parse(exifChunkData, {
      userComment: true,
      xmp: true,
      mergeOutput: true,
      sanitize: false,
      reviveValues: true
    });

    if (!exifData) {
      return null;
    }

    if ((exifData as any).imagemetahub_data) {
      try {
        const parsed = typeof (exifData as any).imagemetahub_data === 'string'
          ? JSON.parse((exifData as any).imagemetahub_data)
          : (exifData as any).imagemetahub_data;
        const wrapped = wrapMetaHubData({ imagemetahub_data: parsed });
        if (wrapped) {
          return wrapped;
        }
      } catch {
        const wrapped = wrapMetaHubData({ imagemetahub_data: (exifData as any).imagemetahub_data });
        if (wrapped) {
          return wrapped;
        }
      }
    }

    // PRIORITY 0: Check for MetaHub Save Node JSON in ImageDescription (WebP save format)
    // MetaHub Save Node stores the IMH metadata as JSON in EXIF ImageDescription for WebP
    if (exifData.ImageDescription) {
      try {
        const imageDesc = typeof exifData.ImageDescription === 'string'
          ? exifData.ImageDescription
          : new TextDecoder('utf-8').decode(exifData.ImageDescription);

        const metaHubData = tryParseMetaHubJson(imageDesc);
        if (metaHubData) {
          return metaHubData;
        }
      } catch (e) {
        // Not JSON or not MetaHub metadata, continue with normal parsing
      }
    }

    const comfyExifGraph = extractComfyUIExifGraphMetadata(exifData);
    if (comfyExifGraph) {
      return comfyExifGraph;
    }

    // Fall back to regular JPEG parsing logic (UserComment, etc.)
    // Reuse the JPEG parsing by reconstructing metadataText
    let metadataText: string | Uint8Array | undefined =
      exifData.UserComment ||
      exifData.userComment ||
      exifData['User Comment'] ||
      exifData.ImageDescription ||
      exifData.Parameters ||
      exifData.Description ||
      null;

    if (!metadataText) {
      return null;
    }

    // Convert Uint8Array to string if needed
    if (metadataText instanceof Uint8Array) {
      let startOffset = 0;
      for (let i = 0; i < Math.min(20, metadataText.length); i++) {
        if (metadataText[i] === 0x7B) { // '{' character
          startOffset = i;
          break;
        }
      }
      if (startOffset === 0 && metadataText.length > 8) {
        startOffset = 8;
      }
      const cleanedData = Array.from(metadataText.slice(startOffset)).filter(byte => byte !== 0x00);
      metadataText = new TextDecoder('utf-8').decode(new Uint8Array(cleanedData));
    }

    const metaHubFromText = tryParseMetaHubJson(metadataText);
    if (metaHubFromText) {
      return metaHubFromText;
    }

    // Check for ComfyUI first
    if (metadataText.includes('Version: ComfyUI')) {
      return { parameters: metadataText };
    }

    // Check for A1111/other formats
    return { parameters: metadataText };
  } catch (e) {
    console.error('[WebP DEBUG] Error in parseWebPMetadata:', e);
    return null;
  }
}

// Extract dimensions without decoding the full image
function extractDimensionsFromBuffer(buffer: ArrayBuffer): { width: number; height: number } | null {
  const view = new DataView(buffer);
  const type = detectImageType(view);

  // PNG signature + IHDR
  if (type === 'png') {
    // IHDR chunk starts at byte 16, big-endian
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    if (width > 0 && height > 0) {
      return { width, height };
    }
    return null;
  }

  // JPEG SOF markers
  if (type === 'jpeg') {
    let offset = 2;
    const length = view.byteLength;
    while (offset < length) {
      if (view.getUint8(offset) !== 0xFF) {
        break;
      }
      const marker = view.getUint8(offset + 1);
      const size = view.getUint16(offset + 2, false);

      // SOF0 - SOF15 (except padding markers)
      if (marker >= 0xC0 && marker <= 0xC3 || marker >= 0xC5 && marker <= 0xC7 || marker >= 0xC9 && marker <= 0xCB || marker >= 0xCD && marker <= 0xCF) {
        const height = view.getUint16(offset + 5, false);
        const width = view.getUint16(offset + 7, false);
        if (width > 0 && height > 0) {
          return { width, height };
        }
        break;
      }

      // Prevent infinite loop
      if (size < 2) {
        break;
      }
      offset += 2 + size;
    }
    return null;
  }

  // WebP RIFF container
  if (type === 'webp') {
    let offset = 12;
    while (offset + 8 <= view.byteLength) {
      const chunkType = String.fromCharCode(
        view.getUint8(offset),
        view.getUint8(offset + 1),
        view.getUint8(offset + 2),
        view.getUint8(offset + 3)
      );
      const chunkSize = view.getUint32(offset + 4, true);
      const chunkDataOffset = offset + 8;
      const chunkDataEnd = chunkDataOffset + chunkSize;

      if (chunkDataEnd > view.byteLength) {
        break;
      }

      if (chunkType === 'VP8X' && chunkDataOffset + 10 <= view.byteLength) {
        const widthMinusOne = view.getUint8(chunkDataOffset + 4) |
          (view.getUint8(chunkDataOffset + 5) << 8) |
          (view.getUint8(chunkDataOffset + 6) << 16);
        const heightMinusOne = view.getUint8(chunkDataOffset + 7) |
          (view.getUint8(chunkDataOffset + 8) << 8) |
          (view.getUint8(chunkDataOffset + 9) << 16);
        return { width: widthMinusOne + 1, height: heightMinusOne + 1 };
      }

      if (chunkType === 'VP8 ' && chunkDataOffset + 10 <= view.byteLength) {
        const width = (view.getUint8(chunkDataOffset + 6) | (view.getUint8(chunkDataOffset + 7) << 8)) & 0x3FFF;
        const height = (view.getUint8(chunkDataOffset + 8) | (view.getUint8(chunkDataOffset + 9) << 8)) & 0x3FFF;
        if (width > 0 && height > 0) {
          return { width, height };
        }
      }

      if (chunkType === 'VP8L' && chunkDataOffset + 5 <= view.byteLength) {
        const signature = view.getUint8(chunkDataOffset);
        if (signature === 0x2f) {
          const b1 = view.getUint8(chunkDataOffset + 1);
          const b2 = view.getUint8(chunkDataOffset + 2);
          const b3 = view.getUint8(chunkDataOffset + 3);
          const b4 = view.getUint8(chunkDataOffset + 4);
          const width = 1 + (b1 | ((b2 & 0x3F) << 8));
          const height = 1 + (((b2 & 0xC0) >> 6) | (b3 << 2) | ((b4 & 0x0F) << 10));
          if (width > 0 && height > 0) {
            return { width, height };
          }
        }
      }

      offset = chunkDataEnd + (chunkSize % 2);
    }
  }

  if (type === 'avif') {
    return getAvifDimensions(buffer);
  }

  return null;
}

async function parseAvifForIndexing(
  buffer: ArrayBuffer,
  truncationInfo?: { truncated: boolean },
): Promise<ImageMetadata | null> {
  const result = await parseAvifMetadata(buffer);
  if (truncationInfo) {
    truncationInfo.truncated ||= result.metadataTruncated;
  }
  if (!isProduction && result.errors.length > 0) {
    console.warn('[AVIF] Metadata carrier warnings:', result.errors);
  }
  return result.rawMetadata as ImageMetadata | null;
}

// Main image metadata parser
async function parseImageMetadata(file: File): Promise<{ metadata: ImageMetadata | null; buffer: ArrayBuffer }> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  const detectedType = detectImageType(view);
  
  if (!isProduction) {
    console.log('[FILE DEBUG] Processing file:', {
      name: file.name,
      size: file.size,
      isPNG: detectedType === 'png',
      isJPEG: detectedType === 'jpeg',
      isWebP: detectedType === 'webp',
      isAvif: detectedType === 'avif',
    });
  }
  
  if (detectedType === 'png') {
    const result = await parsePNGMetadata(buffer);
    if (!isProduction) {
      console.log('[FILE DEBUG] PNG metadata result:', {
        name: file.name,
        hasResult: !!result,
        resultType: result ? Object.keys(result)[0] : 'none',
      });
    }
    return { metadata: result, buffer };
  }
  if (detectedType === 'jpeg') {
    return { metadata: await parseJPEGMetadata(buffer), buffer };
  }
  if (detectedType === 'webp') {
    return { metadata: await parseWebPMetadata(buffer), buffer };
  }
  if (detectedType === 'avif') {
    return { metadata: await parseAvifForIndexing(buffer), buffer };
  }
  return { metadata: null, buffer };
}

export const buildNormalizedMetadataFromMetaHubChunk = async (
  metaHubData: unknown,
  fallbackDims?: { width?: number; height?: number }
): Promise<BaseMetadata> => {
  const payload = metaHubData && typeof metaHubData === 'object'
    ? metaHubData as Record<string, any>
    : null;
  const mediaType = payload?.media_type === 'model3d' ? 'model3d' : undefined;
  const model3DMetadata = payload?.model_3d && typeof payload.model_3d === 'object'
    ? payload.model_3d
    : undefined;

  if (payload) {
    if (payload.generator === 'ComfyUI') {
      const rawTags = payload.imh_pro?.user_tags;
      // Optimization: Replace chained array methods with single loops
      // Impact: Reduces garbage collection overhead by eliminating O(N) intermediate array allocations during file indexing
      const tags: string[] = [];
      if (Array.isArray(rawTags)) {
        for (const tag of rawTags) {
          if (typeof tag === 'string') {
            const trimmed = tag.trim();
            if (trimmed.length > 0) {
              tags.push(trimmed);
            }
          }
        }
      } else if (typeof rawTags === 'string') {
        const splitTags = rawTags.split(',');
        for (let i = 0; i < splitTags.length; i++) {
          const trimmed = splitTags[i]!.trim();
          if (trimmed.length > 0) {
            tags.push(trimmed);
          }
        }
      }
      const notes = typeof payload.imh_pro?.notes === 'string' ? payload.imh_pro.notes : '';
      const explicitGenerationType = typeof payload.generation_type === 'string'
        ? payload.generation_type as BaseMetadata['generationType']
        : undefined;
      const explicitParentImage = payload.parent_image && typeof payload.parent_image === 'object'
        ? payload.parent_image
        : undefined;
      const explicitSourceImage = payload.source_image && typeof payload.source_image === 'object'
        ? payload.source_image
        : undefined;
      const width = fallbackDims?.width ?? 0;
      const height = fallbackDims?.height ?? 0;
      let inferredGenerationType: BaseMetadata['generationType'] | undefined;
      let inferredLineage: BaseMetadata['lineage'] | undefined;
      let recoveredMetadata: Record<string, any> | undefined;
      const hasPromptGraph = Boolean(
        (payload.workflow && typeof payload.workflow === 'object')
        || (payload.prompt_api && typeof payload.prompt_api === 'object')
        || (payload.prompt && typeof payload.prompt === 'object')
      );
      const hasLegacyKrea2FalsePrompt = isLegacyKrea2FalsePromptPayload(payload);
      const embeddedLorasAreValid = Array.isArray(payload.loras) && payload.loras.every((lora: unknown) =>
        typeof lora === 'string'
        || Boolean(lora && typeof lora === 'object' && typeof (lora as Record<string, unknown>).name === 'string')
      );
      const needsGraphRecovery = hasPromptGraph;

      if (needsGraphRecovery) {
        recoveredMetadata = await parseComfyUIMetadataEnhanced({ imagemetahub_data: payload });
        inferredGenerationType = recoveredMetadata.generationType as BaseMetadata['generationType'] | undefined;
        inferredLineage = recoveredMetadata.lineage as BaseMetadata['lineage'] | undefined;
      }

      let prompt = recoveredMetadata?.prompt ?? (isNonBlankPromptText(payload.prompt) ? payload.prompt : '');
      if (hasLegacyKrea2FalsePrompt) {
        const recoveredPrompt = recoveredMetadata?.prompt;
        prompt = isNonBlankPromptText(recoveredPrompt) ? recoveredPrompt : '';
      }

      return {
        prompt,
        negativePrompt: recoveredMetadata?.negativePrompt
          ?? (isNonBlankPromptText(payload.negativePrompt) ? payload.negativePrompt : ''),
        model: typeof payload.model === 'string' ? payload.model : '',
        models: typeof payload.model === 'string' && payload.model ? [payload.model] : [],
        width,
        height,
        seed: typeof payload.seed === 'number' ? payload.seed : undefined,
        steps: typeof payload.steps === 'number' ? payload.steps : 0,
        cfgScale: typeof payload.cfg === 'number' ? payload.cfg : undefined,
        cfg_scale: typeof payload.cfg === 'number' ? payload.cfg : undefined,
        scheduler: typeof payload.scheduler === 'string' ? payload.scheduler : '',
        sampler: typeof payload.sampler_name === 'string' ? payload.sampler_name : '',
        loras: embeddedLorasAreValid && Array.isArray(payload.loras) && payload.loras.length > 0
          ? payload.loras
          : recoveredMetadata?.loras || [],
        tags,
        notes,
        vae: typeof payload.vae === 'string' ? payload.vae : undefined,
        denoise: typeof payload.denoise === 'number' ? payload.denoise : undefined,
        generationType: explicitGenerationType || inferredGenerationType,
        lineage: explicitGenerationType
          ? {
              detection: 'explicit',
              denoiseStrength: payload.denoise ?? null,
              maskBlur: payload.mask_blur ?? null,
              maskedContent: payload.masked_content ?? null,
              resizeMode: payload.resize_mode ?? null,
              sourceImage: explicitParentImage || explicitSourceImage,
              workflowSourceImage: explicitParentImage && explicitSourceImage
                ? explicitSourceImage
                : undefined,
            }
          : inferredLineage,
        imh_attribution: payload.imh_attribution || null,
        _analytics: payload.analytics || null,
        _metahub_pro: payload.imh_pro || null,
        _detection_method: 'metahub_chunk_direct',
        generator: 'ComfyUI',
        media_type: mediaType,
        model_3d: model3DMetadata,
      };
    }
  }

  const enhancedResult = await parseComfyUIMetadataEnhanced({ imagemetahub_data: metaHubData });
  const width = fallbackDims?.width ?? 0;
  const height = fallbackDims?.height ?? 0;

  return {
    prompt: enhancedResult.prompt || '',
    negativePrompt: enhancedResult.negativePrompt || '',
    model: enhancedResult.model || '',
    models: enhancedResult.model ? [enhancedResult.model] : [],
    width,
    height,
    seed: enhancedResult.seed,
    steps: enhancedResult.steps || 0,
    cfgScale: enhancedResult.cfg,
    cfg_scale: enhancedResult.cfg,
    scheduler: enhancedResult.scheduler || '',
    sampler: enhancedResult.sampler_name || '',
    loras: enhancedResult.loras || [],
    tags: enhancedResult.tags || [],
    notes: enhancedResult.notes || '',
    vae: enhancedResult.vae,
    denoise: enhancedResult.denoise,
    generationType: enhancedResult.generationType,
    lineage: enhancedResult.lineage,
    imh_attribution: enhancedResult.imh_attribution || null,
    _analytics: enhancedResult._analytics || null,
    _metahub_pro: enhancedResult._metahub_pro || null,
    _detection_method: enhancedResult._detection_method,
    generator: 'ComfyUI',
    media_type: mediaType,
    model_3d: model3DMetadata,
  };
};

const MODEL_3D_METADATA_MAX_BYTES = 16 * 1024 * 1024;

const parseMaybeJson = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(sanitizeJson(value));
  } catch {
    return value;
  }
};

const normalizeModel3DAssetExtras = (extras: unknown): ImageMetadata | null => {
  if (!extras || typeof extras !== 'object' || Array.isArray(extras)) return null;
  const record = extras as Record<string, unknown>;
  const imageMetaHubData = parseMaybeJson(record.imagemetahub_data);
  if (imageMetaHubData && typeof imageMetaHubData === 'object' && !Array.isArray(imageMetaHubData)) {
    return { imagemetahub_data: imageMetaHubData } as ImageMetadata;
  }
  const workflow = parseMaybeJson(record.workflow);
  const prompt = parseMaybeJson(record.prompt);
  if ((workflow && typeof workflow === 'object') || (prompt && typeof prompt === 'object')) {
    return {
      ...(workflow && typeof workflow === 'object' ? { workflow } : {}),
      ...(prompt && typeof prompt === 'object' ? { prompt } : {}),
    } as ImageMetadata;
  }
  return null;
};

export const parseModel3DMetadataFromBuffer = (buffer: ArrayBuffer, extension: string): ImageMetadata | null => {
  try {
    if (buffer.byteLength > MODEL_3D_METADATA_MAX_BYTES + 20) return null;
    if (extension !== '.glb' || buffer.byteLength < 20) return null;
    const view = new DataView(buffer);
    if (view.getUint32(0, false) !== 0x676c5446) return null;
    const jsonLength = view.getUint32(12, true);
    const jsonType = view.getUint32(16, true);
    if (jsonType !== 0x4e4f534a || jsonLength <= 0 || jsonLength > MODEL_3D_METADATA_MAX_BYTES || 20 + jsonLength > buffer.byteLength) {
      return null;
    }
    const text = trimJsonChunkPadding(new TextDecoder().decode(buffer.slice(20, 20 + jsonLength)));
    const document = JSON.parse(text);
    return normalizeModel3DAssetExtras(document?.asset?.extras);
  } catch {
    return null;
  }
};

const readGlbMetadataFromFile = async (file: File): Promise<ImageMetadata | null> => {
  const header = await file.slice(0, 20).arrayBuffer();
  if (header.byteLength < 20) return null;
  const view = new DataView(header);
  if (view.getUint32(0, false) !== 0x676c5446 || view.getUint32(16, true) !== 0x4e4f534a) return null;
  const jsonLength = view.getUint32(12, true);
  if (jsonLength <= 0 || jsonLength > MODEL_3D_METADATA_MAX_BYTES || 20 + jsonLength > file.size) return null;
  return parseModel3DMetadataFromBuffer(await file.slice(0, 20 + jsonLength).arrayBuffer(), '.glb');
};

/**
 * Processes a single file entry to extract metadata and create an IndexedImage object.
 * Optimized version that accepts pre-loaded file data to avoid redundant IPC calls.
 */
async function processSingleFileOptimized(
  fileEntry: CatalogFileEntry,
  directoryId: string,
  fileData?: ArrayBuffer,
  profile?: PhaseProfileSample,
  options: { compactRawMetadata?: boolean } = {}
): Promise<IndexedImage | null> {
  try {
    if (isExrFileName(fileEntry.handle.name)) return indexExrEntry(fileEntry, directoryId);
    const totalStart = profile ? performance.now() : 0;
    const parseStart = profile ? performance.now() : 0;
    let rawMetadata: ImageMetadata | null;
    let sidecarJson: EasyDiffusionJson | null = null;
    let bufferForDimensions: ArrayBuffer | undefined;
    let fileSizeValue: number | undefined = fileEntry.size;
    // Set to true if a container metadata parser had to stop early because an
    // item or chunk ran past the head-read buffer. Threaded through to the returned
    // IndexedImage (`_metadataTruncated`) so the Phase B enrichment loop can tell
    // "genuinely no metadata" apart from "metadata chunk was cut off mid-file" and
    // decide whether a full-file re-read is needed.
    const metadataTruncationInfo = { truncated: false };
    const inferredType = resolveCatalogMimeType(fileEntry.handle.name, fileEntry.type);
    const isVideo = isVideoFileName(fileEntry.handle.name) || inferredType.startsWith('video/');
    const isAudio = isAudioFileName(fileEntry.handle.name) || inferredType.startsWith('audio/');
    const isModel3D = isModel3DFileName(fileEntry.handle.name, inferredType);
    const handleWithBoard = fileEntry.handle as ElectronFileHandle & { _boardId?: string };
    const absolutePath = handleWithBoard?._filePath;
    const boardId = handleWithBoard?._boardId;
    let videoInfo: VideoInfo | null = null;
    let audioInfo: AudioInfo | null = null;

    if (isModel3D) {
      const extension = getFileExtension(fileEntry.handle.name);
      const boardModelReader = boardId ? (window as any).electronAPI?.boardsReadModel3DMetadata : undefined;
      const readModel3DMetadata = boardId ? undefined : (window as any).electronAPI?.readModel3DMetadata;
      if (isElectron && absolutePath && (boardModelReader || readModel3DMetadata)) {
        const reply = boardModelReader
          ? await boardModelReader({ boardId, filePath: absolutePath })
          : await readModel3DMetadata({ filePath: absolutePath });
        const result = boardModelReader && reply?.success ? { success: true, ...reply.data } : reply;
        const modelMetadata = result?.success && result.metadata
          ? result.metadata as ImageMetadata
          : null;
        rawMetadata = modelMetadata && (result.source === 'sidecar' || result.source === 'embedded')
          ? { ...modelMetadata, _provenanceMetadataSource: result.source } as ImageMetadata
          : modelMetadata;
      } else if (extension !== '.glb') {
        rawMetadata = null;
      } else {
        const file = await fileEntry.handle.getFile();
        const modelMetadata = await readGlbMetadataFromFile(file);
        rawMetadata = modelMetadata
          ? { ...modelMetadata, _provenanceMetadataSource: 'embedded' } as ImageMetadata
          : null;
        fileSizeValue = fileSizeValue ?? file.size;
      }
    } else if (isVideo || isAudio) {
      const mediaResult = await readMediaMetadataFromElectron(fileEntry);
      rawMetadata = mediaResult.rawMetadata;
      videoInfo = mediaResult.videoInfo ?? null;
      audioInfo = mediaResult.audioInfo ?? null;
    } else if (fileData) {
      // OPTIMIZED: Parse directly from ArrayBuffer; avoid creating File/Blob
      const view = new DataView(fileData);
      const detectedType = detectImageType(view);
      if (detectedType === 'png') {
        rawMetadata = await parsePNGMetadata(fileData, metadataTruncationInfo);
      } else if (detectedType === 'jpeg') {
        rawMetadata = await parseJPEGMetadata(fileData);
      } else if (detectedType === 'webp') {
        rawMetadata = await parseWebPMetadata(fileData, metadataTruncationInfo);
      } else if (detectedType === 'avif') {
        rawMetadata = await parseAvifForIndexing(fileData, metadataTruncationInfo);
      } else {
        rawMetadata = null;
      }
      bufferForDimensions = fileData;
      fileSizeValue = fileSizeValue ?? fileData.byteLength;
    } else if (isElectron && absolutePath && (boardId ? (window as any).electronAPI?.boardsReadFile : (window as any).electronAPI?.readFile)) {
      const fileResult = boardId
        ? await (window as any).electronAPI.boardsReadFile({ boardId, filePath: absolutePath })
        : await (window as any).electronAPI.readFile(absolutePath);
      if (!fileResult.success || !fileResult.data) {
        throw new Error(fileResult.error || `Failed to read file: ${fileEntry.handle.name}`);
      }
      const raw = fileResult.data as ArrayBuffer | ArrayBufferView;
      if (raw instanceof ArrayBuffer) {
        fileData = raw;
      } else if (ArrayBuffer.isView(raw)) {
        const view = raw as ArrayBufferView;
        const copy = new Uint8Array(view.byteLength);
        copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
        fileData = copy.buffer;
      } else {
        throw new Error(`Failed to read file: ${fileEntry.handle.name}`);
      }
      const view = new DataView(fileData);
      const detectedType = detectImageType(view);
      if (detectedType === 'png') {
        rawMetadata = await parsePNGMetadata(fileData, metadataTruncationInfo);
      } else if (detectedType === 'jpeg') {
        rawMetadata = await parseJPEGMetadata(fileData);
      } else if (detectedType === 'webp') {
        rawMetadata = await parseWebPMetadata(fileData, metadataTruncationInfo);
      } else if (detectedType === 'avif') {
        rawMetadata = await parseAvifForIndexing(fileData, metadataTruncationInfo);
      } else {
        rawMetadata = null;
      }
      bufferForDimensions = fileData;
      fileSizeValue = fileSizeValue ?? fileData.byteLength;
    } else {
      const file = await fileEntry.handle.getFile();
      const parsed = await parseImageMetadata(file);
      rawMetadata = parsed.metadata;
      bufferForDimensions = parsed.buffer;
      fileSizeValue = fileSizeValue ?? file.size;
    }

    // Metadata acquired from the media carrier is embedded. Sidecar fallbacks below
    // replace this source explicitly when the file itself has no usable metadata.
    if (rawMetadata && !('_provenanceMetadataSource' in rawMetadata)) {
      rawMetadata = { ...rawMetadata, _provenanceMetadataSource: 'embedded' } as ImageMetadata;
    }

    // Try to read sidecar JSON for Easy Diffusion (fallback if no embedded metadata)
    let resolvedAbsolutePath = absolutePath;
    if (!resolvedAbsolutePath && isElectron && (window as any).electronAPI?.joinPaths) {
      try {
        const joinResult = await (window as any).electronAPI.joinPaths(directoryId, fileEntry.path);
        if (joinResult?.success && joinResult.path) {
          resolvedAbsolutePath = joinResult.path;
        }
      } catch {
        // Ignore join failures and keep existing path.
      }
    }
    if (!rawMetadata) {
      sidecarJson = await tryReadEasyDiffusionSidecarJson(fileEntry.path, resolvedAbsolutePath, boardId);
      if (sidecarJson) {
        rawMetadata = { ...sidecarJson, _provenanceMetadataSource: 'sidecar' } as ImageMetadata;
      }
    }
    if (profile) {
      profile.parseMs = performance.now() - parseStart;
    }

    const normalizeStart = profile ? performance.now() : 0;

// ==============================================================================
// SUBSTITUA o bloco inteiro de parsing (linhas ~304-360) por este código:
// Comece a substituir em: let normalizedMetadata: BaseMetadata | undefined;
// Termine antes de: // Read actual image dimensions
// ==============================================================================

let normalizedMetadata: BaseMetadata | undefined;
if (rawMetadata) {
  const rawMetadataRecord = rawMetadata as Record<string, unknown>;
  const isAvifCarrier = rawMetadataRecord._carrierFormat === 'avif';

  // Priority 0: Check for MetaHub Save Node chunk (iTXt imagemetahub_data)
  // This has highest priority as it contains pre-extracted, validated metadata
  // AVIF is the exception: its standalone standard XMP documents are canonical,
  // while `imagemetahub_data` is retained only as a legacy fallback.
  if ('imagemetahub_data' in rawMetadata && !isAvifCarrier) {
    try {
      const metaHubData = (rawMetadata as { imagemetahub_data: unknown }).imagemetahub_data;
      normalizedMetadata = await buildNormalizedMetadataFromMetaHubChunk(metaHubData);
    } catch (e) {
      console.error('[FileIndexer] Failed to parse MetaHub chunk:', e);
      // Fall through to other parsers
    }
  }

  // Priority 0.5: MetaHub Save Video metadata (container comment JSON)
  if (!normalizedMetadata && 'videometahub_data' in rawMetadata) {
    normalizedMetadata = parseVideoMetaHubMetadata(rawMetadata) ?? undefined;
  }

  // Priority 1: Check for text-based formats (A1111, Forge, Fooocus all use 'parameters' string)
  // ComfyUI save nodes can include an A1111-compatible `parameters` string beside
  // their canonical prompt/workflow graph. Let the graph parser win in that case.
  if (!normalizedMetadata && 'parameters' in rawMetadata && typeof rawMetadata.parameters === 'string'
      && !hasUsableComfyGraphMetadata(rawMetadata)) {
    const params = rawMetadata.parameters;
    
    // Sub-priority 2.0: Check if parameters contains SwarmUI JSON format
    // SwarmUI can save metadata as JSON string in parameters field
    if (params.trim().startsWith('{') && params.includes('sui_image_params')) {
      try {
        const parsedParams = JSON.parse(params);
        if (parsedParams.sui_image_params) {
          normalizedMetadata = parseSwarmUIMetadata(parsedParams as SwarmUIMetadata);
        }
      } catch {
        // Not valid SwarmUI JSON, continue with other checks
      }
    }
    
    // Sub-priority 2.1: SD.Next (has "App: SD.Next" indicator)
    if (!normalizedMetadata && params.includes('App: SD.Next')) {
      normalizedMetadata = parseSDNextMetadata(params);
    }
    
    // Sub-priority 2.2: Forge (most specific - has Model hash + Forge/Gradio OR Forge version pattern)
    // Forge versions follow pattern: f2.0.1, f1.10.0, etc.
    else if (!normalizedMetadata &&
        (params.includes('Forge') || params.includes('Gradio') || /Version:\s*f\d+\./i.test(params)) &&
        params.includes('Steps:') && params.includes('Sampler:') && params.includes('Model hash:')) {
      normalizedMetadata = parseForgeMetadata(rawMetadata);
    }
    
    // Sub-priority 2.3: Fooocus (specific indicators but NO Model hash)
    // CRITICAL: Must check for absence of Model hash to avoid capturing Forge/A1111
    else if (!normalizedMetadata && (params.includes('Fooocus') || 
             (params.includes('Sharpness:') && !params.includes('Model hash:')))) {
      normalizedMetadata = parseFooocusMetadata(rawMetadata as FooocusMetadata);
    }
    
    // Sub-priority 2.4: A1111/ComfyUI hybrid (has Model hash or Version indicators, or Civitai resources)
    // This catches: standard A1111, ComfyUI with A1111 format, and A1111 with Civitai resources
    // NOTE: Forge versions (f2.0.1, etc.) are now handled by Forge parser above
    else if (!normalizedMetadata && (params.includes('Model hash:') ||
             params.includes('Version: ComfyUI') ||
             params.includes('Distilled CFG Scale') ||
             /Module\s*\d+:/i.test(params) ||
             params.includes('Civitai resources:'))) {
      normalizedMetadata = parseA1111Metadata(params);
    }
    
    // Sub-priority 2.5: Other parameter-based formats
    else if (!normalizedMetadata && (params.includes('DreamStudio') || params.includes('Stability AI'))) {
      normalizedMetadata = parseDreamStudioMetadata(params);
    }
    else if (!normalizedMetadata && (params.includes('iPhone') || params.includes('iPad') || params.includes('Draw Things')) &&
             !params.includes('Model hash:')) {
      const userComment = 'userComment' in rawMetadata ? String(rawMetadata.userComment) : undefined;
      normalizedMetadata = parseDrawThingsMetadata(params, userComment);
    }
    else if (!normalizedMetadata && params.includes('--niji')) {
      normalizedMetadata = parseNijiMetadata(params);
    }
    else if (!normalizedMetadata && (params.includes('--v') || params.includes('--ar') || params.includes('Midjourney'))) {
      normalizedMetadata = parseMidjourneyMetadata(params);
    }
    else if (!normalizedMetadata && params.includes('Prompt:') && params.includes('Steps:')) {
      // Generic SD-like format - try Easy Diffusion
      normalizedMetadata = parseEasyDiffusionMetadata(params);
    }
    else if (!normalizedMetadata) {
      // Fallback: Try A1111 parser for any other parameter string
      normalizedMetadata = parseA1111Metadata(params);
    }
  }
  
  // Priority 2: Check for ComfyUI (has unique 'workflow' structure)
  if (!normalizedMetadata && isComfyUIMetadata(rawMetadata)) {
    const comfyMetadata = rawMetadata as ComfyUIMetadata;
    let workflow = comfyMetadata.workflow;
    let prompt = comfyMetadata.prompt;
    try {
      if (typeof workflow === 'string') {
        workflow = JSON.parse(sanitizeJson(workflow));
      }
      if (typeof prompt === 'string') {
        prompt = JSON.parse(sanitizeJson(prompt));
      }
    } catch (e) {
      // console.error("Failed to parse ComfyUI workflow/prompt JSON:", e);
    }
    if (!workflow && !prompt) {
      prompt = rawMetadata as any;
    }
    const resolvedParams = resolvePromptFromGraph(workflow, prompt);
    const model3DLineage = isModel3D
      ? resolveModel3DLineageFromGraph(workflow, prompt)
      : null;
    normalizedMetadata = {
      prompt: resolvedParams.prompt || '',
      negativePrompt: resolvedParams.negativePrompt || '',
      model: resolvedParams.model || '',
      models: resolvedParams.model ? [resolvedParams.model] : [],
      width: 0,
      height: 0,
      seed: resolvedParams.seed,
      steps: resolvedParams.steps || 0,
      cfgScale: resolvedParams.cfg,
      cfg_scale: resolvedParams.cfg,
      scheduler: resolvedParams.scheduler || '',
      sampler: resolvedParams.sampler_name || '',
      loras: normalizeComfyLoras(resolvedParams),
      vae: resolvedParams.vae || resolvedParams.vaes?.[0]?.name,
      denoise: resolvedParams.denoise,
      generationType: model3DLineage?.generationType || resolvedParams.generationType,
      lineage: model3DLineage?.lineage || resolvedParams.lineage,
    };
  }

  // Priority 3: SwarmUI (has unique 'sui_image_params' structure)
  if (!normalizedMetadata && isSwarmUIMetadata(rawMetadata)) {
    normalizedMetadata = parseSwarmUIMetadata(rawMetadata as SwarmUIMetadata);
  }
  
  // Priority 4: Easy Diffusion JSON (simple JSON with 'prompt' field)
  if (!normalizedMetadata && isEasyDiffusionJson(rawMetadata)) {
    normalizedMetadata = parseEasyDiffusionJson(rawMetadata as EasyDiffusionJson);
  }
  
  // Priority 5: DALL-E (has C2PA manifest)
  if (!normalizedMetadata && isDalleMetadata(rawMetadata)) {
    normalizedMetadata = parseDalleMetadata(rawMetadata);
  }
  
  // Priority 6: Firefly (has C2PA with Adobe signatures)
  if (!normalizedMetadata && isFireflyMetadata(rawMetadata)) {
    normalizedMetadata = parseFireflyMetadata(rawMetadata, fileData!);
  }
  
  // Priority 7: InvokeAI (fallback for remaining metadata)
  if (!normalizedMetadata && isInvokeAIMetadata(rawMetadata)) {
    normalizedMetadata = parseInvokeAIMetadata(rawMetadata as InvokeAIMetadata);
  }
  
  // Priority 8: Unknown format
  if (!normalizedMetadata) {
    // Unknown metadata format, no parser applied
  }
  if (!normalizedMetadata && isVideo && videoInfo) {
    normalizedMetadata = {
      prompt: '',
      model: '',
      width: videoInfo.width ?? 0,
      height: videoInfo.height ?? 0,
      steps: 0,
      scheduler: '',
      media_type: 'video',
      video: videoInfo,
    };
  }
  if (!normalizedMetadata && isAudio) {
    normalizedMetadata = {
      prompt: '',
      model: '',
      width: 0,
      height: 0,
      steps: 0,
      scheduler: '',
      media_type: 'audio',
      audio: audioInfo,
    };
  }

  // If we still couldn't normalize, try sidecar JSON as a final fallback.
  if (!normalizedMetadata) {
    if (!sidecarJson) {
      sidecarJson = await tryReadEasyDiffusionSidecarJson(fileEntry.path, absolutePath);
    }
    if (sidecarJson) {
      rawMetadata = { ...sidecarJson, _provenanceMetadataSource: 'sidecar' } as ImageMetadata;
      normalizedMetadata = parseEasyDiffusionJson(sidecarJson);
    }
  }

  if ('imagemetahub_extension' in rawMetadata) {
    normalizedMetadata = applyImageMetaHubAvifExtension(
      normalizedMetadata as Record<string, unknown> | undefined,
      rawMetadataRecord.imagemetahub_extension,
    ) as BaseMetadata | undefined;
  }
}

if (!normalizedMetadata && isAudio) {
  normalizedMetadata = {
    prompt: '',
    model: '',
    width: 0,
    height: 0,
    steps: 0,
    scheduler: '',
    media_type: 'audio',
    audio: audioInfo,
  };
}
if (!normalizedMetadata && isModel3D) {
  normalizedMetadata = {
    prompt: '',
    model: '',
    width: 0,
    height: 0,
    steps: 0,
    scheduler: '',
    media_type: 'model3d',
    model_3d: { format: getFileExtension(fileEntry.handle.name).slice(1) },
  };
}
if (normalizedMetadata && isAudio) {
  normalizedMetadata.width = normalizedMetadata.width || 0;
  normalizedMetadata.height = normalizedMetadata.height || 0;
  normalizedMetadata.media_type = 'audio';
  normalizedMetadata.audio = normalizedMetadata.audio ?? audioInfo;
}
if (normalizedMetadata && isVideo) {
  normalizedMetadata.width = videoInfo?.width || normalizedMetadata.width || 0;
  normalizedMetadata.height = videoInfo?.height || normalizedMetadata.height || 0;
  normalizedMetadata.media_type = 'video';
  normalizedMetadata.video = normalizedMetadata.video ?? videoInfo;
  normalizedMetadata.audio = normalizedMetadata.audio ?? audioInfo;
}
if (normalizedMetadata && isModel3D) {
  normalizedMetadata.width = 0;
  normalizedMetadata.height = 0;
  normalizedMetadata.media_type = 'model3d';
  normalizedMetadata.model_3d = normalizedMetadata.model_3d ?? {
    format: getFileExtension(fileEntry.handle.name).slice(1),
  };
}

// ==============================================================================
// FIM DA SUBSTITUIÇÃO - O código seguinte (Read actual image dimensions) 
// deve permanecer como está
// ==============================================================================
    if (profile) {
      profile.normalizeMs = performance.now() - normalizeStart;
    }
    const fallbackType = inferMimeTypeFromName(fileEntry.handle.name);
    const normalizedFileType = inferredType ?? fallbackType;
    const normalizedFileSize = fileSizeValue ?? 0;

    // Read actual image dimensions - OPTIMIZED: Only if not already in metadata
    const dimensionsStart = profile ? performance.now() : 0;
    if (normalizedMetadata && (!normalizedMetadata.width || !normalizedMetadata.height) && bufferForDimensions) {
      const dims = extractDimensionsFromBuffer(bufferForDimensions);
      if (dims) {
        normalizedMetadata.width = normalizedMetadata.width || dims.width;
        normalizedMetadata.height = normalizedMetadata.height || dims.height;
      }
    }
    if (profile) {
      profile.dimensionsMs = performance.now() - dimensionsStart;
    }

    const workflowNodes = extractWorkflowNodeTypesFromMetadata(rawMetadata);

    // Determine the best date for sorting (generation date vs file date)
    const sortDate = resolveFileSortDate(
      fileEntry.birthtimeMs,
      fileEntry.contentModifiedMs,
      fileEntry.lastModified
    );

    if (profile) {
      profile.totalMs = performance.now() - totalStart;
    }

    const runtimeMetadata = options.compactRawMetadata === false
      ? buildUncompactedRawMetadataForRuntime(rawMetadata, normalizedMetadata)
      : compactRawMetadataForRuntime(rawMetadata, normalizedMetadata);

    return {
      id: `${directoryId}::${fileEntry.path}`,
      name: fileEntry.handle.name,
      handle: fileEntry.handle,
      thumbnailStatus: 'pending',
      thumbnailError: null,
      directoryId,
      metadata: runtimeMetadata.metadata,
      metadataString: runtimeMetadata.metadataString,
      lastModified: sortDate, // Use the determined sort date
      contentModifiedMs: fileEntry.contentModifiedMs ?? fileEntry.lastModified,
      models: normalizedMetadata?.models || [],
      loras: normalizedMetadata?.loras || [],
      sampler: normalizedMetadata?.sampler || '',
      scheduler: normalizedMetadata?.scheduler || '',
      board: normalizedMetadata?.board || '',
      prompt: normalizedMetadata?.prompt || '',
      negativePrompt: normalizedMetadata?.negativePrompt || '',
      cfgScale: normalizedMetadata?.cfgScale ?? normalizedMetadata?.cfg_scale ?? null,
      steps: normalizedMetadata?.steps || null,
      seed: normalizedMetadata?.seed || null,
      dimensions: isModel3D ? undefined : (normalizedMetadata?.dimensions || `${normalizedMetadata?.width || 0}x${normalizedMetadata?.height || 0}`),
      workflowNodes,
      metadataParserRevision: PARSER_VERSION,
      fileSize: normalizedFileSize,
      fileType: normalizedFileType,
      _metadataTruncated: metadataTruncationInfo.truncated,
    } as IndexedImage;
  } catch (error) {
    console.error(`Skipping file ${fileEntry.handle.name} due to an error:`, error);
    return null;
  }
}

export async function reparseIndexedImage(
  image: IndexedImage,
  directoryPath: string,
  options: { compactRawMetadata?: boolean } = {}
): Promise<IndexedImage | null> {
  const boardId = (image.handle as ElectronFileHandle & { _boardId?: string })?._boardId;
  const isModel3D = isModel3DFileName(
    image.name,
    image.fileType ?? inferMimeTypeFromName(image.name)
  );
  if (
    !window.electronAPI?.joinPaths
    || (boardId
      ? (isModel3D ? !window.electronAPI.boardsReadModel3DMetadata : !window.electronAPI.boardsReadFile)
      : (isModel3D ? !window.electronAPI.readModel3DMetadata : !window.electronAPI.readFile))
  ) {
    throw new Error('Metadata reparsing is only available in the desktop app.');
  }

  const [, relativePath = image.name] = image.id.split('::');
  const joined = await window.electronAPI.joinPaths(directoryPath, relativePath);
  if (!joined.success || !joined.path) {
    throw new Error(joined.error || 'Failed to resolve the image path.');
  }

  const absolutePath = joined.path;
  let fileData: ArrayBuffer | undefined;
  if (!isModel3D && !isExrFileName(image.name) && !isVideoFileName(image.name) && !isAudioFileName(image.name)) {
    const readResult = boardId
      ? await window.electronAPI.boardsReadFile!({ boardId, filePath: absolutePath })
      : await window.electronAPI.readFile(absolutePath);
    if (!readResult.success || !readResult.data) {
      const errorMessage = 'error' in readResult && readResult.error ? readResult.error : 'Failed to read the image file.';
      const error = new Error(errorMessage);
      if ('code' in readResult && readResult.code) {
        (error as Error & { code?: string }).code = readResult.code;
      }
      throw error;
    }
    const bytes = new Uint8Array(readResult.data);
    fileData = bytes.slice().buffer;
  }

  let stats: { size?: number; mtimeMs?: number; birthtimeMs?: number } | undefined;
  if (boardId) {
    const boardStats = window.electronAPI.boardsStatFile
      ? await window.electronAPI.boardsStatFile({ boardId, filePath: absolutePath })
      : null;
    stats = boardStats?.success ? boardStats.data : undefined;
  } else {
    const statsResult = window.electronAPI.getFileStats
      ? await window.electronAPI.getFileStats(absolutePath)
      : { success: false } as { success: boolean; stats?: any; error?: string };
    stats = statsResult.success ? statsResult.stats : undefined;
  }

  const fileEntry: CatalogFileEntry = {
    handle: {
      name: image.name,
      kind: 'file',
      _filePath: absolutePath,
      ...(boardId ? { _boardId: boardId } : {}),
    } as ElectronFileHandle,
    path: relativePath,
    lastModified: typeof stats?.mtimeMs === 'number' ? stats.mtimeMs : image.lastModified,
    contentModifiedMs: typeof stats?.mtimeMs === 'number'
      ? stats.mtimeMs
      : (image.contentModifiedMs ?? image.lastModified),
    size: typeof stats?.size === 'number' ? stats.size : image.fileSize,
    type: image.fileType ?? inferMimeTypeFromName(image.name),
    birthtimeMs: normalizeBirthtimeMs(stats?.birthtimeMs),
  };

  return processSingleFileOptimized(
    fileEntry,
    image.directoryId || image.id.split('::')[0] || '',
    fileData,
    undefined,
    options
  );
}

const getRelativePathWithinDirectory = (filePath: string, directoryPath: string): string | null => {
  const normalizedFile = normalizeFilesystemPath(filePath);
  const normalizedDirectory = normalizeFilesystemPath(directoryPath);
  const fileKey = getFilesystemPathComparisonKey(normalizedFile);
  const directoryKey = getFilesystemPathComparisonKey(normalizedDirectory);

  const directoryPrefix = directoryKey.endsWith('/') ? directoryKey : `${directoryKey}/`;
  if (fileKey === directoryKey || !fileKey.startsWith(directoryPrefix)) {
    return null;
  }

  return normalizedFile.slice(normalizedDirectory.length).replace(/^\/+/, '');
};

export async function indexImageFileAtPath(
  filePath: string,
  directory: Pick<Directory, 'id' | 'name' | 'path'>,
): Promise<IndexedImage | null> {
  if (!window.electronAPI?.readFile || !window.electronAPI?.getFileStats) {
    throw new Error('Indexing saved images is only available in the desktop app.');
  }

  const relativePath = getRelativePathWithinDirectory(filePath, directory.path);
  if (!relativePath) {
    return null;
  }

  const readResult = await window.electronAPI.readFile(filePath);
  if (!readResult.success || !readResult.data) {
    throw new Error(readResult.error || 'Failed to read the saved image file.');
  }

  const statsResult = await window.electronAPI.getFileStats(filePath);
  const stats = statsResult.success ? statsResult.stats : undefined;
  const fileName = relativePath.split('/').pop() || relativePath;
  const bytes = new Uint8Array(readResult.data);
  const fileData = bytes.slice().buffer;
  const fileEntry: CatalogFileEntry = {
    handle: {
      name: fileName,
      kind: 'file',
      _filePath: filePath,
      getFile: async () => new File([fileData.slice(0) as any], fileName, {
        type: inferMimeTypeFromName(fileName),
        lastModified: typeof stats?.mtimeMs === 'number' ? stats.mtimeMs : Date.now(),
      }),
    } as ElectronFileHandle,
    path: relativePath,
    lastModified: typeof stats?.mtimeMs === 'number' ? stats.mtimeMs : Date.now(),
    contentModifiedMs: typeof stats?.mtimeMs === 'number' ? stats.mtimeMs : undefined,
    size: typeof stats?.size === 'number' ? stats.size : fileData.byteLength,
    type: inferMimeTypeFromName(fileName),
    birthtimeMs: normalizeBirthtimeMs(stats?.birthtimeMs),
  };

  const indexed = await processSingleFileOptimized(fileEntry, directory.id, fileData);
  if (!indexed) {
    return null;
  }

  return {
    ...indexed,
    directoryId: directory.id,
    directoryName: directory.name,
  };
}

/**
 * Processes an array of file entries in batches to avoid blocking the main thread.
 * Invokes a callback with each batch of processed images.
 * OPTIMIZED: Uses batch file reading in Electron to reduce IPC overhead.
 */
interface CatalogEntryState {
  image: IndexedImage;
  chunkIndex: number;
  chunkOffset: number;
  needsEnrichment: boolean;
  source?: CatalogFileEntry;
}

interface PhaseTelemetry {
  startTime: number;
  processed: number;
  bytesWritten: number;
  ipcCalls: number;
  diskWrites: number;
  flushMs: number;
  flushChunks: number;
  headReadMs: number;
  headReadFiles: number;
  tailReadMs: number;
  tailReadFiles: number;
  tailReadHits: number;
  fullReadMs: number;
  fullReadFiles: number;
  profileSamples: number;
  profileTotalMs: number;
  profileParseMs: number;
  profileNormalizeMs: number;
  profileDimensionsMs: number;
  rendererDispatchMs: number;
  rendererDispatchBatches: number;
  rendererDispatchImages: number;
  metadataKinds: Record<string, number>;
  fileTypes: Record<string, number>;
}

interface PhaseProfileSample {
  totalMs: number;
  parseMs: number;
  normalizeMs: number;
  dimensionsMs: number;
}

interface ProcessFilesOptions {
  asyncHeadReads?: boolean;
  cacheWriter?: IncrementalCacheWriter | null;
  concurrency?: number;
  flushChunkSize?: number;
  preloadedImages?: IndexedImage[];
  fileStats?: Map<string, { size?: number; type?: string; birthtimeMs?: number }>;
  onEnrichmentBatch?: (batch: IndexedImage[]) => void;
  enrichmentBatchSize?: number;
  onEnrichmentProgress?: (progress: { processed: number; total: number } | null) => void;
  hydratePreloadedImages?: boolean;
  provenanceIdentityForPath?: (relativePath: string) => Pick<IndexedImage, 'assetId' | 'revisionId' | 'provenanceLocationId' | 'provenanceRootId'> | undefined;
}

export interface ProcessFilesResult {
  phaseB: Promise<void>;
}

const MAX_INLINE_RAW_METADATA_BYTES = 32 * 1024;
const RAW_METADATA_PREVIEW_BYTES = 4096;

function buildUncompactedRawMetadataForRuntime(
  rawMetadata: ImageMetadata | null,
  normalizedMetadata?: BaseMetadata
): { metadata: IndexedImage['metadata']; metadataString: string } {
  if (!rawMetadata || Object.keys(rawMetadata).length === 0) {
    return {
      metadata: normalizedMetadata ? { normalizedMetadata } as IndexedImage['metadata'] : {},
      metadataString: '',
    };
  }

  const metadata = normalizedMetadata
    ? { ...rawMetadata, normalizedMetadata } as IndexedImage['metadata']
    : rawMetadata as IndexedImage['metadata'];

  return {
    metadata,
    metadataString: JSON.stringify(rawMetadata),
  };
}

export function compactRawMetadataForRuntime(
  rawMetadata: ImageMetadata | null,
  normalizedMetadata?: BaseMetadata
): { metadata: IndexedImage['metadata']; metadataString: string } {
  if (!rawMetadata || Object.keys(rawMetadata).length === 0) {
    return {
      metadata: normalizedMetadata ? { normalizedMetadata } as IndexedImage['metadata'] : {},
      metadataString: '',
    };
  }

  const seedExact = readLosslessSeed({ ...rawMetadata, normalizedMetadata });
  if (seedExact && normalizedMetadata) normalizedMetadata = { ...normalizedMetadata, seedExact };

  const rawMetadataString = JSON.stringify(rawMetadata);
  if (rawMetadataString.length <= MAX_INLINE_RAW_METADATA_BYTES) {
    return {
      metadata: normalizedMetadata
        ? { ...rawMetadata, normalizedMetadata } as IndexedImage['metadata']
        : rawMetadata,
      metadataString: rawMetadataString,
    };
  }

  const compactedRawMetadata: Record<string, unknown> = {
    _rawMetadataCompacted: true,
    _rawMetadataSizeBytes: rawMetadataString.length,
    _rawMetadataKeys: Object.keys(rawMetadata),
    _modelHashEvidence: readModelHashEvidence(rawMetadata),
  };

  if ('parameters' in rawMetadata && typeof rawMetadata.parameters === 'string') {
    compactedRawMetadata.parametersPreview = rawMetadata.parameters.slice(0, RAW_METADATA_PREVIEW_BYTES);
  }

  for (const key of ['_carrierFormat', '_carrierConflicts', '_provenanceMetadataSource', 'imagemetahub_extension'] as const) {
    if (key in rawMetadata) {
      compactedRawMetadata[key] = (rawMetadata as Record<string, unknown>)[key];
    }
  }

  if ('imagemetahub_data' in rawMetadata && rawMetadata.imagemetahub_data && typeof rawMetadata.imagemetahub_data === 'object') {
    const payload = rawMetadata.imagemetahub_data as Record<string, unknown>;
    compactedRawMetadata.imagemetahub_data = {
      generator: payload.generator,
      source_generator: payload.source_generator,
      edited_at: payload.edited_at,
      exported_at: payload.exported_at,
      edit: payload.edit,
      analytics: payload.analytics,
      _analytics: payload._analytics,
      imh_pro: payload.imh_pro,
      _metahub_pro: payload._metahub_pro,
      imh_attribution: payload.imh_attribution,
    };
  }

  if (normalizedMetadata) {
    compactedRawMetadata.normalizedMetadata = normalizedMetadata;
  }

  return {
    metadata: compactedRawMetadata as IndexedImage['metadata'],
    metadataString: JSON.stringify(compactedRawMetadata),
  };
}

function mapIndexedImageToCache(image: IndexedImage): CacheImageMetadata {
  return {
    metadataParserRevision: image.metadataParserRevision ?? 0,
    id: image.id,
    name: image.name,
    metadataString: image.metadataString,
    metadata: image.metadata,
    lastModified: image.lastModified,
    contentModifiedMs: image.contentModifiedMs,
    models: image.models,
    loras: image.loras,
    sampler: image.sampler,
    scheduler: image.scheduler,
    board: image.board,
    prompt: image.prompt,
    negativePrompt: image.negativePrompt,
    cfgScale: image.cfgScale,
    steps: image.steps,
    seed: image.seed,
    dimensions: image.dimensions,
    workflowNodes: image.workflowNodes,
    enrichmentState: image.enrichmentState,
    fileSize: image.fileSize,
    fileType: image.fileType,
    assetId: image.assetId,
    revisionId: image.revisionId,
    provenanceLocationId: image.provenanceLocationId,
    provenanceRootId: image.provenanceRootId,
    clusterId: image.clusterId,
    clusterPosition: image.clusterPosition,
    autoTags: image.autoTags,
    autoTagsGeneratedAt: image.autoTagsGeneratedAt,
    autoTagsGeneration: image.autoTagsGeneration,
  };
}

export async function processFiles(
  fileEntries: CatalogFileEntry[],
  setProgress: (progress: { current: number; total: number }) => void,
  onBatchProcessed: (batch: IndexedImage[]) => void,
  directoryId: string,
  directoryName: string,
  scanSubfolders: boolean,
  _onDeletion: (deletedFileIds: string[]) => void,
  abortSignal?: AbortSignal,
  waitWhilePaused?: () => Promise<void>,
  options: ProcessFilesOptions = {}
): Promise<ProcessFilesResult> {
  if (abortSignal?.aborted) {
    return { phaseB: Promise.resolve() };
  }

  const cacheWriter = options.cacheWriter ?? null;
  const chunkThreshold = options.flushChunkSize ?? cacheWriter?.targetChunkSize ?? 512;
  const concurrencyLimit = options.concurrency ?? 4;
  const enrichmentBatchSize = options.enrichmentBatchSize ?? 384;
  const statsLookup = options.fileStats ?? new Map<string, { size?: number; type?: string; birthtimeMs?: number }>();

  const phaseAStats: PhaseTelemetry = {
    startTime: performance.now(),
    processed: 0,
    bytesWritten: 0,
    ipcCalls: 0,
    diskWrites: 0,
    flushMs: 0,
    flushChunks: 0,
    headReadMs: 0,
    headReadFiles: 0,
    tailReadMs: 0,
    tailReadFiles: 0,
    tailReadHits: 0,
    fullReadMs: 0,
    fullReadFiles: 0,
    profileSamples: 0,
    profileTotalMs: 0,
    profileParseMs: 0,
    profileNormalizeMs: 0,
    profileDimensionsMs: 0,
    rendererDispatchMs: 0,
    rendererDispatchBatches: 0,
    rendererDispatchImages: 0,
    metadataKinds: {},
    fileTypes: {},
  };
  const phaseBStats: PhaseTelemetry = {
    startTime: 0,
    processed: 0,
    bytesWritten: 0,
    ipcCalls: 0,
    diskWrites: 0,
    flushMs: 0,
    flushChunks: 0,
    headReadMs: 0,
    headReadFiles: 0,
    tailReadMs: 0,
    tailReadFiles: 0,
    tailReadHits: 0,
    fullReadMs: 0,
    fullReadFiles: 0,
    profileSamples: 0,
    profileTotalMs: 0,
    profileParseMs: 0,
    profileNormalizeMs: 0,
    profileDimensionsMs: 0,
    rendererDispatchMs: 0,
    rendererDispatchBatches: 0,
    rendererDispatchImages: 0,
    metadataKinds: {},
    fileTypes: {},
  };

  performance.mark('indexing:phaseA:start');
  console.log('[indexing:perf]', {
    event: 'process-files:start',
    directoryId,
    directoryName,
    newFiles: fileEntries.length,
    preloadedImages: options.preloadedImages?.length ?? 0,
    scanSubfolders,
    concurrency: concurrencyLimit,
    cacheWriter: Boolean(cacheWriter),
    flushChunkSize: chunkThreshold,
    enrichmentBatchSize,
  });

  const catalogState = new Map<string, CatalogEntryState>();
  const chunkRecords: CacheImageMetadata[][] = [];
  const chunkMap = new Map<string, { chunkIndex: number; offset: number }>();
  const enrichmentQueue: CatalogEntryState[] = [];
  const chunkBuffer: IndexedImage[] = [];
  const uiBatch: IndexedImage[] = [];
  const totalPhaseAFiles = (options.preloadedImages?.length ?? 0) + fileEntries.length;
  const totalNewFiles = fileEntries.length;
  const PHASE_A_UI_BATCH_SIZE =
    totalPhaseAFiles >= 50_000
      ? 240
      : totalPhaseAFiles >= 20_000
        ? 120
        : 50;
  const MAX_CACHE_CHUNK_BYTES = 8_000_000;
  const CACHE_CHUNK_OVERHEAD_BYTES = 512;
  let processedNew = 0;
  let nextPhaseALog = 5000;
  const throttledPhaseAProgress = throttle(
    (progress: { current: number; total: number }) => {
      setProgress(progress);
    },
    250
  );

  const pushUiBatch = async (force = false) => {
    if (uiBatch.length === 0) {
      return;
    }
    if (!force && uiBatch.length < PHASE_A_UI_BATCH_SIZE) {
      return;
    }
    onBatchProcessed([...uiBatch]);
    uiBatch.length = 0;
    await new Promise(resolve => setTimeout(resolve, 0));
  };

  const flushChunk = async (force = false) => {
    if (chunkBuffer.length === 0) {
      return;
    }
    if (!force && chunkBuffer.length < chunkThreshold) {
      return;
    }

    const pendingImages = chunkBuffer.splice(0, chunkBuffer.length);
    let cursor = 0;

    const estimateEntryBytes = (entry: CacheImageMetadata): number => {
      const metadataLength = entry.metadataString ? entry.metadataString.length : 0;
      if (metadataLength > 0) {
        return metadataLength + CACHE_CHUNK_OVERHEAD_BYTES;
      }
      try {
        return JSON.stringify(entry).length + CACHE_CHUNK_OVERHEAD_BYTES;
      } catch {
        return CACHE_CHUNK_OVERHEAD_BYTES;
      }
    };

    const buildSizeCappedEntry = (image: IndexedImage, entryBytes: number): CacheImageMetadata => {
      const cacheEntry = mapIndexedImageToCache(image);
      if (entryBytes <= MAX_CACHE_CHUNK_BYTES) {
        return cacheEntry;
      }

      const normalizedMetadata = image.metadata?.normalizedMetadata;
      const safeMetadata = normalizedMetadata ? { normalizedMetadata } : {};
      const safeMetadataString = normalizedMetadata ? JSON.stringify(safeMetadata) : '';

      console.warn(
        '[indexing] Oversized cache entry detected, using stubbed metadata for IPC:',
        image.name,
        `(${entryBytes} bytes)`
      );

      return {
        ...cacheEntry,
        metadata: safeMetadata,
        metadataString: safeMetadataString,
      };
    };

    while (cursor < pendingImages.length) {
      const chunkImages: IndexedImage[] = [];
      let metadataChunk: CacheImageMetadata[] = [];
      let estimatedBytes = 0;

      while (cursor < pendingImages.length) {
        const candidate = pendingImages[cursor];
        const rawEntry = mapIndexedImageToCache(candidate);
        const entryBytes = estimateEntryBytes(rawEntry);
        const cacheEntry = buildSizeCappedEntry(candidate, entryBytes);
        const finalEntryBytes = estimateEntryBytes(cacheEntry);

        if (chunkImages.length > 0) {
          if (chunkImages.length >= chunkThreshold) {
            break;
          }
          if (estimatedBytes + finalEntryBytes > MAX_CACHE_CHUNK_BYTES) {
            break;
          }
        }

        chunkImages.push(candidate);
        metadataChunk.push(cacheEntry);
        estimatedBytes += finalEntryBytes;
        cursor += 1;
      }

      if (chunkImages.length === 0 && cursor < pendingImages.length) {
        const candidate = pendingImages[cursor];
        const rawEntry = mapIndexedImageToCache(candidate);
        const entryBytes = estimateEntryBytes(rawEntry);
        const cacheEntry = buildSizeCappedEntry(candidate, entryBytes);
        chunkImages.push(candidate);
        metadataChunk.push(cacheEntry);
        estimatedBytes = estimateEntryBytes(cacheEntry);
        cursor += 1;
      }

      const chunkIndex = chunkRecords.length;

      if (cacheWriter) {
        const flushStart = performance.now();
        const writtenChunk = await cacheWriter.append(chunkImages, metadataChunk);
        metadataChunk = writtenChunk;
        const duration = performance.now() - flushStart;
        const bytesWritten = JSON.stringify(writtenChunk).length;
        phaseAStats.bytesWritten += bytesWritten;
        phaseAStats.diskWrites += 1;
        phaseAStats.ipcCalls += 1;
        performance.mark('indexing:phaseA:chunk-flush', {
          detail: { chunkIndex, durationMs: duration, bytesWritten }
        });
      }

      chunkRecords.push(metadataChunk);

      chunkImages.forEach((img, offset) => {
        chunkMap.set(img.id, { chunkIndex, offset });
        const entry = catalogState.get(img.id);
        if (entry) {
          entry.chunkIndex = chunkIndex;
          entry.chunkOffset = offset;
        }
      });
    }
  };

  const maybeLogPhaseA = () => {
    if (phaseAStats.processed === 0) {
      return;
    }
    if (phaseAStats.processed >= nextPhaseALog || phaseAStats.processed === totalPhaseAFiles) {
      const elapsed = performance.now() - phaseAStats.startTime;
      const avg = phaseAStats.processed > 0 ? elapsed / phaseAStats.processed : 0;
      console.log('[indexing]', {
        phase: 'A',
        files: phaseAStats.processed,
        ipc_calls: phaseAStats.ipcCalls,
        writes: phaseAStats.diskWrites,
        bytes_written: phaseAStats.bytesWritten,
        avg_ms_per_file: Number(avg.toFixed(2)),
      });
      nextPhaseALog += 5000;
    }
  };

  const registerCatalogImage = async (
    image: IndexedImage,
    source: CatalogFileEntry | undefined,
    needsEnrichment: boolean,
    countTowardsProgress: boolean,
    emitToUi: boolean = true
  ) => {
    if (abortSignal?.aborted) {
      return;
    }

    const entry: CatalogEntryState = {
      image,
      chunkIndex: -1,
      chunkOffset: -1,
      needsEnrichment,
      source,
    };
    catalogState.set(image.id, entry);

    if (needsEnrichment && source) {
      enrichmentQueue.push(entry);
    }

    if (emitToUi) {
      uiBatch.push(image);
    }
    chunkBuffer.push(image);

    phaseAStats.processed += 1;
    maybeLogPhaseA();

    if (countTowardsProgress) {
      processedNew += 1;
      throttledPhaseAProgress({ current: processedNew, total: totalNewFiles });
    }

    if (emitToUi) {
      await pushUiBatch();
    }
    await flushChunk();
  };

  const buildCatalogStub = (
    entry: CatalogFileEntry,
    needsEnrichment: boolean
  ): IndexedImage => {
    const stat = statsLookup.get(entry.path);
    const fileSize = entry.size ?? stat?.size;
    const inferredType = resolveCatalogMimeType(entry.handle.name, entry.type, stat?.type);
    const sortDate = resolveFileSortDate(
      normalizeBirthtimeMs(entry.birthtimeMs) ?? normalizeBirthtimeMs(stat?.birthtimeMs),
      entry.contentModifiedMs,
      entry.lastModified
    );
    const catalogMetadata = {
      phase: 'catalog',
      fileSize,
      fileType: inferredType,
      lastModified: sortDate,
    } as any;

    const metadataString = JSON.stringify({
      phase: 'catalog',
      fileSize,
      fileType: inferredType,
      lastModified: sortDate,
    });

    const provenanceIdentity = options.provenanceIdentityForPath?.(entry.path);
    return {
      id: `${directoryId}::${entry.path}`,
      name: entry.handle.name,
      handle: entry.handle,
      thumbnailStatus: 'pending',
      thumbnailError: null,
      directoryId,
      directoryName,
      metadata: catalogMetadata,
      metadataString,
      lastModified: sortDate,
      contentModifiedMs: entry.contentModifiedMs ?? entry.lastModified,
      models: [],
      loras: [],
      sampler: '',
      scheduler: '',
      board: undefined,
      prompt: undefined,
      negativePrompt: undefined,
      cfgScale: undefined,
      steps: undefined,
      seed: undefined,
      dimensions: undefined,
      workflowNodes: [],
      enrichmentState: needsEnrichment ? 'catalog' : 'enriched',
      fileSize,
      fileType: inferredType,
      ...provenanceIdentity,
    };
  };

  // Phase A: load any cached images first so they are part of the catalog output
  const preloadedImages = options.preloadedImages ?? [];
  const hydratePreloadedImages = options.hydratePreloadedImages ?? true;
  for (const image of preloadedImages) {
    const idPrefix = `${directoryId}::`;
    const originalRelativePath = image.id.startsWith(idPrefix)
      ? image.id.slice(idPrefix.length)
      : image.name;
    const provenanceIdentity = options.provenanceIdentityForPath?.(originalRelativePath);
    const stub = {
      ...image,
      ...provenanceIdentity,
      directoryId,
      directoryName,
      enrichmentState: image.enrichmentState ?? 'enriched',
      fileSize: image.fileSize ?? statsLookup.get(image.name)?.size,
      fileType: image.fileType ?? statsLookup.get(image.name)?.type,
    } as IndexedImage;
    await registerCatalogImage(stub, undefined, false, false, hydratePreloadedImages);
  }

  if (preloadedImages.length > 0) {
    await flushChunk(true);
    await pushUiBatch(true);
  }

  const supportedMediaRegex = buildSupportedMediaRegex();
  const imageFiles = fileEntries.filter(entry => supportedMediaRegex.test(entry.handle.name));

  const asyncPool = async <T, R>(
    concurrency: number,
    iterable: T[],
    iteratorFn: (item: T) => Promise<R>
  ): Promise<R[]> => {
    const ret: Promise<R>[] = [];
    const executing = new Set<Promise<R>>();

    try {
      for (const item of iterable) {
        if (abortSignal?.aborted) {
          break;
        }

        const p = Promise.resolve().then(() => iteratorFn(item));
        ret.push(p);
        executing.add(p);
        const clean = () => executing.delete(p);
        p.then(clean).catch(clean);
        if (executing.size >= concurrency) {
          await Promise.race(executing);
        }
      }

      return await Promise.all(ret);
    } catch (error) {
      // Do not leave in-flight parsers running after a persistence failure.
      await Promise.allSettled(ret);
      throw error;
    }
  };

  const useOptimizedPath = isElectron && (window as any).electronAPI?.readFilesBatch;
  const useHeadRead = isElectron && (window as any).electronAPI?.readFilesHeadBatch;
  const useTailRead = isElectron && (window as any).electronAPI?.readFilesTailBatch;
  const FILE_READ_BATCH_SIZE = 64; // Reduced from 128 to avoid IPC clogging
  const HEAD_READ_MAX_BYTES = 64 * 1024; // Reduced from 256KB to 64KB
  const TAIL_READ_MAX_BYTES = 512 * 1024;
  const FULL_READ_FALLBACK_MAX_FILE_BYTES = 32 * 1024 * 1024;
  const FULL_READ_FALLBACK_MAX_BATCH_BYTES = 96 * 1024 * 1024;
  const TAIL_SCAN_SAMPLE_LIMIT = 256;
  let tailScanAttempts = 0;
  let tailScanHits = 0;
  let tailScanEnabled = true;

  const processEnrichmentResult = (entry: CatalogEntryState, enriched: IndexedImage | null) => {
    if (!enriched) {
      return null;
    }

    const merged: IndexedImage = {
      ...entry.image,
      metadata: enriched.metadata,
      metadataParserRevision: enriched.metadataParserRevision,
      metadataString: enriched.metadataString,
      lastModified: enriched.lastModified,
      contentModifiedMs: enriched.contentModifiedMs,
      models: enriched.models,
      loras: enriched.loras,
      sampler: enriched.sampler,
      scheduler: enriched.scheduler,
      board: enriched.board,
      prompt: enriched.prompt,
      negativePrompt: enriched.negativePrompt,
      cfgScale: enriched.cfgScale,
      steps: enriched.steps,
      seed: enriched.seed,
      dimensions: enriched.dimensions,
      workflowNodes: enriched.workflowNodes,
      enrichmentState: 'enriched',
    };

    entry.image = merged;
    const loc = chunkMap.get(merged.id);
    if (loc) {
      const cacheRecord = chunkRecords[loc.chunkIndex][loc.offset];
      Object.assign(cacheRecord, mapIndexedImageToCache(merged));
    }

    return merged;
  };

  for (const entry of imageFiles) {
    if (abortSignal?.aborted) {
      break;
    }

    if (waitWhilePaused) {
      await waitWhilePaused();
      if (abortSignal?.aborted) {
        break;
      }
    }

    const stub = buildCatalogStub(entry, true);
    await registerCatalogImage(stub, entry, true, true);
  }

  await flushChunk(true);
  await pushUiBatch(true);

  if (cacheWriter && !abortSignal?.aborted) {
    const finalizeStart = performance.now();
    await cacheWriter.finalize();
    const finalizeDuration = performance.now() - finalizeStart;
    const bytesWritten = JSON.stringify({
      id: `${directoryId}-${scanSubfolders ? 'recursive' : 'flat'}`,
      imageCount: totalPhaseAFiles,
    }).length;
    phaseAStats.bytesWritten += bytesWritten;
    phaseAStats.diskWrites += 1;
    phaseAStats.ipcCalls += 1;
    performance.mark('indexing:phaseA:finalize', { detail: { durationMs: finalizeDuration, bytesWritten } });
  }

  performance.mark('indexing:phaseA:complete', {
    detail: { elapsedMs: performance.now() - phaseAStats.startTime, files: phaseAStats.processed }
  });
  const phaseAElapsedMs = performance.now() - phaseAStats.startTime;

  throttledPhaseAProgress.cancel();
  if (totalNewFiles > 0) {
    setProgress({ current: totalNewFiles, total: totalNewFiles });
  }

  const ipcPerThousand = totalPhaseAFiles > 0 ? (phaseAStats.ipcCalls / totalPhaseAFiles) * 1000 : 0;
  performance.mark('indexing:phaseA:ipc-per-1k', { detail: { value: ipcPerThousand } });
  const writesPerThousand = totalPhaseAFiles > 0 ? (phaseAStats.diskWrites / totalPhaseAFiles) * 1000 : 0;
  console.log('[indexing:perf]', {
    event: 'phase-a:complete',
    directoryId,
    files: phaseAStats.processed,
    newFiles: totalNewFiles,
    preloadedImages: preloadedImages.length,
    catalogEntries: catalogState.size,
    enrichmentQueued: enrichmentQueue.length,
    chunks: chunkRecords.length,
    ipcCalls: phaseAStats.ipcCalls,
    diskWrites: phaseAStats.diskWrites,
    bytesWritten: phaseAStats.bytesWritten,
    ipcPerThousand: Number(ipcPerThousand.toFixed(2)),
    writesPerThousand: Number(writesPerThousand.toFixed(2)),
    durationMs: Number(phaseAElapsedMs.toFixed(2)),
  });

  if (typeof process !== 'undefined' && process.env.NODE_ENV !== 'production' && totalPhaseAFiles > 0) {
    if (ipcPerThousand > 10) {
      throw new Error(`Phase A IPC calls per 1k files exceeded limit: ${ipcPerThousand.toFixed(2)}`);
    }
    if (writesPerThousand > 5) {
      throw new Error(`Phase A disk writes per 1k files exceeded limit: ${writesPerThousand.toFixed(2)}`);
    }
  }

  const needsEnrichment = enrichmentQueue.filter(entry => entry.needsEnrichment && entry.source);
  const totalEnrichment = needsEnrichment.length;

  if (totalEnrichment === 0) {
    performance.mark('indexing:phaseB:start');
    performance.mark('indexing:phaseB:complete', { detail: { elapsedMs: 0, files: 0 } });
    options.onEnrichmentProgress?.(null);
    console.log('[indexing:perf]', {
      event: 'phase-b:skipped',
      directoryId,
      reason: 'no-enrichment-needed',
      totalElapsedMs: Number((performance.now() - phaseAStats.startTime).toFixed(2)),
    });
    return { phaseB: Promise.resolve() };
  }

  const nextPhaseBLogInitial = 2000;
  const nextPhaseBLogStep = 5000;
  const phaseBLogIntervalMs = 60_000;
  let nextPhaseBLog = nextPhaseBLogInitial;
  let lastPhaseBLogTime = 0;
  const profileSampleRate = 100;
  let profileCounter = 0;

  // Throttle progress updates to every 300ms to avoid excessive re-renders
  const throttledEnrichmentProgress = throttle(
    (progress: { processed: number; total: number } | null) => {
      options.onEnrichmentProgress?.(progress);
    },
    300
  );

  const runEnrichmentPhase = async () => {
    phaseBStats.startTime = performance.now();
    lastPhaseBLogTime = phaseBStats.startTime;
    performance.mark('indexing:phaseB:start');

    const queue = [...needsEnrichment];
    throttledEnrichmentProgress({ processed: 0, total: totalEnrichment });
    const resultsBatch: IndexedImage[] = [];
    const reportMemory = (event: 'start' | 'checkpoint' | 'complete' | 'cancelled', details: Record<string, number> = {}) => {
      const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
      if (!api?.enrichmentMemoryDiagnosticsEnabled) return;
      try { api.reportEnrichmentMemory?.({
        event, processed: phaseBStats.processed, total: totalEnrichment,
        heapUsedBytes: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize,
        ...details,
      }); } catch { /* Optional diagnostics must not stop enrichment. */ }
    };
    const checkpoints = createEnrichmentCheckpoints({
      total: totalEnrichment,
      write: cacheWriter ? async (chunkIndex) => {
        const metadata = chunkRecords[chunkIndex];
        const start = performance.now();
        await cacheWriter.overwrite(chunkIndex, metadata);
        const durationMs = performance.now() - start;
        phaseBStats.bytesWritten += JSON.stringify(metadata).length;
        phaseBStats.diskWrites += 1;
        phaseBStats.ipcCalls += 1;
        phaseBStats.flushMs += durationMs;
        phaseBStats.flushChunks += 1;
        performance.mark('indexing:phaseB:chunk-flush', { detail: { chunkIndex, durationMs } });
      } : undefined,
      onSaved: (processed, chunks) => {
        reportMemory('checkpoint', { processed, chunks });
      },
    });
    reportMemory('start');

    const logPhaseBProgress = (queueLength: number) => {
      const now = performance.now();
      const elapsed = now - phaseBStats.startTime;
      const shouldLogCount = phaseBStats.processed >= nextPhaseBLog;
      const shouldLogTime = now - lastPhaseBLogTime >= phaseBLogIntervalMs;
      if (shouldLogCount || shouldLogTime || phaseBStats.processed === queueLength) {
        const avg = phaseBStats.processed > 0 ? elapsed / phaseBStats.processed : 0;
        const profileSamples = phaseBStats.profileSamples;
        const profileAvgTotal = profileSamples > 0 ? phaseBStats.profileTotalMs / profileSamples : 0;
        const profileAvgParse = profileSamples > 0 ? phaseBStats.profileParseMs / profileSamples : 0;
        const profileAvgNormalize = profileSamples > 0 ? phaseBStats.profileNormalizeMs / profileSamples : 0;
        const profileAvgDimensions = profileSamples > 0 ? phaseBStats.profileDimensionsMs / profileSamples : 0;
        const flushAvgMs = phaseBStats.flushChunks > 0 ? phaseBStats.flushMs / phaseBStats.flushChunks : 0;
        const headReadAvgMs = phaseBStats.headReadFiles > 0 ? phaseBStats.headReadMs / phaseBStats.headReadFiles : 0;
        const tailReadAvgMs = phaseBStats.tailReadFiles > 0 ? phaseBStats.tailReadMs / phaseBStats.tailReadFiles : 0;
        const fullReadAvgMs = phaseBStats.fullReadFiles > 0 ? phaseBStats.fullReadMs / phaseBStats.fullReadFiles : 0;
        const rendererDispatchAvgMs = phaseBStats.rendererDispatchBatches > 0
          ? phaseBStats.rendererDispatchMs / phaseBStats.rendererDispatchBatches
          : 0;

        console.log('[indexing]', {
          phase: 'B',
          files: phaseBStats.processed,
          avg_ms_per_file: Number(avg.toFixed(2)),
          ipc_calls: phaseBStats.ipcCalls,
          head_read_avg_ms: Number(headReadAvgMs.toFixed(2)),
          full_read_avg_ms: Number(fullReadAvgMs.toFixed(2)),
          profile_avg_total_ms: Number(profileAvgTotal.toFixed(2)),
          profile_avg_parse_ms: Number(profileAvgParse.toFixed(2)),
          profile_avg_normalize_ms: Number(profileAvgNormalize.toFixed(2)),
          profile_avg_dimensions_ms: Number(profileAvgDimensions.toFixed(2)),
          flush_avg_ms: Number(flushAvgMs.toFixed(2)),
          renderer_batch_avg_ms: Number(rendererDispatchAvgMs.toFixed(2)),
          renderer_batches_dispatched: phaseBStats.rendererDispatchBatches,
          renderer_images_dispatched: phaseBStats.rendererDispatchImages,
          pending_results_batch: resultsBatch.length,
          metadata_kinds: phaseBStats.metadataKinds,
          file_types: phaseBStats.fileTypes,
          ...(phaseBStats.tailReadHits > 0
            ? {
                tail_read_hits: phaseBStats.tailReadHits,
                tail_read_avg_ms: Number(tailReadAvgMs.toFixed(2)),
              }
            : {}),
          ...(phaseBStats.fullReadFiles > 0
            ? {
                full_read_files: phaseBStats.fullReadFiles,
              }
            : {}),
        });

        if (shouldLogCount) {
          nextPhaseBLog += nextPhaseBLogStep;
        }
        lastPhaseBLogTime = now;
      }
    };

    const commitBatch = async (force = false) => {
      if (resultsBatch.length > 0) {
        const dispatchBatch = [...resultsBatch];
        const dispatchStart = performance.now();
        options.onEnrichmentBatch?.(dispatchBatch);
        const dispatchDuration = performance.now() - dispatchStart;
        phaseBStats.rendererDispatchMs += dispatchDuration;
        phaseBStats.rendererDispatchBatches += 1;
        phaseBStats.rendererDispatchImages += dispatchBatch.length;
        traceCacheDebug('indexer:phaseB:dispatchBatch', () => ({
          batchCount: dispatchBatch.length,
          details: {
            durationMs: Number(dispatchDuration.toFixed(2)),
            processed: phaseBStats.processed,
            totalEnrichment,
            pendingResultsBeforeClear: resultsBatch.length,
          },
        }));
        resultsBatch.length = 0;
      }

      await checkpoints.flush(force);
    };

    const applyMergedEntry = async (
      entry: CatalogEntryState,
      enriched: IndexedImage | null,
      profile: PhaseProfileSample | undefined,
      queueLength: number
    ) => {
      const merged = processEnrichmentResult(entry, enriched);
      if (!merged) {
        return null;
      }

      entry.needsEnrichment = false;
      resultsBatch.push(merged);
      const loc = chunkMap.get(merged.id);
      checkpoints.mark(loc?.chunkIndex);

      phaseBStats.processed += 1;
      incrementCounter(phaseBStats.metadataKinds, classifyMetadataKind(merged.metadata));
      incrementCounter(phaseBStats.fileTypes, classifyFileType(entry.source));
      if (profile) {
        phaseBStats.profileSamples += 1;
        phaseBStats.profileTotalMs += profile.totalMs;
        phaseBStats.profileParseMs += profile.parseMs;
        phaseBStats.profileNormalizeMs += profile.normalizeMs;
        phaseBStats.profileDimensionsMs += profile.dimensionsMs;
      }

      throttledEnrichmentProgress({ processed: phaseBStats.processed, total: totalEnrichment });
      logPhaseBProgress(queueLength);
      performance.mark('indexing:phaseB:queue-depth', {
        detail: { depth: queueLength - phaseBStats.processed }
      });

      if (
        resultsBatch.length >= enrichmentBatchSize ||
        checkpoints.due()
      ) {
        await commitBatch();
      }

      return merged;
    };

    const METAHUB_KEYWORD_BYTES = new TextEncoder().encode('imagemetahub_data');
    const metahubTailDecoder = new TextDecoder();
    const bufferContainsBytes = (buffer: ArrayBuffer, needle: Uint8Array) => {
      const haystack = new Uint8Array(buffer);
      if (needle.length === 0 || haystack.length < needle.length) {
        return false;
      }
      outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
        for (let j = 0; j < needle.length; j += 1) {
          if (haystack[i + j] !== needle[j]) {
            continue outer;
          }
        }
        return true;
      }
      return false;
    };

    const tryParseMetaHubFromTail = async (buffer: ArrayBuffer): Promise<unknown | null> => {
      const bytes = new Uint8Array(buffer);
      const view = new DataView(buffer);
      const typeA = 0x69; // i
      const typeB = 0x54; // T
      const typeC = 0x58; // X
      const typeD = 0x74; // t

      for (let i = 4; i <= bytes.length - 4; i += 1) {
        if (
          bytes[i] !== typeA ||
          bytes[i + 1] !== typeB ||
          bytes[i + 2] !== typeC ||
          bytes[i + 3] !== typeD
        ) {
          continue;
        }

        const lengthOffset = i - 4;
        if (lengthOffset < 0) {
          continue;
        }
        const chunkLength = view.getUint32(lengthOffset);
        const chunkDataStart = i + 4;
        const chunkDataEnd = chunkDataStart + chunkLength;
        if (chunkDataEnd > bytes.length) {
          continue;
        }

        const chunkData = bytes.slice(chunkDataStart, chunkDataEnd);
        const keywordEndIndex = chunkData.indexOf(0);
        if (keywordEndIndex === -1) {
          continue;
        }
        const keyword = metahubTailDecoder.decode(chunkData.slice(0, keywordEndIndex));
        if (keyword !== 'imagemetahub_data') {
          continue;
        }

        const compressionFlag = chunkData[keywordEndIndex + 1];
        let currentIndex = keywordEndIndex + 3;
        const langTagEndIndex = chunkData.indexOf(0, currentIndex);
        if (langTagEndIndex === -1) {
          continue;
        }
        currentIndex = langTagEndIndex + 1;
        const translatedKwEndIndex = chunkData.indexOf(0, currentIndex);
        if (translatedKwEndIndex === -1) {
          continue;
        }
        currentIndex = translatedKwEndIndex + 1;

        const text = await decodeITXtText(chunkData.slice(currentIndex), compressionFlag, metahubTailDecoder);
        if (!text) {
          continue;
        }
        try {
          return JSON.parse(text);
        } catch {
          return null;
        }
      }
      return null;
    };

    const deriveFallbackDims = (image: IndexedImage | null) => {
      if (!image) {
        return undefined;
      }
      const normalized = image.metadata?.normalizedMetadata as BaseMetadata | undefined;
      const width = normalized?.width;
      const height = normalized?.height;
      if (width && height) {
        return { width, height };
      }
      if (image.dimensions) {
        const match = image.dimensions.match(/(\\d+)\\s*x\\s*(\\d+)/i);
        if (match) {
          return { width: Number(match[1]), height: Number(match[2]) };
        }
      }
      return undefined;
    };

    const applyMetaHubOverride = async (image: IndexedImage | null, metaHubData: unknown) => {
      if (!image) {
        return image;
      }
      const fallbackDims = deriveFallbackDims(image);
      const normalizedMetadata = await buildNormalizedMetadataFromMetaHubChunk(metaHubData, fallbackDims);
      const rawMetadata = { ...(image.metadata || {}) } as Record<string, unknown>;
      delete rawMetadata.normalizedMetadata;
      rawMetadata.imagemetahub_data = metaHubData;
      const runtimeMetadata = compactRawMetadataForRuntime(rawMetadata as ImageMetadata, normalizedMetadata);

      return {
        ...image,
        metadata: runtimeMetadata.metadata,
        metadataString: runtimeMetadata.metadataString,
        metadataParserRevision: PARSER_VERSION,
        models: normalizedMetadata.models || [],
        loras: normalizedMetadata.loras || [],
        sampler: normalizedMetadata.sampler || '',
        scheduler: normalizedMetadata.scheduler || '',
        board: normalizedMetadata.board || '',
        prompt: normalizedMetadata.prompt || '',
        negativePrompt: normalizedMetadata.negativePrompt || '',
        cfgScale: normalizedMetadata.cfgScale ?? normalizedMetadata.cfg_scale ?? null,
        steps: normalizedMetadata.steps || null,
        seed: normalizedMetadata.seed || null,
        dimensions: normalizedMetadata.dimensions || `${normalizedMetadata.width || 0}x${normalizedMetadata.height || 0}`,
        workflowNodes: extractWorkflowNodeTypes({
          workflow: (metaHubData as Record<string, unknown>)?.workflow,
          prompt: (metaHubData as Record<string, unknown>)?.prompt_api ?? (metaHubData as Record<string, unknown>)?.prompt,
        }),
        contentModifiedMs: image.contentModifiedMs,
      } as IndexedImage;
    };

    const shouldFallbackToFullRead = (
      entry: CatalogEntryState,
      buffer: ArrayBuffer | undefined,
      enriched: IndexedImage | null
    ) => {
      if (!entry.source || !buffer) {
        return false;
      }
      const fileSize = entry.source.size;
      if (!fileSize || fileSize <= buffer.byteLength) {
        return false;
      }
      const fileType = resolveCatalogMimeType(entry.source.handle.name, entry.source.type);
      // PNG, WebP, and AVIF can all reference metadata beyond a 64 KB head read.
      // AVIF commonly places XMP near the end of the ISO-BMFF file.
      if (fileType !== 'image/png' && fileType !== 'image/webp' && fileType !== 'image/avif') {
        return false;
      }
      // Explicit signal: the head-read buffer cut a chunk off mid-file (e.g. a large
      // ComfyUI `workflow`/`prompt` chunk). Whatever `enriched` we got from the partial
      // buffer may look non-empty (another, smaller chunk may have parsed fine) but is
      // still incomplete/wrong, so we must always re-read the full file in that case —
      // regardless of whether metadata happens to be present.
      if (enriched?._metadataTruncated) {
        return true;
      }
      const hasMetadata = Boolean(enriched?.metadataString) ||
        (enriched?.metadata && Object.keys(enriched.metadata).length > 0);
      if (hasMetadata) {
        return false;
      }
      return true;
    };

    const shouldCheckTailForMetaHub = (
      entry: CatalogEntryState,
      buffer: ArrayBuffer | undefined,
      enriched: IndexedImage | null
    ) => {
      if (!tailScanEnabled) {
        return false;
      }
      if (tailScanHits === 0 && tailScanAttempts >= TAIL_SCAN_SAMPLE_LIMIT) {
        return false;
      }
      if (!entry.source || !buffer || !enriched) {
        return false;
      }
      const fileSize = entry.source.size;
      if (!fileSize || fileSize <= buffer.byteLength) {
        return false;
      }
      const fileType = resolveCatalogMimeType(entry.source.handle.name, entry.source.type);
      if (fileType !== 'image/png') {
        return false;
      }
      const metadata = enriched.metadata as Record<string, unknown> | undefined;
      if (!metadata) {
        return false;
      }
      if ('imagemetahub_data' in metadata) {
        return false;
      }
      return 'parameters' in metadata;
    };

    const iterator = async (entry: CatalogEntryState) => {
      if (!entry.source) {
        return null;
      }
      if (abortSignal?.aborted) {
        return null;
      }

      const shouldProfile = (profileCounter++ % profileSampleRate) === 0;
      const profile = shouldProfile
        ? { totalMs: 0, parseMs: 0, normalizeMs: 0, dimensionsMs: 0 }
        : undefined;
      const enriched = await processSingleFileOptimized(entry.source, directoryId, undefined, profile);
      return applyMergedEntry(entry, enriched, profile, queue.length);
    };

    if (useOptimizedPath) {
      const batches = chunkArray(queue, FILE_READ_BATCH_SIZE);
      for (const pendingBatch of batches) {
        if (abortSignal?.aborted) break;
        const exrEntries = pendingBatch.filter(entry => isExrFileName(entry.source?.handle.name));
        await asyncPool(concurrencyLimit, exrEntries, iterator);
        const batch = pendingBatch.filter(entry => !isExrFileName(entry.source?.handle.name));
        if (batch.length === 0) continue;
        const filePaths = batch
          .map(entry => (entry.source?.handle as ElectronFileHandle)?._filePath)
          .filter((path): path is string => typeof path === 'string' && path.length > 0);
        if (filePaths.length === 0) {
          await asyncPool(concurrencyLimit, batch, iterator);
          continue;
        }

        const readStart = performance.now();
        const readResult = useHeadRead
          ? await (window as any).electronAPI.readFilesHeadBatch({
              filePaths, maxBytes: HEAD_READ_MAX_BYTES, asynchronous: options.asyncHeadReads,
            })
          : await (window as any).electronAPI.readFilesBatch(filePaths);
        const readDuration = performance.now() - readStart;

        if (useHeadRead) {
          phaseBStats.headReadFiles += filePaths.length;
          phaseBStats.headReadMs += readDuration;
        } else {
          phaseBStats.fullReadFiles += filePaths.length;
          phaseBStats.fullReadMs += readDuration;
        }
        phaseBStats.ipcCalls += 1;

        const dataMap = new Map<string, ArrayBuffer>();
        if (readResult.success && Array.isArray(readResult.files)) {
          for (const file of readResult.files) {
            if (!file.success || !file.data) {
              continue;
            }
            const raw = file.data as ArrayBuffer | ArrayBufferView;
            if (raw instanceof ArrayBuffer) {
              dataMap.set(file.path, raw);
            } else if (ArrayBuffer.isView(raw)) {
              const view = raw as ArrayBufferView;
              const copy = new Uint8Array(view.byteLength);
              copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
              dataMap.set(file.path, copy.buffer);
            }
          }
        }

        const resultsById = new Map<string, { enriched: IndexedImage | null; profile?: PhaseProfileSample }>();
        const fallbackEntries: CatalogEntryState[] = [];
        const tailCheckEntries: CatalogEntryState[] = [];
        const missingEntries = new Set<string>();
        const blockedFromGenericFallback = new Set<string>();

        const headIterator = async (entry: CatalogEntryState) => {
          if (!entry.source) {
            return null;
          }
          const filePath = (entry.source.handle as ElectronFileHandle)?._filePath;
          if (!filePath) {
            missingEntries.add(entry.image.id);
            return null;
          }
          const buffer = dataMap.get(filePath);
          if (!buffer) {
            missingEntries.add(entry.image.id);
            return null;
          }
          const shouldProfile = (profileCounter++ % profileSampleRate) === 0;
          const profile = shouldProfile
            ? { totalMs: 0, parseMs: 0, normalizeMs: 0, dimensionsMs: 0 }
            : undefined;
          const enriched = await processSingleFileOptimized(entry.source, directoryId, buffer, profile);
          if (shouldFallbackToFullRead(entry, buffer, enriched)) {
            // Keep the partial head-read result as a floor. The full-read fallback
            // overwrites this on success, but when the full read is skipped —
            // e.g. the file is over FULL_READ_FALLBACK_MAX_FILE_BYTES — we still
            // apply whatever metadata the head parse recovered (such as a small
            // `prompt`/`parameters` chunk before a truncated `workflow` chunk)
            // instead of dropping the image to catalog-only.
            resultsById.set(entry.image.id, { enriched, profile });
            fallbackEntries.push(entry);
            return null;
          }
          if (useTailRead && shouldCheckTailForMetaHub(entry, buffer, enriched)) {
            tailCheckEntries.push(entry);
          }
          resultsById.set(entry.image.id, { enriched, profile });
          return null;
        };

        await asyncPool(concurrencyLimit, batch, headIterator);

        if (tailCheckEntries.length > 0 && useTailRead) {
          const tailPaths = tailCheckEntries
            .map(entry => (entry.source?.handle as ElectronFileHandle)?._filePath)
            .filter((path): path is string => typeof path === 'string' && path.length > 0);
          if (tailPaths.length > 0) {
            tailScanAttempts += tailPaths.length;
            const tailStart = performance.now();
            const tailResult = await (window as any).electronAPI.readFilesTailBatch({
              filePaths: tailPaths,
              maxBytes: TAIL_READ_MAX_BYTES
            });
            const tailDuration = performance.now() - tailStart;
            phaseBStats.tailReadFiles += tailPaths.length;
            phaseBStats.tailReadMs += tailDuration;
            phaseBStats.ipcCalls += 1;

            const tailMap = new Map<string, ArrayBuffer>();
            if (tailResult.success && Array.isArray(tailResult.files)) {
              for (const file of tailResult.files) {
                if (!file.success || !file.data) {
                  continue;
                }
                const raw = file.data as ArrayBuffer | ArrayBufferView;
                if (raw instanceof ArrayBuffer) {
                  tailMap.set(file.path, raw);
                } else if (ArrayBuffer.isView(raw)) {
                  const view = raw as ArrayBufferView;
                  const copy = new Uint8Array(view.byteLength);
                  copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
                  tailMap.set(file.path, copy.buffer);
                }
              }
            }

            for (const entry of tailCheckEntries) {
              const filePath = (entry.source?.handle as ElectronFileHandle)?._filePath;
              if (!filePath) {
                continue;
              }
              const tailBuffer = tailMap.get(filePath);
              if (!tailBuffer || !bufferContainsBytes(tailBuffer, METAHUB_KEYWORD_BYTES)) {
                continue;
              }
              const metaHubData = await tryParseMetaHubFromTail(tailBuffer);
              if (metaHubData) {
                phaseBStats.tailReadHits += 1;
                tailScanHits += 1;
                const existing = resultsById.get(entry.image.id);
                const updated = await applyMetaHubOverride(existing?.enriched ?? null, metaHubData);
                if (updated) {
                  resultsById.set(entry.image.id, { enriched: updated, profile: existing?.profile });
                  continue;
                }
              }
              resultsById.delete(entry.image.id);
              fallbackEntries.push(entry);
            }
            if (tailScanHits === 0 && tailScanAttempts >= TAIL_SCAN_SAMPLE_LIMIT && tailScanEnabled) {
              tailScanEnabled = false;
              console.log('[indexing] Tail scan disabled after sample: no MetaHub iTXt chunks detected.');
            }
          }
        }

        if (fallbackEntries.length > 0) {
          const eligibleFallbackEntries: CatalogEntryState[] = [];
          for (const entry of fallbackEntries) {
            const fileSize = entry.source?.size;
            if (typeof fileSize === 'number' && fileSize > FULL_READ_FALLBACK_MAX_FILE_BYTES) {
              blockedFromGenericFallback.add(entry.image.id);
              continue;
            }
            eligibleFallbackEntries.push(entry);
          }

          const fallbackPathToImageId = new Map<string, string>();
          const fallbackPaths = eligibleFallbackEntries
            .map(entry => {
              const filePath = (entry.source?.handle as ElectronFileHandle)?._filePath;
              if (typeof filePath === 'string' && filePath.length > 0) {
                fallbackPathToImageId.set(filePath, entry.image.id);
                return filePath;
              }
              return null;
            })
            .filter((path): path is string => typeof path === 'string' && path.length > 0);
          if (fallbackPaths.length > 0) {
            const fullReadStart = performance.now();
            const fullReadResult = await (window as any).electronAPI.readFilesBatch({
              filePaths: fallbackPaths,
              maxFileBytes: FULL_READ_FALLBACK_MAX_FILE_BYTES,
              maxTotalBytes: FULL_READ_FALLBACK_MAX_BATCH_BYTES,
              reason: 'phaseB-metadata-fallback',
            });
            const fullReadDuration = performance.now() - fullReadStart;
            phaseBStats.fullReadFiles += fallbackPaths.length;
            phaseBStats.fullReadMs += fullReadDuration;
            phaseBStats.ipcCalls += 1;

            const fullDataMap = new Map<string, ArrayBuffer>();
            if (fullReadResult.success && Array.isArray(fullReadResult.files)) {
              for (const file of fullReadResult.files) {
                if (!file.success || !file.data) {
                  // FILE_TOO_LARGE is a hard per-file cap: the file cannot be read via
                  // the batch IPC at all, so block it and keep the partial head floor.
                  // BATCH_BYTE_LIMIT is different — it only means this file didn't fit the
                  // batch's rolling byte budget. The file is individually under the cap,
                  // and which files overflow the budget is non-deterministic across scans
                  // (fallback order comes from the concurrent head-parse). Leaving it
                  // blocked cached a truncated parse for large ComfyUI workflows (#448).
                  // Keep it unblocked so the per-file full-read fallback below re-reads it.
                  if (file.errorType === 'FILE_TOO_LARGE') {
                    const imageId = fallbackPathToImageId.get(file.path);
                    if (imageId) {
                      blockedFromGenericFallback.add(imageId);
                    }
                  }
                  continue;
                }
                const raw = file.data as ArrayBuffer | ArrayBufferView;
                if (raw instanceof ArrayBuffer) {
                  fullDataMap.set(file.path, raw);
                } else if (ArrayBuffer.isView(raw)) {
                  const view = raw as ArrayBufferView;
                  const copy = new Uint8Array(view.byteLength);
                  copy.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
                  fullDataMap.set(file.path, copy.buffer);
                }
              }
            }

            const fallbackIterator = async (entry: CatalogEntryState) => {
              if (!entry.source) {
                return null;
              }
              const filePath = (entry.source.handle as ElectronFileHandle)?._filePath;
              if (!filePath) {
                missingEntries.add(entry.image.id);
                return null;
              }
              const buffer = fullDataMap.get(filePath);
              if (!buffer) {
                missingEntries.add(entry.image.id);
                return null;
              }
              const shouldProfile = (profileCounter++ % profileSampleRate) === 0;
              const profile = shouldProfile
                ? { totalMs: 0, parseMs: 0, normalizeMs: 0, dimensionsMs: 0 }
                : undefined;
              const enriched = await processSingleFileOptimized(entry.source, directoryId, buffer, profile);
              resultsById.set(entry.image.id, { enriched, profile });
              return null;
            };

            await asyncPool(concurrencyLimit, eligibleFallbackEntries, fallbackIterator);
          }
        }

        for (const entry of batch) {
          if (missingEntries.has(entry.image.id)) {
            if (!blockedFromGenericFallback.has(entry.image.id)) {
              await iterator(entry);
            } else {
              // Blocked from the full-read fallback (server reported the file/batch
              // too large). We can't re-read, but a partial head-read floor may have
              // been recorded before the fallback was attempted — apply it instead of
              // dropping the image to catalog-only.
              const result = resultsById.get(entry.image.id);
              if (result) {
                await applyMergedEntry(entry, result.enriched, result.profile, queue.length);
              }
            }
            continue;
          }
          const result = resultsById.get(entry.image.id);
          if (result) {
            await applyMergedEntry(entry, result.enriched, result.profile, queue.length);
          }
        }
      }
    } else {
      await asyncPool(concurrencyLimit, queue, iterator);
    }

    await commitBatch(true);
    reportMemory(abortSignal?.aborted ? 'cancelled' : 'complete');

    const elapsedMs = performance.now() - phaseBStats.startTime;
    performance.mark('indexing:phaseB:complete', {
      detail: { elapsedMs, files: phaseBStats.processed }
    });

    console.log(`[indexing] Phase B complete: ${phaseBStats.processed}/${totalEnrichment} images enriched in ${(elapsedMs / 1000).toFixed(2)}s`);
    console.log('[indexing:perf]', {
      event: 'phase-b:complete',
      directoryId,
      processed: phaseBStats.processed,
      totalEnrichment,
      ipcCalls: phaseBStats.ipcCalls,
      headReadFiles: phaseBStats.headReadFiles,
      headReadMs: Number(phaseBStats.headReadMs.toFixed(2)),
      tailReadFiles: phaseBStats.tailReadFiles,
      tailReadHits: phaseBStats.tailReadHits,
      tailReadMs: Number(phaseBStats.tailReadMs.toFixed(2)),
      fullReadFiles: phaseBStats.fullReadFiles,
      fullReadMs: Number(phaseBStats.fullReadMs.toFixed(2)),
      rendererDispatchMs: Number(phaseBStats.rendererDispatchMs.toFixed(2)),
      rendererDispatchBatches: phaseBStats.rendererDispatchBatches,
      cacheFlushMs: Number(phaseBStats.flushMs.toFixed(2)),
      cacheFlushChunks: phaseBStats.flushChunks,
      metadataKinds: phaseBStats.metadataKinds,
      fileTypes: phaseBStats.fileTypes,
      durationMs: Number(elapsedMs.toFixed(2)),
      totalElapsedMs: Number((performance.now() - phaseAStats.startTime).toFixed(2)),
    });
    traceCacheDebug('indexer:phaseB:complete', () => ({
      details: {
        elapsedMs: Number(elapsedMs.toFixed(2)),
        files: phaseBStats.processed,
        rendererDispatchMs: Number(phaseBStats.rendererDispatchMs.toFixed(2)),
        rendererDispatchBatches: phaseBStats.rendererDispatchBatches,
        rendererDispatchImages: phaseBStats.rendererDispatchImages,
        cacheFlushMs: Number(phaseBStats.flushMs.toFixed(2)),
        cacheFlushChunks: phaseBStats.flushChunks,
      },
    }));
    throttledEnrichmentProgress({ processed: phaseBStats.processed, total: totalEnrichment });
    throttledEnrichmentProgress.flush();
  };

  return { phaseB: runEnrichmentPhase().finally(() => throttledEnrichmentProgress.cancel()) };
}
