import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { IndexedImage } from '../types';

const image: IndexedImage = {
  id: 'synthetic::clip.mp4', name: 'clip.mp4', metadata: {}, metadataString: '', lastModified: 1,
  models: [], loras: [], scheduler: '', directoryId: 'synthetic', fileType: 'video/mp4',
};
const positive = 'A paper boat crosses a blue pond';
const negative = 'No ripples';
const clip = { width: 1280, height: 720, duration_seconds: 5 };
const node = (class_type: string, inputs: Record<string, unknown>) => ({ class_type, inputs });
const sampler = (guider: string) => node('SamplerCustomAdvanced', { guider: [guider, 0] });
const original = Object.getOwnPropertyDescriptor(window, 'electronAPI');
const readMediaMetadata = vi.fn();
let reparseIndexedImage: typeof import('../services/fileIndexer').reparseIndexedImage;

beforeAll(async () => {
  Object.defineProperty(window, 'electronAPI', {
    configurable: true,
    value: {
      joinPaths: async () => ({ success: true, path: '/synthetic/clip.mp4' }),
      getFileStats: async () => ({ success: true, stats: { mtimeMs: 1, size: 256 } }),
      readFile: vi.fn(),
      readMediaMetadata,
    },
  });
  vi.resetModules();
  ({ reparseIndexedImage } = await import('../services/fileIndexer'));
});

afterAll(() => {
  if (original) Object.defineProperty(window, 'electronAPI', original);
  else Reflect.deleteProperty(window, 'electronAPI');
  vi.resetModules();
});

describe('ComfyUI video imports', () => {
  const miniMax = {
    output: node('CreateVideo', { images: ['decode', 0] }),
    decode: node('VAEDecode', { samples: ['sample', 0] }),
    sample: sampler('guide'),
    guide: node('BasicGuider', { conditioning: ['condition', 0] }),
    condition: node('MiniMaxH3ImageToVideo', { prompt: positive }),
  };
  const ltx = {
    ...miniMax,
    guide: node('LTXVDualCFGGuider', { positive: ['condition', 0], negative: ['condition', 1] }),
    condition: node('LTXVConditioning', { positive: ['encoder', 0], negative: ['negative', 0] }),
    encoder: node('CLIPTextEncode', { text: ['enhancer', 0] }),
    enhancer: node('TextGenerateLTX2Prompt', { prompt: positive }),
    negative: node('CLIPTextEncode', { text: negative }),
  };
  it.each([
    ['MiniMax H3', miniMax, ''],
    ['LTX 2.5', ltx, negative],
    ['HappyWan', { output: node('HappyWanImageToVideoApi', { 'model.prompt': positive }) }, ''],
    ['Seedance 2.5', { output: node('ByteDance2ReferenceNodeV2', { 'model.prompt': positive }) }, ''],
  ] as const)('recovers the %s prompt from the video output rather than the preview branch', async (_, graph, expectedNegative) => {
    const prompt = {
      save: node('SaveVideo', { video: ['output', 0] }),
      ...graph,
      unrelated: node('KSampler', { positive: ['previewText', 0] }),
      previewText: node('CLIPTextEncode', { text: 'Different preview' }),
    };
    readMediaMetadata.mockResolvedValue({ success: true, prompt: JSON.stringify(prompt), video: clip });

    const indexed = await reparseIndexedImage(image, '/synthetic');
    expect(indexed?.metadata.normalizedMetadata).toMatchObject({
      prompt: positive, negativePrompt: expectedNegative, width: 1280, height: 720, media_type: 'video',
    });
  });

  it('reads the workflow tag when a native partner export omits the API prompt', async () => {
    const workflow = {
      nodes: [
        { id: 1, type: 'HappyWanImageToVideoApi', widgets_values: ['happywan', positive] },
        { id: 2, type: 'SaveVideo', inputs: [{ name: 'video' }] },
      ],
      links: [[1, 1, 0, 2, 0, 'VIDEO']],
    };
    readMediaMetadata.mockResolvedValue({ success: true, workflow: JSON.stringify(workflow), video: clip });
    const indexed = await reparseIndexedImage(image, '/synthetic');
    expect(indexed?.metadata.normalizedMetadata).toMatchObject({ prompt: positive });
  });

  it('preserves video information for ordinary files without ComfyUI metadata', async () => {
    readMediaMetadata.mockResolvedValue({ success: true, prompt: 'not a ComfyUI graph', video: clip });
    const indexed = await reparseIndexedImage(image, '/synthetic');
    expect(indexed?.metadata.normalizedMetadata).toMatchObject({ prompt: '', media_type: 'video', video: clip });
  });
});
