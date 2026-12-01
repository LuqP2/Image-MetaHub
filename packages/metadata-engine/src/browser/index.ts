import type { BaseMetadata, ImageMetadata } from '../core/types';
import { parseImageMetadata } from '../parsers';
import { parsePNGMetadata } from './parsePngMetadataBrowser';
import {
  detectImageFormat,
  parseJPEGMetadataBrowser,
  parseWebPMetadataBrowser,
  type BrowserImageFormat,
} from './parseExifMetadataBrowser';

export type { BrowserImageFormat };

export type ParseAiImageMetadataResult =
  | { ok: true; format: BrowserImageFormat; raw: ImageMetadata; normalized: BaseMetadata | null }
  | { ok: false; format?: BrowserImageFormat; error: 'unsupported-format' | 'no-metadata-found' };

/**
 * Browser entry point: parse AI generator metadata out of a PNG, JPEG, or WebP
 * File/Blob fully client-side (no upload, no filesystem access).
 */
export async function parseAiImageMetadata(file: File | Blob): Promise<ParseAiImageMetadataResult> {
  const buffer = await file.arrayBuffer();
  const format = detectImageFormat(buffer);

  if (!format) {
    return { ok: false, error: 'unsupported-format' };
  }

  let raw: ImageMetadata | null = null;
  if (format === 'png') {
    raw = await parsePNGMetadata(buffer);
    if (!raw) {
      raw = await parseJPEGMetadataBrowser(buffer);
    }
  } else if (format === 'jpeg') {
    raw = await parseJPEGMetadataBrowser(buffer);
  } else if (format === 'webp') {
    raw = await parseWebPMetadataBrowser(buffer);
  }

  if (!raw) {
    return { ok: false, format, error: 'no-metadata-found' };
  }

  const normalized = await parseImageMetadata(raw, buffer);
  return { ok: true, format, raw, normalized };
}
