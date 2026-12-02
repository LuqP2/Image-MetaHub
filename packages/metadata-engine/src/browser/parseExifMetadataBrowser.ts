import exifr from 'exifr';
import type { ComfyUIMetadata, ImageMetadata } from '../core/types';
import { isPngSignature } from './parsePngMetadataBrowser';

export type BrowserImageFormat = 'png' | 'jpeg' | 'webp';

export function detectImageFormat(buffer: ArrayBuffer): BrowserImageFormat | null {
  if (buffer.byteLength < 12) return null;
  if (isPngSignature(buffer)) return 'png';

  const view = new DataView(buffer);
  // JPEG SOI marker: FF D8
  if (view.getUint16(0, false) === 0xffd8) {
    return 'jpeg';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    view.getUint32(0, false) === 0x52494646 &&
    view.getUint32(8, false) === 0x57454250
  ) {
    return 'webp';
  }

  return null;
}

function wrapMetaHubData(parsed: unknown): ImageMetadata | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const record = parsed as Record<string, unknown>;
  if (record.imagemetahub_data && typeof record.imagemetahub_data === 'object') {
    return { imagemetahub_data: record.imagemetahub_data } as ImageMetadata;
  }
  if (
    typeof record.generator === 'string' &&
    (record.prompt !== undefined || record.model !== undefined || record.workflow !== undefined)
  ) {
    return { imagemetahub_data: record } as ImageMetadata;
  }
  return null;
}

function tryParseMetaHubJson(text: string): ImageMetadata | null {
  try {
    return wrapMetaHubData(JSON.parse(text));
  } catch {
    return null;
  }
}

