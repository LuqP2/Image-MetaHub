// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { crc32 } from 'node:zlib';
import { parsePNGMetadata } from '../services/fileIndexer';
import { parseImageMetadata } from '../services/parsers/metadataParserFactory';
import { parseAiImageMetadata } from '../packages/metadata-engine/src/browser';
import { parseComfyUIMetadataEnhanced, resolvePromptFromGraph } from '../services/parsers/comfyUIParser';
import { parseComfyUIMetadataEnhanced as parseEngineComfyUI, resolvePromptFromGraph as resolveEnginePromptFromGraph } from '../packages/metadata-engine/src/parsers/comfyUIParser';

type ExecutionGraph = Record<string, { class_type: string; inputs: Record<string, unknown> }>;
const authoredPrompt = 'A paper boat in a blue pond';
const primitive = (value: string) => ({ class_type: 'PrimitiveStringMultiline', inputs: { value } });

function savedImage(conditioning: ExecutionGraph, output: string): ExecutionGraph {
  return {
    save: { class_type: 'SaveImage', inputs: { images: ['decode', 0] } },
    decode: { class_type: 'VAEDecode', inputs: { samples: ['sample', 0] } },
    sample: { class_type: 'KSampler', inputs: { positive: [output, 0] } },
    ...conditioning,
  };
}

describe.each([resolvePromptFromGraph, resolveEnginePromptFromGraph])('native ComfyUI Save Image metadata', parse => {
  it('follows MOSS Image enhancement without using the default encoder widget or system prompt', () => {
    const graph = savedImage({
      encode: { class_type: 'CLIPTextEncode', inputs: { text: ['preview', 0] } },
      preview: { class_type: 'PreviewAny', inputs: { source: ['switch', 0] } },
      switch: { class_type: 'ComfySwitchNode', inputs: { switch: true, on_false: ['author', 0], on_true: ['enhance', 0] } },
      enhance: { class_type: 'TextGenerateV2', inputs: { prompt: ['author', 0], system_prompt: ['instruction', 0] } },
      author: primitive(authoredPrompt),
      instruction: primitive('Rewrite the prompt for the image model.'),
    }, 'encode');
    const workflow = { nodes: [{ id: 'encode', type: 'CLIPTextEncode', widgets_values: ['Default editorial photo'] }] };
    expect(parse(workflow, graph)).toMatchObject({ prompt: authoredPrompt });
  });

  it('reads the user prompt from the official Krea2 wrapper but preserves normal concatenations', () => {
    const graph = savedImage({
      encode: { class_type: 'CLIPTextEncode', inputs: { text: ['enhance', 0] } },
      enhance: { class_type: 'TextGenerateV2', inputs: { prompt: ['combine', 0] } },
      combine: { class_type: 'StringConcatenate', inputs: { string_a: ['instruction', 0], string_b: ['author', 0], delimiter: ' ' } },
      author: primitive(authoredPrompt),
      instruction: primitive('You are an expert prompt engineer for text-to-image models. Expand the input.'),
    }, 'encode');
    expect(parse(null, graph)).toMatchObject({ prompt: authoredPrompt });
    graph.instruction = primitive('Watercolor');
    expect(parse(null, graph)).toMatchObject({ prompt: 'Watercolor ' + authoredPrompt });
  });

  it('recovers MiniMax H3 Image conditioning with or without expansion', () => {
    const graph = savedImage({
      encode: { class_type: 'MiniMaxH3ImageConditioning', inputs: { prompt: ['preview', 0] } },
      preview: { class_type: 'PreviewAny', inputs: { source: ['switch', 0] } },
      switch: { class_type: 'ComfySwitchNode', inputs: { switch: true, on_true: ['caption', 0], on_false: ['author', 0] } },
      caption: { class_type: 'JsonExtractString', inputs: { json_string: ['enhance', 0], key: 'expanded_caption' } },
      enhance: { class_type: 'TextGenerateV2', inputs: { prompt: ['wrapper', 0], system_prompt: 'Return a JSON caption.' } },
      wrapper: { class_type: 'StringReplace', inputs: { string: 'Expand this request: {input text}', find: '{input text}', replace: ['author', 0] } },
      author: primitive(authoredPrompt),
    }, 'encode');
    expect(parse(null, graph)).toMatchObject({ prompt: authoredPrompt });
    graph.switch.inputs.switch = false;
    expect(parse(null, graph)).toMatchObject({ prompt: authoredPrompt });
  });

  it('reads the partner MiniMax image node through Save Image without a sampler', () => {
    expect(parse(null, {
      save: { class_type: 'SaveImage', inputs: { images: ['generate', 0] } },
      generate: { class_type: 'MinimaxH3ImageNode', inputs: { model: 'MiniMax-H3-Image', prompt: authoredPrompt } },
    })).toMatchObject({ prompt: authoredPrompt, model: 'MiniMax-H3-Image' });
  });
});

