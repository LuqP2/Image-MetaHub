// @vitest-environment node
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

function buildMinimalJpegWithUserCommentAndDescription(userComment: string, imageDescription: string): Blob {
  const encoder = new TextEncoder();
  const commentBytes = encoder.encode('ASCII\0\0\0' + userComment);
  const descBytes = encoder.encode(imageDescription + '\0');
  // Layout:
  // 0..7:   TIFF header ("II", 42, IFD0 offset = 8)
  // 8..37:  IFD0 (2 entries = 24 bytes + 2 count + 4 next = 30 bytes) -> offset 38
  // 38..55: ExifIFD (1 entry = 12 bytes + 2 count + 4 next = 18 bytes) -> offset 56
  // 56..:   ImageDescription bytes, then UserComment bytes
  const descOffset = 56;
  const commentOffset = descOffset + descBytes.length;
  const totalLen = commentOffset + commentBytes.length;
  const buf = new ArrayBuffer(totalLen);
  const view = new DataView(buf);
  const out = new Uint8Array(buf);

  out[0] = 0x49; out[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);

  // IFD0: 2 entries (must be sorted by tag ID: 0x010E ImageDescription, 0x8769 ExifIFDPointer)
  view.setUint16(8, 2, true);
  // Entry 1: ImageDescription (0x010E, ASCII = 2)
  view.setUint16(10, 0x010e, true);
  view.setUint16(12, 2, true);
  view.setUint32(14, descBytes.length, true);
  view.setUint32(18, descOffset, true);
  // Entry 2: ExifIFDPointer (0x8769, LONG = 4)
  view.setUint16(22, 0x8769, true);
  view.setUint16(24, 4, true);
  view.setUint32(26, 1, true);
  view.setUint32(30, 38, true);
  view.setUint32(34, 0, true); // next IFD

  // ExifIFD: 1 entry (0x9286 UserComment)
  view.setUint16(38, 1, true);
  view.setUint16(40, 0x9286, true);
  view.setUint16(42, 7, true);
  view.setUint32(44, commentBytes.length, true);
  view.setUint32(48, commentOffset, true);
  view.setUint32(52, 0, true);

  out.set(descBytes, descOffset);
  out.set(commentBytes, commentOffset);

  const exifHeader = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0x00, 0x00]);
  const app1Length = 2 + exifHeader.length + out.length;
  const jpeg = new Uint8Array(2 + 2 + app1Length + 2);
  let pos = 0;
  jpeg[pos++] = 0xff; jpeg[pos++] = 0xd8;
  jpeg[pos++] = 0xff; jpeg[pos++] = 0xe1;
  jpeg[pos++] = (app1Length >> 8) & 0xff;
  jpeg[pos++] = app1Length & 0xff;
  jpeg.set(exifHeader, pos); pos += exifHeader.length;
  jpeg.set(out, pos); pos += out.length;
  jpeg[pos++] = 0xff; jpeg[pos++] = 0xd9;
  return new Blob([jpeg], { type: 'image/jpeg' });
}