function parseComfyExifGraphValue(value: unknown, prefix?: string): unknown {
  if (!value) return undefined;
  if (typeof value === 'object' && !(value instanceof Uint8Array)) {
    return value;
  }
  let text =
    typeof value === 'string'
      ? value
      : value instanceof Uint8Array
        ? new TextDecoder('utf-8').decode(value)
        : '';
  text = text.replace(/\0+$/, '').trim();
  if (!text) return undefined;

  if (prefix) {
    const regex = new RegExp(`^${prefix}\\s*:\\s*`, 'i');
    if (!regex.test(text)) return undefined;
    text = text.replace(regex, '').trim();
  }

  if (!text.startsWith('{')) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function extractComfyUIExifGraphMetadata(exifData: Record<string, unknown>): ComfyUIMetadata | null {
  const workflow =
    parseComfyExifGraphValue(exifData.workflow) ??
    parseComfyExifGraphValue(exifData.Workflow) ??
    parseComfyExifGraphValue(exifData.Make, 'workflow') ??
    parseComfyExifGraphValue(exifData.ImageDescription, 'workflow');
  const prompt =
    parseComfyExifGraphValue(exifData.prompt) ??
    parseComfyExifGraphValue(exifData.Prompt) ??
    parseComfyExifGraphValue(exifData.Model, 'prompt') ??
    parseComfyExifGraphValue(exifData.Make, 'prompt');

  if (!workflow && !prompt) return null;
  const result: ComfyUIMetadata = {};
  if (workflow) result.workflow = workflow as ComfyUIMetadata['workflow'];
  if (prompt) result.prompt = prompt as ComfyUIMetadata['prompt'];
  return result;
}

function decodeExifTextValue(value: string | Uint8Array): string {
  if (typeof value === 'string') {
    return value.replace(/\0+$/, '');
  }

  const bytes = value;
  // EXIF UserComment starts with an 8-byte character code prefix ("ASCII\0\0\0", "UNICODE\0", etc.)
  const hasAsciiPrefix =
    bytes.length >= 8 &&
    bytes[0] === 0x41 && bytes[1] === 0x53 && bytes[2] === 0x43 && bytes[3] === 0x49 && bytes[4] === 0x49;
  const hasUnicodePrefix =
    bytes.length >= 8 &&
    bytes[0] === 0x55 && bytes[1] === 0x4e && bytes[2] === 0x49 && bytes[3] === 0x43 &&
    bytes[4] === 0x4f && bytes[5] === 0x44 && bytes[6] === 0x45;

  if (hasUnicodePrefix) {
    const payload = bytes.subarray(8);
    // Heuristic for UTF-16BE vs UTF-16LE vs UTF-8 with null bytes
    let evenNulls = 0;
    let oddNulls = 0;
    const sampleLen = Math.min(payload.length, 64);
    for (let i = 0; i < sampleLen; i++) {
      if (payload[i] === 0) {
        if (i % 2 === 0) evenNulls++;
        else oddNulls++;
      }
    }
    try {
      if (evenNulls > oddNulls && evenNulls > 2) {
        return new TextDecoder('utf-16be').decode(payload).replace(/\0+$/, '');
      }
      if (oddNulls > evenNulls && oddNulls > 2) {
        return new TextDecoder('utf-16le').decode(payload).replace(/\0+$/, '');
      }
    } catch {
      // fall back to UTF-8 strip below
    }
  }

  let startOffset = hasAsciiPrefix || hasUnicodePrefix ? 8 : 0;
  if (startOffset === 0) {
    for (let i = 0; i < Math.min(20, bytes.length); i++) {
      if (bytes[i] === 0x7b) {
        startOffset = i;
        break;
      }
    }
  }

  const cleaned = Array.from(bytes.subarray(startOffset)).filter((b) => b !== 0x00);
  return new TextDecoder('utf-8').decode(new Uint8Array(cleaned));
}

function extractJpegComments(buffer: ArrayBuffer): string[] {
  const view = new DataView(buffer);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) return [];

  const comments: string[] = [];
  let offset = 2;
  const decoder = new TextDecoder('utf-8');
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) {
      offset += 1;
      continue;
    }
    let marker = view.getUint8(offset + 1);
    while (marker === 0xff && offset + 2 < view.byteLength) {
      offset += 1;
      marker = view.getUint8(offset + 1);
    }
    if (marker === 0xda || marker === 0xd9) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const size = view.getUint16(offset + 2, false);
    if (size < 2 || offset + 2 + size > view.byteLength) break;

    if (marker === 0xfe) {
      const commentBytes = new Uint8Array(buffer, offset + 4, size - 2);
      const text = decoder.decode(commentBytes).replace(/\0+$/, '').trim();
      if (text) comments.push(text);
    }
    offset += 2 + size;
  }
  return comments;
}

function parseCandidateMetadataText(
  metadataText: string,
  exifData: Record<string, unknown>
): ImageMetadata | null {
  const metaHubFromText = tryParseMetaHubJson(metadataText);
  if (metaHubFromText) return metaHubFromText;

  if (metadataText.includes('Version: ComfyUI')) {
    return { parameters: metadataText } as ImageMetadata;
  }

  // Draw Things XMP Description payload
  if (metadataText.includes('"lang":"x-default"') && metadataText.includes('"value":')) {
    try {
      const xmpData = JSON.parse(metadataText);
      if (typeof xmpData.value === 'string' && xmpData.value.includes('"c":')) {
        return { parameters: 'Draw Things ' + xmpData.value, userComment: xmpData.value } as ImageMetadata;
      }
    } catch {
      // fall through
    }
  }

  if (
    metadataText.includes('Steps:') ||
    metadataText.includes('Civitai resources:') ||
    metadataText.includes('Guidance Scale:') ||
    metadataText.includes('--v ') ||
    metadataText.includes('--ar ') ||
    metadataText.includes('--niji') ||
    metadataText.includes('Midjourney') ||
    metadataText.includes('sui_image_params')
  ) {
    const userComment =
      typeof exifData.UserComment === 'string' && exifData.UserComment.includes('{')
        ? exifData.UserComment
        : undefined;
    return userComment
      ? ({ parameters: metadataText, userComment } as ImageMetadata)
      : ({ parameters: metadataText } as ImageMetadata);
  }

  try {
    const parsed = JSON.parse(metadataText);
    if (parsed && typeof parsed === 'object') {
      return parsed as ImageMetadata;
    }
  } catch {
    // not JSON
  }

  return null;
}

