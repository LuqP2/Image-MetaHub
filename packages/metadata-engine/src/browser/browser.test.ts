import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseAiImageMetadata } from './index';

function buildTiffExifWithUserComment(commentText: string): Uint8Array {
  const encoder = new TextEncoder();
  const commentBytes = encoder.encode('ASCII\0\0\0' + commentText);
  // Minimal Little-Endian TIFF with IFD0 -> ExifIFDPointer (0x8769) -> ExifIFD -> UserComment (0x9286)
  // Layout:
  // 0..7:   TIFF header ("II", 42, IFD0 offset = 8)
  // 8..25:  IFD0 (1 entry = 12 bytes + 2 count + 4 next = 18 bytes) -> offset 26
  // 26..43: ExifIFD (1 entry = 12 bytes + 2 count + 4 next = 18 bytes) -> offset 44
  // 44..:   UserComment bytes
  const totalLen = 44 + commentBytes.length;
  const buf = new ArrayBuffer(totalLen);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  // TIFF Header
  out[0] = 0x49; out[1] = 0x49; // "II"
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true); // IFD0 at 8

  // IFD0
  view.setUint16(8, 1, true); // 1 entry
  view.setUint16(10, 0x8769, true); // ExifIFDPointer
  view.setUint16(12, 4, true); // LONG
  view.setUint32(14, 1, true); // count = 1
  view.setUint32(18, 26, true); // offset to ExifIFD
  view.setUint32(22, 0, true); // next IFD = 0

  // ExifIFD
  view.setUint16(26, 1, true); // 1 entry
  view.setUint16(28, 0x9286, true); // UserComment
  view.setUint16(30, 7, true); // UNDEFINED
  view.setUint32(32, commentBytes.length, true);
  view.setUint32(36, 44, true); // offset to UserComment data
  view.setUint32(40, 0, true); // next IFD = 0

  out.set(commentBytes, 44);
  return out;
}

function buildMinimalJpegWithExif(commentText: string): Blob {
  const tiff = buildTiffExifWithUserComment(commentText);
  const exifHeader = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0x00, 0x00]); // "Exif\0\0"
  const app1Length = 2 + exifHeader.length + tiff.length;
  const jpeg = new Uint8Array(2 + 2 + app1Length + 2);
  let pos = 0;
  jpeg[pos++] = 0xff; jpeg[pos++] = 0xd8; // SOI
  jpeg[pos++] = 0xff; jpeg[pos++] = 0xe1; // APP1
  jpeg[pos++] = (app1Length >> 8) & 0xff;
  jpeg[pos++] = app1Length & 0xff;
  jpeg.set(exifHeader, pos); pos += exifHeader.length;
  jpeg.set(tiff, pos); pos += tiff.length;
  jpeg[pos++] = 0xff; jpeg[pos++] = 0xd9; // EOI
  return new Blob([jpeg], { type: 'image/jpeg' });
}

function buildMinimalWebPWithExif(commentText: string): Blob {
  const tiff = buildTiffExifWithUserComment(commentText);
  const pad = tiff.length % 2;
  const riffPayloadSize = 4 + 8 + tiff.length + pad; // "WEBP" + "EXIF" chunk
  const webp = new Uint8Array(8 + riffPayloadSize);
  const view = new DataView(webp.buffer);
  const encoder = new TextEncoder();

  webp.set(encoder.encode('RIFF'), 0);
  view.setUint32(4, riffPayloadSize, true);
  webp.set(encoder.encode('WEBP'), 8);
  webp.set(encoder.encode('EXIF'), 12);
  view.setUint32(16, tiff.length, true);
  webp.set(tiff, 20);
  return new Blob([webp], { type: 'image/webp' });
}

const SAMPLE_A1111_PARAMS =
  'cyberpunk street at night, neon reflections\nNegative prompt: blurry, lowres\nSteps: 28, Sampler: Euler a, CFG scale: 7, Seed: 123456789, Size: 512x768, Model hash: abcdef12, Model: dreamshaper_8';

describe('parseAiImageMetadata (browser entrypoint)', () => {
  it('parses real A1111 PNG fixture', async () => {
    const fixturePath = resolve(__dirname, '../../../../__tests__/fixtures/cli/a1111.png');
    const bytes = readFileSync(fixturePath);
    const res = await parseAiImageMetadata(new Blob([bytes], { type: 'image/png' }));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.format).toBe('png');
      expect(res.normalized?.prompt).toBeTruthy();
    }
  });

  it('parses real ComfyUI PNG fixture', async () => {
    const fixturePath = resolve(__dirname, '../../../../__tests__/fixtures/cli/comfyui.png');
    const bytes = readFileSync(fixturePath);
    const res = await parseAiImageMetadata(new Blob([bytes], { type: 'image/png' }));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.format).toBe('png');
      expect(res.normalized?.generator).toBe('ComfyUI');
    }
  });

  it('parses A1111 metadata from JPEG EXIF UserComment', async () => {
    const blob = buildMinimalJpegWithExif(SAMPLE_A1111_PARAMS);
    const res = await parseAiImageMetadata(blob);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.format).toBe('jpeg');
      expect(res.normalized?.prompt).toContain('cyberpunk street at night');
      expect(res.normalized?.negativePrompt).toContain('blurry');
      expect(res.normalized?.steps).toBe(28);
      expect(res.normalized?.seed).toBe(123456789);
    }
  });

  it('parses A1111 metadata from WebP RIFF EXIF chunk', async () => {
    const blob = buildMinimalWebPWithExif(SAMPLE_A1111_PARAMS);
    const res = await parseAiImageMetadata(blob);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.format).toBe('webp');
      expect(res.normalized?.prompt).toContain('cyberpunk street at night');
      expect(res.normalized?.model).toContain('dreamshaper_8');
    }
  });

  it('returns unsupported-format for non-image files', async () => {
    const res = await parseAiImageMetadata(new Blob(['hello world'], { type: 'text/plain' }));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toBe('unsupported-format');
    }
  });

  it('returns no-metadata-found for a plain PNG without AI chunks', async () => {
    const minimalPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);
    const res = await parseAiImageMetadata(new Blob([minimalPng], { type: 'image/png' }));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.format).toBe('png');
      expect(res.error).toBe('no-metadata-found');
    }
  });
});