function buildMinimalJpegWithComComments(commentTexts: string[]): Blob {
  const encoder = new TextEncoder();
  const segments = commentTexts.map((text) => {
    const commentBytes = encoder.encode(text);
    const segLen = 2 + commentBytes.length;
    const seg = new Uint8Array(2 + segLen);
    seg[0] = 0xff; seg[1] = 0xfe; // COM
    seg[2] = (segLen >> 8) & 0xff;
    seg[3] = segLen & 0xff;
    seg.set(commentBytes, 4);
    return seg;
  });
  const totalLen = 2 + segments.reduce((sum, s) => sum + s.length, 0) + 2;
  const jpeg = new Uint8Array(totalLen);
  let pos = 0;
  jpeg[pos++] = 0xff; jpeg[pos++] = 0xd8; // SOI
  for (const seg of segments) {
    jpeg.set(seg, pos);
    pos += seg.length;
  }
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

function buildMinimalWebPWithXmp(xmpXml: string): Blob {
  const encoder = new TextEncoder();
  const xmpBytes = encoder.encode(xmpXml);
  const pad = xmpBytes.length % 2;
  const riffPayloadSize = 4 + 8 + xmpBytes.length + pad;
  const webp = new Uint8Array(8 + riffPayloadSize);
  const view = new DataView(webp.buffer);

  webp.set(encoder.encode('RIFF'), 0);
  view.setUint32(4, riffPayloadSize, true);
  webp.set(encoder.encode('WEBP'), 8);
  webp.set(encoder.encode('XMP '), 12);
  view.setUint32(16, xmpBytes.length, true);
  webp.set(xmpBytes, 20);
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

  it('falls through unrelated JPEG UserComment to ImageDescription metadata', async () => {
    const blob = buildMinimalJpegWithUserCommentAndDescription(
      'Exported from photo editor',
      SAMPLE_A1111_PARAMS
    );
    const res = await parseAiImageMetadata(blob);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.format).toBe('jpeg');
      expect(res.normalized?.prompt).toContain('cyberpunk street at night');
      expect(res.normalized?.steps).toBe(28);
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

  it('parses ComfyUI metadata from XMP-only WebP RDF/XML packet', async () => {
    const comfyPrompt = JSON.stringify({
      '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'sd_xl_base_1.0.safetensors' } },
      '2': { class_type: 'CLIPTextEncode', inputs: { text: 'mountain sunrise oil painting', clip: ['1', 1] } },
      '3': { class_type: 'CLIPTextEncode', inputs: { text: 'blurry', clip: ['1', 1] } },
      '4': {
        class_type: 'KSampler',
        inputs: {
          seed: 42,
          steps: 20,
          cfg: 7,
          sampler_name: 'euler',
          scheduler: 'normal',
          model: ['1', 0],
          positive: ['2', 0],
          negative: ['3', 0],
        },
      },
    });
    const escapedPrompt = comfyPrompt.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const xmpPacket = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:tiff="http://ns.adobe.com/tiff/1.0/">
    <rdf:Description tiff:Model="prompt:${escapedPrompt}" />
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

    const blob = buildMinimalWebPWithXmp(xmpPacket);
    const res = await parseAiImageMetadata(blob);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.format).toBe('webp');
      expect(res.normalized?.generator).toBe('ComfyUI');
      expect(res.normalized?.prompt).toContain('mountain sunrise oil painting');
      expect(res.normalized?.model).toContain('sd_xl_base_1.0');
    }
  });

  it('parses Niji Journey metadata from JPEG EXIF when only --niji marker is present', async () => {
    const blob = buildMinimalJpegWithExif('anime samurai under cherry blossoms --niji 6');
    const res = await parseAiImageMetadata(blob);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.format).toBe('jpeg');
      expect(res.normalized?.generator).toBe('Niji');
      expect(res.normalized?.prompt).toContain('anime samurai under cherry blossoms');
    }
  });

  it('scans later JPEG COM segments when an earlier COM comment is unrelated', async () => {
    const blob = buildMinimalJpegWithComComments([
      'CREATOR: gd-jpeg v1.0 (using IJG JPEG v62), quality = 90',
      SAMPLE_A1111_PARAMS,
    ]);
    const res = await parseAiImageMetadata(blob);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.format).toBe('jpeg');
      expect(res.normalized?.prompt).toContain('cyberpunk street at night');
      expect(res.normalized?.steps).toBe(28);
    }
  });

  it('rejects generic JPEG COM comments that do not contain AI generator metadata', async () => {
    const blob = buildMinimalJpegWithComComments(['CREATOR: gd-jpeg v1.0 (using IJG JPEG v62), quality = 90']);
    const res = await parseAiImageMetadata(blob);
    expect(res).toEqual({
      ok: false,
      format: 'jpeg',
      error: 'no-metadata-found',
    });
  });

  it('returns unsupported-format for non-image files', async () => {
    const res = await parseAiImageMetadata(new Blob(['hello world'], { type: 'text/plain' }));
    expect(res).toEqual({
      ok: false,
      error: 'unsupported-format',
    });
  });

  it('returns no-metadata-found for a plain PNG without AI chunks', async () => {
    const minimalPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ]);
    const res = await parseAiImageMetadata(new Blob([minimalPng], { type: 'image/png' }));
    expect(res).toEqual({
      ok: false,
      format: 'png',
      error: 'no-metadata-found',
    });
  });
});