it('recovers the submitted prompt from a native PNG with ordinary workflow and prompt chunks', async () => {
  const graph = savedImage({
    encode: { class_type: 'MiniMaxH3ImageConditioning', inputs: { prompt: ['author', 0] } },
    author: primitive(authoredPrompt),
  }, 'encode');
  const textChunk = (keyword: string, value: unknown) => {
    const data = Buffer.from(keyword + '\0' + JSON.stringify(value));
    const chunk = Buffer.alloc(data.length + 12);
    chunk.writeUInt32BE(data.length);
    chunk.write('tEXt', 4);
    data.copy(chunk, 8);
    chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
    return chunk;
  };
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2dFAAAAAASUVORK5CYII=', 'base64');
  const png = new Uint8Array(Buffer.concat([pixel.subarray(0, -12), textChunk('workflow', { nodes: [] }),
    textChunk('prompt', graph), pixel.subarray(-12)]));
  const expected = { generator: 'ComfyUI', prompt: authoredPrompt };
  expect(await parseImageMetadata((await parsePNGMetadata(png.buffer))!)).toMatchObject(expected);
  expect(await parseAiImageMetadata(new Blob([png]))).toMatchObject({ ok: true, normalized: expected });
});

describe.each([parseComfyUIMetadataEnhanced, parseEngineComfyUI])('embedded Krea2 Turbo and MOSS Image prompts', parse => {
  it.each(['Krea2 Turbo', 'MOSS Image'])('recovers %s with enhancement enabled and disabled', async model => {
    const instructions = model === 'Krea2 Turbo'
      ? 'You are an expert prompt engineer for text-to-image models. Expand the input.'
      : 'Describe the user scene with vivid colors.';
    const positive = nodeForPrompt('CLIPTextEncode', { text: ['switch', 0] });
    const graph = savedImage({
      positive,
      switch: nodeForPrompt('ComfySwitchNode', { switch: true, on_false: ['author', 0], on_true: ['enhancer', 0] }),
      enhancer: nodeForPrompt('TextGenerateV2', {
        prompt: [model === 'Krea2 Turbo' ? 'wrap' : 'author', 0], system_prompt: ['instructions', 0],
      }),
      wrap: nodeForPrompt('StringConcatenate', { string_a: ['instructions', 0], string_b: ['author', 0] }),
      author: primitive(authoredPrompt),
      instructions: primitive(instructions),
      negative: nodeForPrompt('CLIPTextEncode', { text: 'Avoid sharp shadows' }),
    }, 'positive');
    graph.sample.inputs.negative = ['negative', 0];
    const raw = { imagemetahub_data: { generator: 'ComfyUI', model, prompt: instructions, negativePrompt: '', prompt_api: graph } };
    expect(await parse(raw)).toMatchObject({ prompt: authoredPrompt, negativePrompt: 'Avoid sharp shadows' });

    raw.imagemetahub_data.prompt = '';
    graph.switch.inputs.switch = false;
    expect(await parse(raw)).toMatchObject({ prompt: authoredPrompt, negativePrompt: 'Avoid sharp shadows' });
    raw.imagemetahub_data.prompt = 'An explicitly saved prompt';
    expect(await parse(raw)).toMatchObject({ prompt: 'An explicitly saved prompt' });
  });
});

function nodeForPrompt(class_type: string, inputs: Record<string, unknown>) {
  return { class_type, inputs };
}