function extractFromExifObject(
  exifData: Record<string, unknown>,
  fallbackTexts: Array<string | null | undefined> = []
): ImageMetadata | null {
  if (exifData.imagemetahub_data) {
    try {
      const parsed =
        typeof exifData.imagemetahub_data === 'string'
          ? JSON.parse(exifData.imagemetahub_data)
          : exifData.imagemetahub_data;
      return { imagemetahub_data: parsed } as ImageMetadata;
    } catch {
      return { imagemetahub_data: exifData.imagemetahub_data } as ImageMetadata;
    }
  }

  if (exifData.ImageDescription) {
    const imageDesc =
      typeof exifData.ImageDescription === 'string' || exifData.ImageDescription instanceof Uint8Array
        ? decodeExifTextValue(exifData.ImageDescription)
        : '';
    if (imageDesc) {
      const metaHub = tryParseMetaHubJson(imageDesc);
      if (metaHub) return metaHub;
    }
  }

  const comfyExif = extractComfyUIExifGraphMetadata(exifData);
  if (comfyExif) return comfyExif;

  const candidates = [
    exifData.UserComment,
    exifData.userComment,
    exifData['User Comment'],
    exifData.ImageDescription,
    exifData.Parameters,
    exifData.Description,
    ...fallbackTexts,
  ];

  const seen = new Set<string>();
  for (const rawField of candidates) {
    if (!rawField) continue;

    const metadataText =
      typeof rawField === 'string' || rawField instanceof Uint8Array
        ? decodeExifTextValue(rawField).trim()
        : typeof rawField === 'object'
          ? JSON.stringify(rawField)
          : String(rawField).trim();

    if (!metadataText || seen.has(metadataText)) continue;
    seen.add(metadataText);

    const parsed = parseCandidateMetadataText(metadataText, exifData);
    if (parsed) return parsed;
  }

  return null;
}

export async function parseJPEGMetadataBrowser(buffer: ArrayBuffer): Promise<ImageMetadata | null> {
  const exifData = await exifr
    .parse(buffer, {
      userComment: true,
      xmp: true,
      mergeOutput: true,
      sanitize: false,
      reviveValues: true,
    })
    .catch(() => null);

  const comments = extractJpegComments(buffer);

  if (!exifData) {
    for (const comment of comments) {
      const parsed = parseCandidateMetadataText(comment, {});
      if (parsed) return parsed;
    }
    return null;
  }

  return extractFromExifObject(exifData as Record<string, unknown>, comments);
}

function findExifTiffHeaderOffset(bytes: Uint8Array): number {
  for (let i = 0; i <= bytes.length - 4; i++) {
    // Little-endian TIFF: "II*\0" (49 49 2A 00) or Big-endian TIFF: "MM\0*" (4D 4D 00 2A)
    const isLE = bytes[i] === 0x49 && bytes[i + 1] === 0x49 && bytes[i + 2] === 0x2a && bytes[i + 3] === 0x00;
    const isBE = bytes[i] === 0x4d && bytes[i + 1] === 0x4d && bytes[i + 2] === 0x00 && bytes[i + 3] === 0x2a;
    if (isLE || isBE) return i;
  }
  return -1;
}

function unescapeXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function extractXmlTagText(xml: string, localName: string): string | null {
  const tagRegex = new RegExp(
    `<(?:[a-zA-Z0-9_-]+:)?${localName}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${localName}>`,
    'i'
  );
  const match = xml.match(tagRegex);
  if (!match) return null;
  let inner = match[1].trim();
  // Unwrap rdf:Alt / rdf:Seq / rdf:Bag -> rdf:li if present
  const liMatch = inner.match(/<rdf:li\b[^>]*>([\s\S]*?)<\/rdf:li>/i);
  if (liMatch) {
    inner = liMatch[1].trim();
  }
  const decoded = unescapeXmlEntities(inner).trim();
  return decoded || null;
}

function extractXmlAttribute(xml: string, localName: string): string | null {
  const attrRegex = new RegExp(`(?:^|[\\s<])(?:[a-zA-Z0-9_-]+:)?${localName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = xml.match(attrRegex);
  if (!match) return null;
  const raw = match[1] ?? match[2] ?? '';
  const decoded = unescapeXmlEntities(raw).trim();
  return decoded || null;
}

function parseXmpPacketToExifObject(xmpText: string): Record<string, unknown> | null {
  if (!xmpText || (!xmpText.includes('<') && !xmpText.includes('rdf:'))) {
    return null;
  }

  const fields = [
    'imagemetahub_data',
    'workflow',
    'prompt',
    'UserComment',
    'ImageDescription',
    'Make',
    'Model',
    'Parameters',
    'Description',
  ] as const;

  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const value = extractXmlTagText(xmpText, field) ?? extractXmlAttribute(xmpText, field);
    if (value) {
      out[field] = value;
    }
  }

  return Object.keys(out).length > 0 ? out : null;
}

export async function parseWebPMetadataBrowser(buffer: ArrayBuffer): Promise<ImageMetadata | null> {
  const view = new DataView(buffer);
  const decoder = new TextDecoder();
  if (view.byteLength < 12) return null;
  if (decoder.decode(buffer.slice(0, 4)) !== 'RIFF' || decoder.decode(buffer.slice(8, 12)) !== 'WEBP') {
    return null;
  }

  let offset = 12;
  let exifChunkData: ArrayBuffer | null = null;
  let xmpText: string | null = null;

  while (offset + 8 <= view.byteLength) {
    const chunkType = decoder.decode(buffer.slice(offset, offset + 4));
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkStart = offset + 8;
    const chunkEnd = Math.min(chunkStart + chunkSize, view.byteLength);

    if (chunkType === 'EXIF') {
      const rawExifData = buffer.slice(chunkStart, chunkEnd);
      const rawBytes = new Uint8Array(rawExifData);
      const tiffOffset = findExifTiffHeaderOffset(rawBytes);

      if (tiffOffset >= 0) {
        exifChunkData = rawExifData.slice(tiffOffset);
      } else {
        // Fallback: raw MetaHub Save Node JSON inside EXIF chunk without TIFF header
        const jsonStart = rawBytes.indexOf(0x7b);
        if (jsonStart >= 0) {
          const text = decoder.decode(rawBytes.subarray(jsonStart)).replace(/\0+$/, '').trim();
          const metaHub = tryParseMetaHubJson(text);
          if (metaHub) return metaHub;
        }
        exifChunkData = rawExifData;
      }
    } else if (chunkType === 'XMP ') {
      xmpText = decoder.decode(buffer.slice(chunkStart, chunkEnd)).replace(/\0+$/, '').trim();
    }

    offset += 8 + chunkSize + (chunkSize % 2);
  }

  if (exifChunkData) {
    const exifData = await exifr
      .parse(exifChunkData, {
        userComment: true,
        xmp: true,
        mergeOutput: true,
        sanitize: false,
        reviveValues: true,
      })
      .catch(() => null);

    if (exifData) {
      const extracted = extractFromExifObject(exifData as Record<string, unknown>, [xmpText]);
      if (extracted) return extracted;
    }
  }

  if (xmpText) {
    const parsedXmp = parseXmpPacketToExifObject(xmpText);
    if (parsedXmp) {
      const extractedFromXmp = extractFromExifObject(parsedXmp);
      if (extractedFromXmp) return extractedFromXmp;
    }

    const metaHub = tryParseMetaHubJson(xmpText);
    if (metaHub) return metaHub;
    if (xmpText.includes('Steps:') || xmpText.includes('sui_image_params')) {
      return { parameters: xmpText } as ImageMetadata;
    }
  }

  return null;
}
