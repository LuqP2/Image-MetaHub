/**
 * @file nodeRegistry.ts
 * @description Contém a definição declarativa para nós de workflow ComfyUI.
 * Esta configuração alimenta o traversalEngine para extrair metadados de grafos
 * de forma determinística e extensível.
 *
 * @version 3.0.0
 * @description Arquitetura "Red Teamed" e Fortificada.
 * - Substitui `behavior` por `roles: NodeBehavior[]` para nós de múltiplo papel.
 * - Adiciona `conditional_routing` para suportar travessia dinâmica em nós de switch.
 * - O schema agora descreve o comportamento dinâmico e de estado, não apenas caminhos estáticos.
 */

import * as extractors from './extractors';
import { NodeDefinition, ParserNode, ComfyNodeDataType, ComfyTraversableParam, ParamMappingRule, InputDefinition, OutputDefinition, PassThroughRule, NodeBehavior, ConditionalRoutingRule, WorkflowFacts } from './types';

function resolveFirstTextInput(
  node: ParserNode,
  state: any,
  graph: any,
  traverse: any,
  inputNames: string[]
): string | null {
  for (const inputName of inputNames) {
    const input = node.inputs?.[inputName];
    if (Array.isArray(input)) {
      const resolved = traverse(input, state, graph, []);
      if (resolved !== null && resolved !== undefined && String(resolved).trim()) {
        return String(resolved);
      }
    } else if (typeof input === 'string' && input.trim()) {
      return input;
    }
  }

  return null;
}

// The generated text is not stored in ComfyUI's execution prompt. Recover the input
// that the user submitted, including the wrappers in the official image templates.
const generatedTextPrompt: ParamMappingRule = {
  source: 'custom_extractor',
  extractor: (node, state, graph, traverse) => {
    if (state.promptInstructions) {
      const instruction = resolveFirstTextInput(node, state, graph, traverse, ['system_prompt']);
      if (instruction?.trim()) state.promptInstructions.add(instruction.trim());
    }
    const input = node.inputs.prompt;
    const source = Array.isArray(input) && input[1] === 0 ? graph[input[0]] : null;
    if (source && source.mode !== 2 && source.mode !== 4) {
      if (source.class_type === 'StringConcatenate') {
        const prefix = resolveFirstTextInput(source, state, graph, traverse, ['string_a']);
        if (prefix?.trimStart().startsWith('You are an expert prompt engineer for text-to-image models.')) {
          state.promptInstructions?.add(prefix.trim());
          return resolveFirstTextInput(source, state, graph, traverse, ['string_b']);
        }
      }
      if (source.class_type === 'StringReplace' && (source.inputs.find ?? source.widgets_values?.[1]) === '{input text}') {
        const template = resolveFirstTextInput(source, state, graph, traverse, ['string']);
        if (template?.includes('{input text}')) {
          return resolveFirstTextInput(source, state, graph, traverse, ['replace']);
        }
      }
    }
    return extractConditioningText(node, state, graph, traverse, 'prompt', 0);
  },
};

const videoOutput = (input: 'video' | 'images'): NodeDefinition => ({
  category: 'IO',
  roles: ['SINK', 'PASS_THROUGH'],
  inputs: { [input]: { type: input === 'video' ? 'ANY' : 'IMAGE' } },
  outputs: {},
  widget_order: ['filename_prefix'],
  param_mapping: {
    prompt: { source: 'trace', input },
    negativePrompt: { source: 'trace', input },
  },
});

const partnerVideo = (promptKey: string): NodeDefinition => ({
  category: 'IO',
  roles: ['SOURCE'],
  inputs: { model: { type: 'STRING' }, [promptKey]: { type: 'STRING' } },
  outputs: { VIDEO: { type: 'ANY' } },
  widget_order: ['model', promptKey],
  param_mapping: {
    prompt: { source: 'custom_extractor', extractor: (node, state, graph, traverse) =>
      extractConditioningText(node, state, graph, traverse, promptKey, -1)
      ?? extractConditioningText(node, state, graph, traverse, 'prompt', -1)
      ?? (typeof node.inputs.model?.prompt === 'string' ? node.inputs.model.prompt : null)
      ?? extractConditioningText(node, state, graph, traverse, promptKey, 1) },
    model: { source: 'custom_extractor', extractor: (node, state, graph, traverse) =>
      extractConditioningText(node, state, graph, traverse, 'model', 0) },
  },
});

const expandedCaptionPrompt: ParamMappingRule = {
  source: 'custom_extractor',
  extractor: (node, state, graph, traverse) => {
    const source = node.inputs.json_string;
    const key = node.inputs.key ?? node.widgets_values?.[1];
    if (key !== 'expanded_caption' || !Array.isArray(source) || source[1] !== 0 || graph[source[0]]?.class_type !== 'TextGenerateV2') return null;
    return traverse(source, state, graph, []);
  },
};

function extractKrea2GroundedPrompt(
  node: ParserNode,
  state: any,
  graph: any,
  traverse: any,
): string | null {
  const promptInput = node.inputs?.prompt;
  if (Array.isArray(promptInput)) {
    const resolved = traverse(promptInput, state, graph, []);
    if (typeof resolved === 'string') return resolved;
  }
  if (typeof promptInput === 'string') return promptInput;

  const widgetPrompt = node.widgets_values?.[0];
  return typeof widgetPrompt === 'string' ? widgetPrompt : null;
}

function extractConditioningText(
  node: ParserNode,
  state: any,
  graph: any,
  traverse: any,
  key: string,
  widgetIndex: number,
): string | null {
  const input = node.inputs?.[key];
  if (Array.isArray(input)) {
    const resolved = traverse(input, state, graph, []);
    if (typeof resolved === 'string') return resolved;
  }
  if (typeof input === 'string') return input;

  const widget = node.widgets_values?.[widgetIndex];
  return typeof widget === 'string' ? widget : null;
}

const a1111StylePromptText: ParamMappingRule = {
  source: 'custom_extractor',
  extractor: (node, state, graph, traverse) =>
    extractConditioningText(node, state, graph, traverse, 'text', 0),
};

const a1111StylePromptNode: NodeDefinition = {
  category: 'CONDITIONING',
  roles: ['SOURCE'],
  inputs: { clip: { type: 'CLIP' }, text: { type: 'STRING' } },
  outputs: { conditioning: { type: 'CONDITIONING' } },
  param_mapping: {
    prompt: a1111StylePromptText,
    negativePrompt: a1111StylePromptText,
  },
  widget_order: ['text', 'normalization', 'debug', 'anima_emphasis'],
};

function extractPixaromaPrompt(node: ParserNode): string | null {
  const last = node.properties?.aiPromptLast as
    { text?: unknown; error?: unknown; muted?: unknown } | undefined;
  if (!last?.error && !last?.muted && typeof last?.text === 'string' && last.text.trim()) {
    return last.text;
  }

  const state = node.inputs?.AIPromptState;
  if (typeof state !== 'string') return null;
  try {
    const idea = JSON.parse(state)?.idea;
    return typeof idea === 'string' && idea.trim() ? idea : null;
  } catch {
    return null;
  }
}

function extractRgthreePowerLoras(node: ParserNode): string[] {
  const loras: string[] = [];
  const addLora = (value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return;
    }

    const entry = value as Record<string, unknown>;
    if (entry.on === false) {
      return;
    }

    const name = typeof entry.lora === 'string'
      ? entry.lora
      : typeof entry.lora_name === 'string'
        ? entry.lora_name
        : typeof entry.name === 'string'
          ? entry.name
          : null;

    if (name && name !== 'None') {
      loras.push(name);
    }
  };

  for (const [key, value] of Object.entries(node.inputs || {})) {
    if (/^lora_\d+$/i.test(key)) {
      addLora(value);
    }
  }

  for (const value of node.widgets_values || []) {
    addLora(value);
  }

  return loras;
}

function parseJsonSafely(value: unknown): any {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }

  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function normalizePromptPart(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.replace(/\s+/g, ' ').trim();
  return normalized ? normalized : null;
}

function collectUsefulText(value: unknown, out: string[], preferredKeys = new Set(['desc', 'text', 'description', 'style_description', 'background', 'name'])): void {
  if (typeof value === 'string') {
    const parsed = parseJsonSafely(value);
    if (parsed) {
      collectUsefulText(parsed, out, preferredKeys);
      return;
    }

    const normalized = normalizePromptPart(value);
    if (normalized) {
      out.push(normalized);
    }
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectUsefulText(item, out, preferredKeys);
    }
    return;
  }

  if (!value || typeof value !== 'object') {
    return;
  }

  const record = value as Record<string, unknown>;
  for (const key of preferredKeys) {
    collectUsefulText(record[key], out, preferredKeys);
  }
}

function getPromptBuilderValue(
  node: ParserNode,
  state: any,
  graph: any,
  traverse: any,
  key: string
): unknown {
  const inputValue = node.inputs?.[key];
  if (Array.isArray(inputValue) && inputValue.length === 2) {
    return traverse(inputValue as any, { ...state, targetParam: 'prompt' }, graph, []);
  }
  if (inputValue !== undefined && inputValue !== null) {
    return inputValue;
  }

  const nodeDef = NodeRegistry[node.class_type];
  const widgetIndex = nodeDef?.widget_order?.indexOf(key) ?? -1;
  if (widgetIndex !== -1) {
    return node.widgets_values?.[widgetIndex];
  }

  return undefined;
}

function extractIdeogram4PromptBuilderKJ(
  node: ParserNode,
  state: any,
  graph: any,
  traverse: any
): string | null {
  const parts: string[] = [];
  const addPart = (value: unknown) => {
    const normalized = normalizePromptPart(value);
    if (normalized) {
      parts.push(normalized);
    }
  };
  const addUsefulText = (value: unknown) => {
    const usefulParts: string[] = [];
    collectUsefulText(value, usefulParts);
    parts.push(...usefulParts);
  };

  addPart(getPromptBuilderValue(node, state, graph, traverse, 'high_level_description'));
  addPart(getPromptBuilderValue(node, state, graph, traverse, 'background'));
  addPart(getPromptBuilderValue(node, state, graph, traverse, 'style'));
  addPart(getPromptBuilderValue(node, state, graph, traverse, 'style.art_style'));
  addPart(getPromptBuilderValue(node, state, graph, traverse, 'aesthetics'));
  addPart(getPromptBuilderValue(node, state, graph, traverse, 'lighting'));
  addPart(getPromptBuilderValue(node, state, graph, traverse, 'medium'));
  addUsefulText(getPromptBuilderValue(node, state, graph, traverse, 'style_palette_data'));
  addUsefulText(getPromptBuilderValue(node, state, graph, traverse, 'elements_data'));

  const importJson = getPromptBuilderValue(node, state, graph, traverse, 'import_json');
  const parsedImport = typeof importJson === 'string'
    ? parseJsonSafely(importJson)
    : importJson;

  if (parsedImport && typeof parsedImport === 'object') {
    const record = parsedImport as Record<string, any>;
    addPart(record.high_level_description);
    addPart(record.style_description);
    addPart(record.compositional_deconstruction?.background);
    if (Array.isArray(record.compositional_deconstruction?.elements)) {
      for (const element of record.compositional_deconstruction.elements) {
        addPart(element?.desc);
      }
    }
  }

  const seen = new Set<string>();
  const uniqueParts = parts.filter((part) => {
    const key = part.toLocaleLowerCase();
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });

  return uniqueParts.length > 0 ? uniqueParts.join(', ') : null;
}

// =============================================================================
// SECTION: Node Registry
// =============================================================================

// RES4LYF variants share conditioning links, but have different widget layouts.
// Keep this definition limited to graph paths rather than guessing widget indices.
const clownsharkSamplerDefinition: NodeDefinition = {
  category: 'SAMPLING', roles: ['SINK'],
  inputs: {
    model: { type: 'MODEL' },
    positive: { type: 'CONDITIONING' },
    negative: { type: 'CONDITIONING' },
    latent_image: { type: 'LATENT' },
  },
  outputs: { output: { type: 'LATENT' }, denoised: { type: 'LATENT' } },
  param_mapping: {
    model: { source: 'trace', input: 'model' },
    prompt: { source: 'trace', input: 'positive' },
    negativePrompt: { source: 'trace', input: 'negative' },
  },
};

export const NodeRegistry: Record<string, NodeDefinition> = {
  // --- LOADING NODES (Fontes de Verdade) ---
  'Efficient Loader': {
    category: 'LOADING', roles: ['SOURCE', 'TRANSFORM'],
    inputs: { positive: { type: 'STRING' }, negative: { type: 'STRING' } },
    outputs: { MODEL: { type: 'MODEL' }, 'CONDITIONING+': { type: 'CONDITIONING' }, 'CONDITIONING-': { type: 'CONDITIONING' }, LATENT: { type: 'LATENT' }, VAE: { type: 'VAE' } },
    param_mapping: { 
      prompt: { source: 'trace', input: 'positive' }, 
      negativePrompt: { source: 'trace', input: 'negative' }, 
      model: { source: 'widget', key: 'ckpt_name' }, 
      vae: { source: 'widget', key: 'vae_name' }, 
      lora: { source: 'widget', key: 'lora_name' }, 
      seed: { source: 'widget', key: 'seed' }, 
      steps: { source: 'widget', key: 'steps' }, 
      cfg: { source: 'widget', key: 'cfg' }, 
      sampler_name: { source: 'widget', key: 'sampler_name' }, 
      scheduler: { source: 'widget', key: 'scheduler' }, 
      // Note: width/height NOT extracted from workflow - read from actual image dimensions instead
      denoise: { source: 'widget', key: 'denoise' }, 
    },
    // Based on embedded widgets_values array from actual workflow
    widget_order: ['ckpt_name', 'vae_name', 'clip_skip', 'lora_name', 'lora_model_strength', 'lora_clip_strength', 'positive', 'negative', 'token_normalization', 'weight_interpretation', 'empty_latent_width', 'empty_latent_height', 'batch_size']
  },
  CheckpointLoaderSimple: {
    category: 'LOADING', roles: ['SOURCE'], inputs: {},
    outputs: { MODEL: { type: 'MODEL' }, CLIP: { type: 'CLIP' }, VAE: { type: 'VAE' }, },
    param_mapping: { model: { source: 'widget', key: 'ckpt_name' } },
    widget_order: ['ckpt_name']
  },
   VAELoader: {
    category: 'LOADING', roles: ['SOURCE'], inputs: {},
    outputs: { VAE: { type: 'VAE' } },
    param_mapping: { vae: { source: 'widget', key: 'vae_name' } },
    widget_order: ['vae_name']
  },

  // --- SAMPLING NODES (Sinks e Caixas-Pretas) ---
  ClownsharKSampler: clownsharkSamplerDefinition,
  ClownsharKSampler_Beta: clownsharkSamplerDefinition,
  KSampler: {
    category: 'SAMPLING', roles: ['SINK'],
    inputs: { model: { type: 'MODEL' }, positive: { type: 'CONDITIONING' }, negative: { type: 'CONDITIONING' }, latent_image: { type: 'LATENT' }, },
    outputs: { LATENT: { type: 'LATENT' } },
    param_mapping: {
      seed: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          const input = node.inputs.seed;
          if (Array.isArray(input) && input.length === 2) {
            const seed = traverse(input, state, graph, []);
            if (typeof seed === 'number') return seed;
          }
          return node.widgets_values?.[0] ?? (Array.isArray(input) ? null : input);
        },
      },
      steps: { source: 'widget', key: 'steps' },
      cfg: { source: 'widget', key: 'cfg' },
      sampler_name: { source: 'widget', key: 'sampler_name' },
      scheduler: { source: 'widget', key: 'scheduler' },
      denoise: { source: 'widget', key: 'denoise' },
      model: { source: 'trace', input: 'model' },
      prompt: { source: 'trace', input: 'positive' },
      negativePrompt: { source: 'trace', input: 'negative' },
    },
    // CORRECTED: Some workflows export with a placeholder at index 1 (similar to KSampler Efficient)
    widget_order: ['seed', '__unknown__', 'steps', 'cfg', 'sampler_name', 'scheduler', 'denoise']
  },
  'KSampler (Efficient)': {
    category: 'SAMPLING', roles: ['SINK'],
    inputs: { model: { type: 'MODEL' }, positive: { type: 'CONDITIONING' }, negative: { type: 'CONDITIONING' }, latent_image: { type: 'LATENT' }, seed: { type: 'INT' }, steps: { type: 'INT' }, cfg: { type: 'FLOAT' }, sampler_name: { type: 'SAMPLER' }, scheduler: { type: 'SCHEDULER' }, denoise: { type: 'FLOAT' }, },
    outputs: { LATENT: { type: 'LATENT' }, IMAGE: { type: 'IMAGE' } },
    param_mapping: { 
      seed: { source: 'widget', key: 'seed' },  // Changed from 'trace' to 'widget'
      steps: { source: 'widget', key: 'steps' }, 
      cfg: { source: 'widget', key: 'cfg' }, 
      sampler_name: { source: 'widget', key: 'sampler_name' }, 
      scheduler: { source: 'widget', key: 'scheduler' }, 
      denoise: { source: 'widget', key: 'denoise' }, 
      model: { source: 'trace', input: 'model' }, 
      prompt: { source: 'trace', input: 'positive' }, 
      negativePrompt: { source: 'trace', input: 'negative' }, 
    },
    // CORRECTED order based on actual embedded widgets_values: [seed, null?, steps, cfg, sampler_name, scheduler, denoise, preview_method, vae_decode]
    widget_order: ['seed', '__unknown__', 'steps', 'cfg', 'sampler_name', 'scheduler', 'denoise', 'preview_method', 'vae_decode']
  },
  FaceDetailer: {
    category: 'SAMPLING',
    roles: ['SINK', 'PASS_THROUGH'],
    inputs: { image: { type: 'IMAGE' }, model: { type: 'MODEL' }, clip: { type: 'CLIP' }, vae: { type: 'VAE' }, positive: { type: 'CONDITIONING' }, negative: { type: 'CONDITIONING' }, },
    outputs: { IMAGE: { type: 'IMAGE' } },
    param_mapping: { seed: { source: 'widget', key: 'seed' }, steps: { source: 'widget', key: 'steps' }, cfg: { source: 'widget', key: 'cfg' }, sampler_name: { source: 'widget', key: 'sampler_name' }, denoise: { source: 'widget', key: 'denoise' }, prompt: { source: 'trace', input: 'positive' }, negativePrompt: { source: 'trace', input: 'negative' }, model: { source: 'trace', input: 'model' }, vae: { source: 'trace', input: 'vae' }, },
    pass_through_rules: [{ from_input: 'image', to_output: 'IMAGE' }],
    widget_order: ['seed', 'steps', 'cfg', 'sampler_name', 'scheduler', 'denoise']
  },

  // --- TRANSFORM & PASS-THROUGH NODES ---
  CLIPTextEncode: {
    category: 'LOADING', roles: ['SOURCE'],
    inputs: { clip: { type: 'CLIP' }, text: { type: 'STRING' } }, outputs: { CONDITIONING: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          // If text comes from a link (like String Literal), trace it
          const textInput = node.inputs?.text;
          if (textInput && Array.isArray(textInput)) {
            const resolved = traverse(textInput as any, { ...state, targetParam: 'prompt' }, graph, []);
            if (typeof resolved === 'string') return resolved;
          }
          // If text is a direct value in inputs, use it
          if (typeof textInput === 'string') {
            return textInput;
          }
          // Otherwise use widget value at index 0
          if (node.widgets_values?.[0]) {
            return node.widgets_values[0];
          }
          return null;
        }
      },
      negativePrompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          // Same logic as prompt - CLIPTextEncode can be used for both positive and negative
          const textInput = node.inputs?.text;
          if (textInput && Array.isArray(textInput)) {
            const resolved = traverse(textInput as any, { ...state, targetParam: 'negativePrompt' }, graph, []);
            if (typeof resolved === 'string') return resolved;
          }
          if (typeof textInput === 'string') {
            return textInput;
          }
          if (node.widgets_values?.[0]) {
            return node.widgets_values[0];
          }
          return null;
        }
      }
    },
    widget_order: ['text']
  },
  A1111Prompt: a1111StylePromptNode,
  A1111PromptNegative: a1111StylePromptNode,
  TextEncodeQwenImage21: {
    category: 'CONDITIONING', roles: ['SOURCE'],
    inputs: { clip: { type: 'CLIP' }, prompt: { type: 'STRING' }, negative_prompt: { type: 'STRING' } },
    outputs: { positive: { type: 'CONDITIONING' }, negative: { type: 'CONDITIONING' }, latent: { type: 'LATENT' } },
    param_mapping: {
      prompt: { source: 'custom_extractor', extractor: (node, state, graph, traverse) =>
        extractConditioningText(node, state, graph, traverse, 'prompt', 0) },
      negativePrompt: { source: 'custom_extractor', extractor: (node, state, graph, traverse) =>
        extractConditioningText(node, state, graph, traverse, 'negative_prompt', 1) },
    },
    widget_order: ['prompt', 'negative_prompt', 'resolution'],
  },
  PixaromaAIPrompt: {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: {}, outputs: { text: { type: 'STRING' } },
    param_mapping: { prompt: { source: 'custom_extractor', extractor: extractPixaromaPrompt } },
  },
  Krea2EditGroundedEncode: {
    category: 'CONDITIONING',
    roles: ['SOURCE'],
    inputs: {
      clip: { type: 'CLIP' },
      prompt: { type: 'STRING' },
      image: { type: 'IMAGE' },
      image_b: { type: 'IMAGE' },
      grounding_px: { type: 'INT' },
      system_prompt: { type: 'STRING' },
    },
    outputs: { CONDITIONING: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: { source: 'custom_extractor', extractor: extractKrea2GroundedPrompt },
      negativePrompt: { source: 'custom_extractor', extractor: extractKrea2GroundedPrompt },
    },
    widget_order: ['prompt', 'grounding_px', 'system_prompt'],
  },
  'StylePromptEncoder2 //ZImagePowerNodes': {
    category: 'CONDITIONING',
    roles: ['SOURCE'],
    inputs: {
      clip: { type: 'CLIP' },
      customization: { type: 'STRING' },
      text: { type: 'STRING' },
    },
    outputs: {
      CONDITIONING: { type: 'CONDITIONING' },
      STRING: { type: 'STRING' },
    },
    param_mapping: {
      prompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          const textInput = node.inputs?.text;
          if (Array.isArray(textInput)) {
            return traverse(textInput as any, { ...state, targetParam: 'prompt' }, graph, []);
          }
          if (typeof textInput === 'string' && textInput.trim()) {
            return textInput;
          }
          return node.widgets_values?.[3] || null;
        },
      },
      negativePrompt: {
        source: 'custom_extractor',
        extractor: () => '',
      },
    },
    widget_order: ['style', 'gallery', 'spacer', 'text'],
  },
  CLIPTextEncodeSDXL: {
    category: 'CONDITIONING',
    roles: ['SOURCE'],
    inputs: {
      clip: { type: 'CLIP' },
      text_g: { type: 'STRING' },
      text_l: { type: 'STRING' },
    },
    outputs: { CONDITIONING: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          return resolveFirstTextInput(node, { ...state, targetParam: 'prompt' }, graph, traverse, ['text_g', 'text_l'])
            || node.widgets_values?.[6]
            || node.widgets_values?.[7]
            || null;
        }
      },
      negativePrompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          return resolveFirstTextInput(node, { ...state, targetParam: 'negativePrompt' }, graph, traverse, ['text_g', 'text_l'])
            || node.widgets_values?.[6]
            || node.widgets_values?.[7]
            || null;
        }
      }
    },
    widget_order: ['width', 'height', 'crop_w', 'crop_h', 'target_width', 'target_height', 'text_g', 'text_l']
  },
  'smZ CLIPTextEncode': {
    category: 'LOADING', roles: ['SOURCE'],
    inputs: { clip: { type: 'CLIP' }, text: { type: 'STRING' } }, outputs: { CONDITIONING: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          const textInput = node.inputs?.text;
          if (textInput && Array.isArray(textInput)) {
            return traverse(textInput as any, { ...state, targetParam: 'prompt' }, graph, []);
          }
          if (textInput && typeof textInput === 'string') {
            return textInput;
          }
          if (node.widgets_values?.[0]) {
            return node.widgets_values[0];
          }
          return null;
        }
      },
      negativePrompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          const textInput = node.inputs?.text;
          if (textInput && Array.isArray(textInput)) {
            return traverse(textInput as any, { ...state, targetParam: 'negativePrompt' }, graph, []);
          }
          if (textInput && typeof textInput === 'string') {
            return textInput;
          }
          if (node.widgets_values?.[0]) {
            return node.widgets_values[0];
          }
          return null;
        }
      }
    },
    widget_order: ['text']
  },
  'ControlNetApply': {
    category: 'TRANSFORM', roles: ['TRANSFORM'],
    inputs: { conditioning: { type: 'CONDITIONING' }, control_net: { type: 'CONTROL_NET' }, image: { type: 'IMAGE' }, },
    outputs: { CONDITIONING: { type: 'CONDITIONING' } },
    param_mapping: { prompt: { source: 'trace', input: 'conditioning' }, negativePrompt: { source: 'trace', input: 'conditioning' }, },
    pass_through_rules: [{ from_input: 'conditioning', to_output: 'CONDITIONING' }],
  },
  LoraLoader: {
    category: 'LOADING', roles: ['TRANSFORM'],
    inputs: { model: { type: 'MODEL' }, clip: { type: 'CLIP' } },
    outputs: { MODEL: { type: 'MODEL' }, CLIP: { type: 'CLIP' } },
    param_mapping: {
      lora: { source: 'widget', key: 'lora_name', accumulate: true },
      model: { source: 'trace', input: 'model' },
    },
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }, { from_input: 'clip', to_output: 'CLIP' },],
    widget_order: ['lora_name', 'strength_model', 'strength_clip']
  },
  LoraLoaderModelOnly: {
    category: 'LOADING',
    roles: ['TRANSFORM'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {
      lora: { source: 'widget', key: 'lora_name', accumulate: true },
      model: { source: 'trace', input: 'model' }
    },
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }],
    widget_order: ['lora_name', 'strength_model']
  },
  'Power Lora Loader (rgthree)': {
    category: 'LOADING',
    roles: ['TRANSFORM'],
    inputs: { model: { type: 'MODEL' }, clip: { type: 'CLIP' } },
    outputs: { MODEL: { type: 'MODEL' }, CLIP: { type: 'CLIP' } },
    param_mapping: {
      lora: {
        source: 'custom_extractor',
        extractor: extractRgthreePowerLoras,
        accumulate: true,
      },
      model: { source: 'trace', input: 'model' },
    },
    pass_through_rules: [
      { from_input: 'model', to_output: 'MODEL' },
      { from_input: 'clip', to_output: 'CLIP' },
    ],
    widget_order: ['__unknown__', 'header', 'lora_1', 'lora_2', 'add_lora']
  },
  'Lora Loader (LoraManager)': {
    category: 'LOADING',
    roles: ['TRANSFORM'],
    inputs: { model: { type: 'MODEL' }, clip: { type: 'CLIP' }, text: { type: 'STRING' } },
    outputs: { MODEL: { type: 'MODEL' }, CLIP: { type: 'CLIP' }, trigger_words: { type: 'STRING' }, loaded_loras: { type: 'STRING' } },
    param_mapping: {
      lora: {
        source: 'custom_extractor',
        extractor: (node: ParserNode) => {
          const rawLoras = node.inputs?.loras?.__value__ ?? node.widgets_values?.[2];
          if (Array.isArray(rawLoras)) {
            return rawLoras
              .filter((lora: any) => {
                if (typeof lora === 'string') {
                  return lora.trim().length > 0;
                }
                return lora && lora.active !== false && (lora.name || lora.lora_name);
              })
              .map((lora: any) => typeof lora === 'string' ? lora : lora.name || lora.lora_name);
          }

          const text = typeof node.inputs?.text === 'string' ? node.inputs.text : '';
          return text ? extractors.extractLorasFromText(text) : [];
        },
        accumulate: true,
      },
      model: { source: 'trace', input: 'model' },
      prompt: { source: 'input', key: 'text' },
    },
    pass_through_rules: [
      { from_input: 'model', to_output: 'MODEL' },
      { from_input: 'clip', to_output: 'CLIP' },
    ],
    widget_order: ['__lm_autocomplete_meta_text', 'text', 'loras']
  },
  'LoRA Stacker': {
    category: 'LOADING', roles: ['TRANSFORM'],
    inputs: {}, outputs: { '*': { type: 'ANY' } },
    param_mapping: { lora: { source: 'custom_extractor', extractor: (node) => {
      // Try both widgets_values and inputs (workflows may have either)
      const loraCount = node.widgets_values?.[0] ?? node.inputs?.lora_count ?? 0;
      if (loraCount === 0) return [];
      
      const loras = [];
      for (let i = 1; i <= loraCount; i++) {
        // For widgets: lora_name is at index i*3 (lora_name_1 at 3, lora_name_2 at 6, etc.)
        // For inputs: lora_name_1, lora_name_2, etc.
        const loraName = node.widgets_values?.[i * 3] ?? node.inputs?.[`lora_name_${i}`];
        if (loraName && loraName !== 'None' && !Array.isArray(loraName)) {
          loras.push(loraName);
        }
      }
      return loras;
    }}},
  },

  // --- ROUTING NODES (Estático e Dinâmico) ---
  'Reroute (rgthree)': {
    category: 'ROUTING', roles: ['PASS_THROUGH'],
    inputs: { '*': { type: 'ANY' } }, outputs: { '*': { type: 'ANY' } },
    pass_through_rules: [{ from_input: '*', to_output: '*' }],
  },
  'Any Switch (rgthree)': {
    category: 'ROUTING', roles: ['PASS_THROUGH'],
    inputs: { '*': { type: 'ANY' } }, outputs: { '*': { type: 'ANY' } },
    pass_through_rules: [{ from_input: '*', to_output: '*' }],
  },
  'TriggerWord Toggle (LoraManager)': {
    category: 'ROUTING',
    roles: ['PASS_THROUGH'],
    inputs: { trigger_words: { type: 'STRING' } },
    outputs: { filtered_trigger_words: { type: 'STRING' } },
    param_mapping: {
      prompt: { source: 'trace', input: 'trigger_words' },
    },
    pass_through_rules: [{ from_input: 'trigger_words', to_output: 'filtered_trigger_words' }],
    widget_order: ['group_mode', 'default_active', 'allow_strength_adjustment', 'toggle_trigger_words', 'orinalMessage']
  },
  ComfySwitchNode: {
    category: 'ROUTING',
    roles: ['ROUTING'],
    inputs: {
      switch: { type: 'BOOLEAN' },
      on_false: { type: 'ANY' },
      on_true: { type: 'ANY' },
    },
    outputs: { output: { type: 'ANY' } },
    conditional_routing: {
      control_input: 'switch',
      routes: {
        false: 'on_false',
        true: 'on_true',
      },
    },
    widget_order: ['switch'],
  },
  ImpactSwitch: {
    category: 'ROUTING', roles: ['ROUTING'],
    inputs: { select: { type: 'INT' }, input1: { type: 'ANY' }, input2: { type: 'ANY' } },
    outputs: { '*': { type: 'ANY' } },
    conditional_routing: {
        control_input: 'select',
        dynamic_input_prefix: 'input'
    }
  },
  RBG_Smart_Seed_Variance: {
    category: 'CONDITIONING',
    roles: ['PASS_THROUGH'],
    inputs: { conditioning: { type: 'CONDITIONING' } },
    outputs: { conditioning: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: { source: 'trace', input: 'conditioning' },
      negativePrompt: { source: 'trace', input: 'conditioning' },
    },
    pass_through_rules: [{ from_input: 'conditioning', to_output: 'conditioning' }],
  },

  // --- IO NODES ---
  VAEDecode: {
    category: 'IO', roles: ['TRANSFORM'],
    inputs: { samples: { type: 'LATENT' }, vae: { type: 'VAE' }, },
    outputs: { IMAGE: { type: 'IMAGE' } },
    param_mapping: { vae: { source: 'trace', input: 'vae' }, },
    pass_through_rules: [{ from_input: 'samples', to_output: 'IMAGE' }]
  },
  SaveImageWithMetaData: {
    category: 'IO', roles: ['SINK'],
    inputs: { images: { type: 'IMAGE' } }, outputs: {},
    widget_order: ['filename_prefix', 'subdirectory_name', 'output_format', 'quality', 'metadata_scope', 'include_batch_num', 'prefer_nearest']
  },

  // Common ComfyUI nodes that might appear in workflows
  SaveVideo: videoOutput('video'),
  SaveWEBM: videoOutput('images'),
  HappyWanImageToVideoApi: partnerVideo('model.prompt'),
  ByteDance2ReferenceNodeV2: partnerVideo('model.prompt'),
  ByteDance2FirstLastFrameNode: partnerVideo('prompt'),
  MinimaxHailuo03FirstLastFrameNode: partnerVideo('model.prompt'),

  CreateVideo: {
    category: 'IO', roles: ['PASS_THROUGH'],
    inputs: { images: { type: 'IMAGE' } },
    outputs: { VIDEO: { type: 'ANY' } },
    param_mapping: {
      prompt: { source: 'trace', input: 'images' },
      negativePrompt: { source: 'trace', input: 'images' },
    },
  },
  LTXVConditioning: {
    category: 'CONDITIONING', roles: ['TRANSFORM'],
    inputs: { positive: { type: 'CONDITIONING' }, negative: { type: 'CONDITIONING' } },
    outputs: { positive: { type: 'CONDITIONING' }, negative: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: { source: 'trace', input: 'positive' },
      negativePrompt: { source: 'trace', input: 'negative' },
    },
  },
  LTXVDualCFGGuider: {
    category: 'CONDITIONING', roles: ['TRANSFORM'],
    inputs: { positive: { type: 'CONDITIONING' }, negative: { type: 'CONDITIONING' }, model: { type: 'MODEL' } },
    outputs: { GUIDER: { type: 'GUIDER' } },
    param_mapping: {
      prompt: { source: 'trace', input: 'positive' },
      negativePrompt: { source: 'trace', input: 'negative' },
      model: { source: 'trace', input: 'model' },
      cfg: { source: 'widget', key: 'cfg' },
    },
    widget_order: ['cfg', 'cfg2'],
  },
  TextGenerateLTX2Prompt: {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: { prompt: { type: 'STRING' } },
    outputs: { generated_text: { type: 'STRING' } },
    widget_order: ['prompt'],
    param_mapping: { prompt: generatedTextPrompt, negativePrompt: generatedTextPrompt },
  },

  SaveImage: {
    category: 'IO', roles: ['SINK', 'PASS_THROUGH'],
    inputs: { images: { type: 'IMAGE' } }, 
    outputs: {},
    param_mapping: {},  // No direct params, but traverse inputs
    widget_order: ['filename_prefix']
  },

  PreviewImage: {
    category: 'IO', roles: ['SINK', 'PASS_THROUGH'],
    inputs: { images: { type: 'IMAGE' } }, outputs: {},
  },

  // --- UTILS & PRIMITIVES ---
  'Int Literal': {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: {}, outputs: { INT: { type: 'INT' } },
    param_mapping: { steps: { source: 'widget', key: 'int' }, cfg: { source: 'widget', key: 'int' }, },
    widget_order: ['int']
  },
  'String Literal': {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: { string: { type: 'STRING' } }, outputs: { STRING: { type: 'STRING' } },
    param_mapping: { prompt: { source: 'input', key: 'string' }, negativePrompt: { source: 'input', key: 'string' }, },
  },
  PrimitiveStringMultiline: {
    category: 'UTILS',
    roles: ['SOURCE'],
    inputs: { value: { type: 'STRING' } },
    outputs: { STRING: { type: 'STRING' } },
    param_mapping: {
      prompt: { source: 'input', key: 'value' },
      negativePrompt: { source: 'input', key: 'value' },
    },
    widget_order: ['value']
  },
  PrimitiveBoolean: {
    category: 'UTILS',
    roles: ['SOURCE'],
    inputs: { value: { type: 'BOOLEAN' } },
    outputs: { BOOLEAN: { type: 'BOOLEAN' } },
    widget_order: ['value'],
  },
  PreviewAny: {
    category: 'UTILS',
    roles: ['PASS_THROUGH'],
    inputs: { source: { type: 'ANY' } },
    outputs: { STRING: { type: 'STRING' } },
    param_mapping: {
      prompt: { source: 'input', key: 'source' },
      negativePrompt: { source: 'input', key: 'source' },
    },
    pass_through_rules: [{ from_input: 'source', to_output: 'STRING' }],
  },
  StringConcatenate: {
    category: 'UTILS',
    roles: ['TRANSFORM'],
    inputs: {
      string_a: { type: 'STRING' },
      string_b: { type: 'STRING' },
      delimiter: { type: 'STRING' },
    },
    outputs: { STRING: { type: 'STRING' } },
    param_mapping: {
      prompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) =>
          extractors.concatTextExtractor(node, state, graph, traverse, ['string_a', 'string_b']),
      },
      negativePrompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) =>
          extractors.concatTextExtractor(node, state, graph, traverse, ['string_a', 'string_b']),
      },
    },
    widget_order: ['string_a', 'string_b', 'delimiter'],
  },
  TextGenerateV2: {
    category: 'UTILS',
    roles: ['SOURCE'],
    inputs: { prompt: { type: 'STRING' }, system_prompt: { type: 'STRING' } },
    outputs: { generated_text: { type: 'STRING' }, thinking: { type: 'STRING' } },
    param_mapping: { prompt: generatedTextPrompt, negativePrompt: generatedTextPrompt },
  },
  JsonExtractString: {
    category: 'UTILS',
    roles: ['SOURCE'],
    inputs: { json_string: { type: 'STRING' }, key: { type: 'STRING' } },
    outputs: { STRING: { type: 'STRING' } },
    widget_order: ['json_string', 'key'],
    param_mapping: { prompt: expandedCaptionPrompt, negativePrompt: expandedCaptionPrompt },
  },
  TextGenerate: {
    category: 'UTILS',
    roles: ['PASS_THROUGH'],
    inputs: { prompt: { type: 'STRING' } },
    outputs: { generated_text: { type: 'STRING' } },
    param_mapping: {
      prompt: { source: 'input', key: 'prompt' },
      negativePrompt: { source: 'input', key: 'prompt' },
    },
    pass_through_rules: [{ from_input: 'prompt', to_output: 'generated_text' }],
  },
  Ideogram4PromptBuilderKJ: {
    category: 'UTILS',
    roles: ['SOURCE'],
    inputs: {
      width: { type: 'INT' },
      height: { type: 'INT' },
      high_level_description: { type: 'STRING' },
      background: { type: 'STRING' },
      style: { type: 'STRING' },
      'style.art_style': { type: 'STRING' },
      aesthetics: { type: 'STRING' },
      lighting: { type: 'STRING' },
      medium: { type: 'STRING' },
      style_palette_data: { type: 'STRING' },
      elements_data: { type: 'STRING' },
      import_json: { type: 'STRING' },
    },
    outputs: { prompt: { type: 'STRING' } },
    param_mapping: {
      prompt: {
        source: 'custom_extractor',
        extractor: extractIdeogram4PromptBuilderKJ,
      },
    },
    widget_order: [
      'width',
      'height',
      'high_level_description',
      'background',
      'style',
      'style.art_style',
      'aesthetics',
      'lighting',
      'medium',
      'style_palette_data',
      'elements_data',
      'import_json',
    ],
  },
  'Seed Generator': {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: { seed: { type: 'INT' } }, outputs: { INT: { type: 'INT' } },
    param_mapping: { seed: { source: 'input', key: 'seed' }, },
  },
  SeedGenerator: {
    category: 'UTILS',
    roles: ['SOURCE'],
    inputs: { seed: { type: 'INT' } },
    outputs: { seed: { type: 'INT' }, 'seed+1': { type: 'INT' } },
    param_mapping: { seed: { source: 'input', key: 'seed' } },
    widget_order: ['seed', 'control_after_generate']
  },
  PixaromaSeed: {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: { seed: { type: 'INT' } }, outputs: { seed: { type: 'INT' } },
    param_mapping: { seed: { source: 'input', key: 'seed' } },
  },
  'Seed (rgthree)': {
    category: 'UTILS',
    roles: ['SOURCE'],
    inputs: {},
    outputs: { INT: { type: 'INT' } },
    param_mapping: {
      seed: { source: 'widget', key: 'seed' }
    },
    widget_order: ['seed', '__unknown__', '__unknown__', '__unknown__']
  },

  // --- FLUX-SPECIFIC NODES (woman.json workflow) ---
  'Lora Loader (JPS)': {
    category: 'LOADING', roles: ['TRANSFORM'],
    inputs: { model: { type: 'MODEL' }, clip: { type: 'CLIP' } },
    outputs: { MODEL: { type: 'MODEL' }, CLIP: { type: 'CLIP' } },
    param_mapping: {
      lora: { 
        source: 'custom_extractor',
        extractor: (node: ParserNode) => {
          const enabled = node.widgets_values?.[0];
          const loraName = node.widgets_values?.[1];
          // Only include if enabled is "On" and lora name exists
          if (enabled === 'On' && loraName && loraName !== 'None') {
            return [loraName];
          }
          return [];
        }
      }
    },
    widget_order: ['enabled', 'lora_name', 'lora_model_strength', 'lora_clip_strength'],
    pass_through_rules: [
      { from_input: 'model', to_output: 'MODEL' },
      { from_input: 'clip', to_output: 'CLIP' }
    ]
  },

  ModelSamplingFlux: {
    category: 'TRANSFORM', roles: ['PASS_THROUGH'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {},
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
  },
  CFGOverride: {
    category: 'TRANSFORM',
    roles: ['PASS_THROUGH'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {
      model: { source: 'trace', input: 'model' },
    },
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }],
    widget_order: ['cfg', 'start_percent', 'end_percent'],
  },
  ModelSamplingAuraFlow: {
    category: 'TRANSFORM',
    roles: ['PASS_THROUGH'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {},
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }],
    widget_order: ['flow_shift']
  },

  DualCLIPLoaderGGUF: {
    category: 'LOADING', roles: ['SOURCE'],
    inputs: {},
    outputs: { CLIP: { type: 'CLIP' } },
    param_mapping: {},
    widget_order: ['clip_name1', 'clip_name2', 'type']
  },

  UnetLoaderGGUF: {
    category: 'LOADING', roles: ['SOURCE'],
    inputs: {},
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {
      model: { source: 'widget', key: 'unet_name' }
    },
    widget_order: ['unet_name']
  },

  CLIPTextEncodeFlux: {
    category: 'CONDITIONING', roles: ['SOURCE'],
    inputs: { 
      clip: { type: 'CLIP' },
      clip_l: { type: 'STRING' },
      t5xxl: { type: 'STRING' }
    },
    outputs: { CONDITIONING: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: { 
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          // Flux uses both clip_l and t5xxl for the full prompt
          const clip_l_link = node.inputs?.clip_l;
          const t5xxl_link = node.inputs?.t5xxl;
          
          let clip_l_text = '';
          let t5xxl_text = '';
          
          // Extract clip_l text
          if (clip_l_link && Array.isArray(clip_l_link)) {
            const clip_l_result = traverse(clip_l_link, { ...state, targetParam: 'prompt' }, graph, []);
            if (clip_l_result) clip_l_text = String(clip_l_result);
          }
          
          // Extract t5xxl text
          if (t5xxl_link && Array.isArray(t5xxl_link)) {
            const t5xxl_result = traverse(t5xxl_link, { ...state, targetParam: 'prompt' }, graph, []);
            if (t5xxl_result) t5xxl_text = String(t5xxl_result);
          }
          
          // Concatenate both parts (clip_l + t5xxl)
          const fullPrompt = [clip_l_text, t5xxl_text].filter(t => t.trim()).join(' ').trim();
          return fullPrompt || null;
        }
      },
      cfg: { source: 'widget', key: 'guidance' }
    },
    widget_order: ['clip_l', 't5xxl', 'guidance']
  },

  ACE_TextGoogleTranslate: {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: {},
    outputs: { STRING: { type: 'STRING' } },
    param_mapping: {
      prompt: { source: 'widget', key: 'text' }
    },
    widget_order: ['text', 'source_lang', 'target_lang']
  },

  UltimateSDUpscale: {
    category: 'SAMPLING', roles: ['SINK'],  // Terminal node for upscale workflows
    inputs: {
      image: { type: 'IMAGE' },
      model: { type: 'MODEL' },
      positive: { type: 'CONDITIONING' },
      negative: { type: 'CONDITIONING' },
      vae: { type: 'VAE' },
      upscale_model: { type: 'UPSCALE_MODEL' }
    },
    outputs: { IMAGE: { type: 'IMAGE' } },
    param_mapping: {
      seed: { source: 'widget', key: 'seed' },
      steps: { source: 'widget', key: 'steps' },
      cfg: { source: 'widget', key: 'cfg' },
      sampler_name: { source: 'widget', key: 'sampler_name' },
      scheduler: { source: 'widget', key: 'scheduler' },
      denoise: { source: 'widget', key: 'denoise' },
      model: { source: 'trace', input: 'model' },
      lora: { source: 'trace', input: 'model' },  // LoRAs travel through model connections
      vae: { source: 'trace', input: 'vae' },
      prompt: { source: 'trace', input: 'positive' },
      negativePrompt: { source: 'trace', input: 'negative' }
    },
    widget_order: [
      'upscale_by',           // 0: Scale factor (e.g., 2)
      'seed',                 // 1: Seed value
      'seed_mode',            // 2: 'randomize', 'fixed', etc.
      'steps',                // 3: Sampling steps
      'cfg',                  // 4: CFG scale
      'sampler_name',         // 5: Sampler algorithm
      'scheduler',            // 6: Scheduler type
      'denoise',              // 7: Denoise strength
      'mode_type',            // 8: Upscale mode
      'tile_width',           // 9: Tile width
      'tile_height',          // 10: Tile height
      'mask_blur',            // 11: Mask blur
      'tile_padding',         // 12: Tile padding
      'seam_fix_mode',        // 13: Seam fix mode
      'seam_fix_denoise',     // 14: Seam fix denoise
      'seam_fix_width',       // 15: Seam fix width
      'seam_fix_mask_blur',   // 16: Seam fix mask blur
      'seam_fix_padding',     // 17: Seam fix padding
      'force_uniform_tiles',  // 18: Force uniform tiles
      'tiled_decode'          // 19: Tiled decode
    ]
  },

  GetImageSizeAndCount: {
    category: 'UTILS', roles: ['TRANSFORM'],
    inputs: { image: { type: 'IMAGE' } },
    outputs: { 
      image: { type: 'IMAGE' },
      width: { type: 'INT' },
      height: { type: 'INT' },
      count: { type: 'INT' }
    },
    param_mapping: {},
    pass_through_rules: [{ from_input: 'image', to_output: 'image' }]
  },

  'PlaySound|pysssss': {
    category: 'UTILS', roles: ['PASS_THROUGH'],
    inputs: { any: { type: 'ANY' } },
    outputs: { '*': { type: 'ANY' } },
    param_mapping: {},
    widget_order: ['mode', 'volume', 'sound_file'],
    pass_through_rules: [{ from_input: 'any', to_output: '*' }]
  },

  LoadImage: {
    category: 'IO', roles: ['SOURCE'],
    inputs: {},
    outputs: { IMAGE: { type: 'IMAGE' }, MASK: { type: 'MASK' } },
    param_mapping: {},
    widget_order: ['image', 'upload']
  },

  Reroute: {
    category: 'UTILS', roles: ['PASS_THROUGH'],
    inputs: { '*': { type: 'ANY' } },
    outputs: { '*': { type: 'ANY' } },
    param_mapping: {},
    pass_through_rules: [{ from_input: '*', to_output: '*' }]
  },

  // Flux-specific nodes for oreos.json workflow
  FluxGuidance: {
    category: 'CONDITIONING', roles: ['TRANSFORM'],
    inputs: { conditioning: { type: 'CONDITIONING' } },
    outputs: { CONDITIONING: { type: 'CONDITIONING' } },
    param_mapping: {},
    widget_order: ['guidance'],
    pass_through_rules: [{ from_input: 'conditioning', to_output: 'CONDITIONING' }]
  },

  FluxResolutionNode: {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: {},
    outputs: { 
      width: { type: 'INT' },
      height: { type: 'INT' }
    },
    param_mapping: {
      width: { source: 'input', key: 'width' },
      height: { source: 'input', key: 'height' }
    },
    widget_order: ['megapixel', 'aspect_ratio', 'custom_ratio', 'custom_aspect_ratio']
  },

  'Automatic CFG - Warp Drive': {
    category: 'TRANSFORM', roles: ['PASS_THROUGH'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {},
    widget_order: ['uncond_sigma_start', 'uncond_sigma_end', 'fake_uncond_sigma_end'],
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
  },

  CLIPLoader: {
    category: 'LOADING',
    roles: ['SOURCE'],
    inputs: {},
    outputs: { CLIP: { type: 'CLIP' } },
    param_mapping: {},
    widget_order: ['clip_name', 'clip_type', 'provider']
  },

  T5TokenizerOptions: {
    category: 'CONDITIONING',
    roles: ['PASS_THROUGH'],
    inputs: { clip: { type: 'CLIP' } },
    outputs: { CLIP: { type: 'CLIP' } },
    param_mapping: {},
    pass_through_rules: [{ from_input: 'clip', to_output: 'CLIP' }],
    widget_order: ['mean_pool', 'return_tokens']
  },

  'easy positive': {
    category: 'UTILS',
    roles: ['SOURCE'],
    inputs: { positive: { type: 'STRING' } },
    outputs: { positive: { type: 'STRING' } },
    param_mapping: {
      prompt: { source: 'input', key: 'positive' },
    },
    widget_order: ['positive']
  },

  'easy stylesSelector': {
    category: 'UTILS',
    roles: ['PASS_THROUGH'],
    inputs: { positive: { type: 'STRING' }, negative: { type: 'STRING' } },
    outputs: { positive: { type: 'STRING' }, negative: { type: 'STRING' } },
    param_mapping: {
      prompt: { source: 'trace', input: 'positive' },
      negativePrompt: { source: 'trace', input: 'negative' },
    },
    pass_through_rules: [
      { from_input: 'positive', to_output: 'positive' },
      { from_input: 'negative', to_output: 'negative' },
    ],
    widget_order: ['styles', 'select_styles']
  },

  JoinStrings: {
    category: 'UTILS',
    roles: ['TRANSFORM'],
    inputs: { string1: { type: 'STRING' }, string2: { type: 'STRING' }, string3: { type: 'STRING' }, string4: { type: 'STRING' } },
    outputs: { STRING: { type: 'STRING' } },
    param_mapping: {
      prompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverseFromLink) => {
          const delimiter = typeof node.widgets_values?.[0] === 'string'
            ? node.widgets_values[0]
            : (typeof node.inputs?.delimiter === 'string' ? node.inputs.delimiter : ' ');
          return extractors.concatTextExtractor(
            {
              ...node,
              inputs: {
                ...node.inputs,
                __joinstrings_delimiter: delimiter,
              },
            },
            state,
            graph,
            traverseFromLink,
            ['string1', 'string2', 'string3', 'string4'],
            '__joinstrings_delimiter'
          );
        }
      },
      negativePrompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverseFromLink) => {
          const delimiter = typeof node.widgets_values?.[0] === 'string'
            ? node.widgets_values[0]
            : (typeof node.inputs?.delimiter === 'string' ? node.inputs.delimiter : ' ');
          return extractors.concatTextExtractor(
            {
              ...node,
              inputs: {
                ...node.inputs,
                __joinstrings_delimiter: delimiter,
              },
            },
            state,
            graph,
            traverseFromLink,
            ['string1', 'string2', 'string3', 'string4'],
            '__joinstrings_delimiter'
          );
        }
      },
    },
    widget_order: ['delimiter']
  },

  ConditioningZeroOut: {
    category: 'CONDITIONING',
    roles: ['TRANSFORM'],
    inputs: { conditioning: { type: 'CONDITIONING' } },
    outputs: { CONDITIONING: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: { source: 'trace', input: 'conditioning' },
      negativePrompt: {
        source: 'custom_extractor',
        extractor: () => '',
      },
    },
    pass_through_rules: [{ from_input: 'conditioning', to_output: 'CONDITIONING' }]
  },

  ScaledFP8HybridUNetLoader: {
    category: 'LOADING',
    roles: ['SOURCE'],
    inputs: {},
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {
      model: { source: 'widget', key: 'unet_name' }
    },
    widget_order: ['unet_name', '__unknown__', '__unknown__', '__unknown__', '__unknown__']
  },

  UNETLoader: {
    category: 'LOADING', roles: ['SOURCE'],
    inputs: {},
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {
      model: { source: 'widget', key: 'unet_name' }
    },
    widget_order: ['unet_name', 'weight_dtype']
  },

  EmptyLatentImage: {
    category: 'LOADING', roles: ['SOURCE'],
    inputs: {},
    outputs: { LATENT: { type: 'LATENT' } },
    param_mapping: {
      width: { source: 'input', key: 'width' },
      height: { source: 'input', key: 'height' }
    },
    widget_order: ['width', 'height', 'batch_size']
  },

  EmptyFlux2LatentImage: {
    category: 'LOADING',
    roles: ['SOURCE'],
    inputs: {
      width: { type: 'INT' },
      height: { type: 'INT' },
    },
    outputs: { LATENT: { type: 'LATENT' } },
    param_mapping: {
      width: { source: 'input', key: 'width' },
      height: { source: 'input', key: 'height' },
    },
    widget_order: ['width', 'height', 'batch_size'],
  },

  'SDXL Empty Latent Image (rgthree)': {
    category: 'LOADING',
    roles: ['SOURCE'],
    inputs: {},
    outputs: {
      LATENT: { type: 'LATENT' },
      CLIP_WIDTH: { type: 'INT' },
      CLIP_HEIGHT: { type: 'INT' },
    },
    param_mapping: {
      width: {
        source: 'custom_extractor',
        extractor: (node: ParserNode) => {
          const value = typeof node.inputs?.dimensions === 'string'
            ? node.inputs.dimensions
            : node.widgets_values?.[0];
          const match = typeof value === 'string' ? value.match(/(\d+)\s*x\s*(\d+)/i) : null;
          return match ? Number(match[1]) : null;
        }
      },
      height: {
        source: 'custom_extractor',
        extractor: (node: ParserNode) => {
          const value = typeof node.inputs?.dimensions === 'string'
            ? node.inputs.dimensions
            : node.widgets_values?.[0];
          const match = typeof value === 'string' ? value.match(/(\d+)\s*x\s*(\d+)/i) : null;
          return match ? Number(match[2]) : null;
        }
      }
    },
    widget_order: ['dimensions', 'clip_scale', 'batch_size']
  },

  EmptySD3LatentImage: {
    category: 'LOADING',
    roles: ['SOURCE'],
    inputs: {},
    outputs: { LATENT: { type: 'LATENT' } },
    param_mapping: {
      width: { source: 'input', key: 'width' },
      height: { source: 'input', key: 'height' }
    },
    widget_order: ['width', 'height', 'batch_size']
  },

  ImageUpscaleWithModel: {
    category: 'TRANSFORM', roles: ['TRANSFORM'],
    inputs: { 
      upscale_model: { type: 'UPSCALE_MODEL' },
      image: { type: 'IMAGE' }
    },
    outputs: { IMAGE: { type: 'IMAGE' } },
    param_mapping: {},
    pass_through_rules: []
  },

  UpscaleModelLoader: {
    category: 'LOADING', roles: ['SOURCE'],
    inputs: {},
    outputs: { UPSCALE_MODEL: { type: 'UPSCALE_MODEL' } },
    param_mapping: {},
    widget_order: ['model_name']
  },

  'LayerUtility: PurgeVRAM': {
    category: 'UTILS', roles: ['PASS_THROUGH'],
    inputs: { anything: { type: 'ANY' } },
    outputs: { '*': { type: 'ANY' } },
    param_mapping: {},
    widget_order: ['purge_cache', 'purge_models', 'anything'],
    pass_through_rules: [{ from_input: 'anything', to_output: '*' }]
  },

  'easy showAnything': {
    category: 'UTILS', roles: ['PASS_THROUGH'],
    inputs: { anything: { type: 'ANY' } },
    outputs: { '*': { type: 'ANY' } },
    param_mapping: {},
    widget_order: ['text', 'anything'],
    pass_through_rules: [{ from_input: 'anything', to_output: '*' }]
  },

  DualCLIPLoader: {
    category: 'LOADING', roles: ['SOURCE'],
    inputs: {},
    outputs: { CLIP: { type: 'CLIP' } },
    param_mapping: {},
    widget_order: ['clip_name1', 'clip_name2', 'type', 'device']
  },

  // --- GROUPED/WORKFLOW NODES (Custom Meta-Nodes) ---
  'workflow>Load Model - Flux': {
    category: 'LOADING', roles: ['SOURCE'],
    inputs: {},
    outputs: { MODEL: { type: 'MODEL' }, CLIP: { type: 'CLIP' }, VAE: { type: 'VAE' } },
    param_mapping: {
      vae: { source: 'widget', key: 'vae_name' },
      model: { source: 'widget', key: 'unet_name' }
    },
    // Widget order from coolpigeon.json node 64: ['FLUX1/ae.safetensors', 'FLUX/flux1-dev.safetensors', 'fp8_e5m2', ...]
    widget_order: ['vae_name', 'unet_name', 'weight_dtype', 'clip_name1', 'clip_name2', 'clip_type', 'lora1', 'lora1_strength', 'lora2', 'lora2_strength', 'lora3', 'lora3_strength', 'lora4', 'lora4_strength']
  },

  'workflow>CLIP Encode - Flux': {
    category: 'CONDITIONING', roles: ['SOURCE', 'TRANSFORM'],
    inputs: { 
      clip: { type: 'CLIP' },
      model: { type: 'MODEL' },
      anything3: { type: 'ANY' }
    },
    outputs: { GUIDER: { type: 'GUIDER' }, LATENT: { type: 'LATENT' } },
    param_mapping: {
      prompt: { source: 'widget', key: 'positive_prompt' },
      negativePrompt: { source: 'widget', key: 'negative_prompt' },
      seed: { source: 'widget', key: 'seed' }
    },
    // Widget order from coolpigeon.json node 51: ['Snapshot of...', 'stunning mens...', true, 1345, 'increment', ...]
    widget_order: ['positive_prompt', 'negative_prompt', 'wildcard_enabled', 'seed', 'seed_mode', 'wildcard_text', 'resolution', 'upscale_factor', 'width_offset', 'height_offset', 'lora_trigger_1', 'lora_trigger_2', 'credit', 'cfg_scale', 'batch_size']
  },

  'workflow>Sampler/Scheduler - Flux': {
    category: 'SAMPLING', roles: ['SINK'],
    inputs: {
      model: { type: 'MODEL' },
      guider: { type: 'GUIDER' },
      latent_image: { type: 'LATENT' },
      vae: { type: 'VAE' }
    },
    outputs: { denoised_output: { type: 'LATENT' }, IMAGE: { type: 'IMAGE' } },
    param_mapping: {
      seed: { source: 'widget', key: 'seed' },
      steps: { source: 'widget', key: 'steps' },
      sampler_name: { source: 'widget', key: 'sampler_name' },
      scheduler: { source: 'widget', key: 'scheduler' },
      cfg: { source: 'widget', key: 'cfg' },
      denoise: { source: 'widget', key: 'denoise' },
      model: { source: 'trace', input: 'model' },
      prompt: { source: 'trace', input: 'guider' }
    },
    // Widget order from coolpigeon.json node 42: [seed, seed_mode, sampler, scheduler, steps, denoise]
    widget_order: ['seed', 'seed_mode', 'sampler_name', 'scheduler', 'steps', 'denoise']
  },

  // Additional grouped workflow support nodes
  RandomNoise: {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: { noise_seed: { type: 'INT' } },
    outputs: { NOISE: { type: 'NOISE' } },
    param_mapping: {
      seed: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverseFromLink) => {
          const noiseSeedInput = node.inputs?.noise_seed;

          if (Array.isArray(noiseSeedInput)) {
            return traverseFromLink(noiseSeedInput as any, state, graph, []);
          }

          if (noiseSeedInput !== undefined && noiseSeedInput !== null && !Array.isArray(noiseSeedInput)) {
            return noiseSeedInput;
          }

          const widgetSeed = node.widgets_values?.[0];
          if (widgetSeed !== undefined && widgetSeed !== null) {
            return widgetSeed;
          }

          return null;
        }
      }
    },
    widget_order: ['noise_seed', 'seed_mode']
  },

  KSamplerSelect: {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: {},
    outputs: { SAMPLER: { type: 'SAMPLER' } },
    param_mapping: {
      sampler_name: { source: 'widget', key: 'sampler_name' }
    },
    widget_order: ['sampler_name']
  },

  BasicScheduler: {
    category: 'UTILS', roles: ['TRANSFORM'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { SIGMAS: { type: 'SIGMAS' } },
    param_mapping: {
      scheduler: { source: 'widget', key: 'scheduler' },
      steps: { source: 'widget', key: 'steps' },
      denoise: { source: 'widget', key: 'denoise' }
    },
    widget_order: ['scheduler', 'steps', 'denoise'],
    pass_through_rules: []
  },

  BetaSamplingScheduler: {
    category: 'UTILS',
    roles: ['TRANSFORM'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { SIGMAS: { type: 'SIGMAS' } },
    param_mapping: {
      steps: { source: 'widget', key: 'steps' },
      scheduler: {
        source: 'custom_extractor',
        extractor: () => 'beta'
      }
    },
    widget_order: ['steps', 'beta_min', 'beta_max'],
    pass_through_rules: []
  },

  Ideogram4Scheduler: {
    category: 'UTILS',
    roles: ['SOURCE'],
    inputs: {
      steps: { type: 'INT' },
      width: { type: 'INT' },
      height: { type: 'INT' },
      mu: { type: 'FLOAT' },
      std: { type: 'FLOAT' },
    },
    outputs: { SIGMAS: { type: 'SIGMAS' } },
    param_mapping: {
      steps: { source: 'widget', key: 'steps' },
      scheduler: {
        source: 'custom_extractor',
        extractor: () => 'ideogram4',
      },
    },
    widget_order: ['steps', 'width', 'height', 'mu', 'std'],
  },

  SamplerCustomAdvanced: {
    category: 'SAMPLING', roles: ['SINK'],
    inputs: {
      noise: { type: 'NOISE' },
      guider: { type: 'GUIDER' },
      sampler: { type: 'SAMPLER' },
      sigmas: { type: 'SIGMAS' },
      latent_image: { type: 'LATENT' }
    },
    outputs: { output: { type: 'LATENT' }, denoised_output: { type: 'LATENT' } },
    param_mapping: {
      seed: { source: 'trace', input: 'noise' },
      sampler_name: { source: 'trace', input: 'sampler' },
      scheduler: { source: 'trace', input: 'sigmas' },
      steps: { source: 'trace', input: 'sigmas' },
      prompt: { source: 'trace', input: 'guider' },
      negativePrompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverse) => {
          const guiderLink = node.inputs?.guider;
          if (!Array.isArray(guiderLink)) return null;
          const guider = graph[String(guiderLink[0])];
          if (!guider?.inputs || !('negative' in guider.inputs)) return null;
          return traverse(guiderLink as any, { ...state, targetParam: 'negativePrompt' }, graph, []);
        },
      },
      cfg: { source: 'trace', input: 'guider' },
      model: { source: 'trace', input: 'guider' }
    }
  },

  // MiniMax H3 conditioning carries prompt text directly or through a string node.
  MiniMaxH3ImageConditioning: {
    category: 'CONDITIONING',
    roles: ['SOURCE'],
    inputs: { prompt: { type: 'STRING' } },
    outputs: { positive: { type: 'CONDITIONING' }, latent: { type: 'LATENT' } },
    widget_order: ['prompt', 'width', 'height'],
    param_mapping: {
      prompt: { source: 'custom_extractor', extractor: (node, state, graph, traverse) =>
        extractConditioningText(node, state, graph, traverse, 'prompt', 0) },
    },
  },
  MinimaxH3ImageNode: {
    category: 'IO',
    roles: ['SOURCE'],
    inputs: { model: { type: 'STRING' }, prompt: { type: 'STRING' } },
    outputs: { IMAGE: { type: 'IMAGE' }, revised_prompt: { type: 'STRING' } },
    param_mapping: {
      prompt: { source: 'custom_extractor', extractor: (node, state, graph, traverse) =>
        extractConditioningText(node, state, graph, traverse, 'prompt', 1) },
      model: { source: 'custom_extractor', extractor: (node, state, graph, traverse) =>
        extractConditioningText(node, state, graph, traverse, 'model', 0) },
    },
  },
  MiniMaxH3ImageToVideo: {
    category: 'CONDITIONING', roles: ['SOURCE'],
    inputs: { prompt: { type: 'STRING' } },
    outputs: { positive: { type: 'CONDITIONING' }, latent: { type: 'LATENT' } },
    widget_order: ['prompt', 'width', 'height', 'length'],
    param_mapping: {
      prompt: { source: 'custom_extractor', extractor: (node, state, graph, traverse) =>
        extractConditioningText(node, state, graph, traverse, 'prompt', 0) },
    },
  },
  MiniMaxH3ReferenceToVideo: {
    category: 'CONDITIONING',
    roles: ['TRANSFORM'],
    inputs: { prompt: { type: 'STRING' } },
    outputs: { conditioning: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: { source: 'input', key: 'prompt' }
    }
  },

  MiniMaxH3AddGuide: {
    category: 'CONDITIONING',
    roles: ['PASS_THROUGH'],
    inputs: { positive: { type: 'CONDITIONING' } },
    outputs: { positive: { type: 'CONDITIONING' } },
    param_mapping: {
      prompt: { source: 'trace', input: 'positive' }
    },
    pass_through_rules: [{ from_input: 'positive', to_output: 'positive' }]
  },

  EasyCache: {
    category: 'TRANSFORM',
    roles: ['PASS_THROUGH'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {},
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
  },

  ModelAttentionBackend: {
    category: 'TRANSFORM',
    roles: ['PASS_THROUGH'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {},
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
  },

  MiniMaxChunkFeedForward: {
    category: 'TRANSFORM',
    roles: ['PASS_THROUGH'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {},
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
  },

  MiniMaxLowVRAMAttention: {
    category: 'TRANSFORM',
    roles: ['PASS_THROUGH'],
    inputs: { model: { type: 'MODEL' } },
    outputs: { MODEL: { type: 'MODEL' } },
    param_mapping: {},
    pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
  },

  BasicGuider: {
    category: 'CONDITIONING', roles: ['TRANSFORM'],
    inputs: {
      model: { type: 'MODEL' },
      conditioning: { type: 'CONDITIONING' }
    },
    outputs: { GUIDER: { type: 'GUIDER' } },
    param_mapping: {
      model: { source: 'trace', input: 'model' },
      prompt: { source: 'trace', input: 'conditioning' },
      negativePrompt: { source: 'trace', input: 'conditioning' }
    },
    widget_order: []
  },

  DualModelGuider: {
    category: 'CONDITIONING',
    roles: ['TRANSFORM'],
    inputs: {
      model: { type: 'MODEL' },
      positive: { type: 'CONDITIONING' },
      model_negative: { type: 'MODEL' },
      negative: { type: 'CONDITIONING' },
    },
    outputs: { GUIDER: { type: 'GUIDER' } },
    param_mapping: {
      cfg: { source: 'widget', key: 'cfg' },
      model: { source: 'trace', input: 'model' },
      prompt: { source: 'trace', input: 'positive' },
      negativePrompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverseFromLink) => {
          const negativeInput = node.inputs?.negative;
          if (Array.isArray(negativeInput)) {
            return traverseFromLink(negativeInput as any, { ...state, targetParam: 'negativePrompt' }, graph, []);
          }
          return typeof negativeInput === 'string' ? negativeInput : '';
        },
      },
    },
    widget_order: ['cfg'],
  },

  CFGGuider: {
    category: 'CONDITIONING', roles: ['TRANSFORM'],
    inputs: {
      model: { type: 'MODEL' },
      positive: { type: 'CONDITIONING' },
      negative: { type: 'CONDITIONING' }
    },
    outputs: { GUIDER: { type: 'GUIDER' } },
    param_mapping: {
      cfg: { source: 'widget', key: 'cfg' },
      prompt: { source: 'trace', input: 'positive' },
      negativePrompt: { source: 'trace', input: 'negative' }
    },
    widget_order: ['cfg']
  },

  CascadeResolutions: {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: {},
    outputs: { width: { type: 'INT' }, height: { type: 'INT' } },
    param_mapping: {
      width: { source: 'widget', key: 'resolution' },
      height: { source: 'widget', key: 'resolution' }
    },
    widget_order: ['resolution', 'upscale_factor', 'width_offset', 'height_offset']
  },

  'ttN concat': {
    category: 'UTILS', roles: ['TRANSFORM'],
    inputs: { text1: { type: 'STRING' }, text2: { type: 'STRING' }, text3: { type: 'STRING' } },
    outputs: { concat: { type: 'STRING' } },
    param_mapping: {
      prompt: {
        source: 'custom_extractor',
        extractor: (node, state, graph, traverseFromLink) => {
          return extractors.concatTextExtractor(node, state, graph, traverseFromLink, ['text1', 'text2', 'text3'], 'delimiter');
        }
      }
    },
    widget_order: ['text1', 'text2', 'text3', 'delimiter']
  },

  'Anything Everywhere': {
    category: 'UTILS', roles: ['PASS_THROUGH'],
    inputs: { anything: { type: 'ANY' } },
    outputs: {},
    param_mapping: {},
    pass_through_rules: []
  },

  'Anything Everywhere3': {
    category: 'UTILS', roles: ['PASS_THROUGH'],
    inputs: { 
      anything: { type: 'ANY' },
      anything2: { type: 'ANY' },
      anything3: { type: 'ANY' }
    },
    outputs: {},
    param_mapping: {},
    pass_through_rules: []
  },

  'Save image with extra metadata [Crystools]': {
    category: 'IO', roles: ['SINK'],
    inputs: { image: { type: 'IMAGE' } },
    outputs: { 'Metadata RAW': { type: 'ANY' } },
    param_mapping: {},
    widget_order: ['output_path', 'embed_workflow', 'metadata_json']
  },

  // Grouped Workflow Nodes - Support for composite nodes that contain multiple child nodes
  'workflow>Generation Parameters': {
    category: 'UTILS', roles: ['SOURCE'],
    inputs: {},
    outputs: {
      INT: { type: 'INT' },        // steps
      FLOAT: { type: 'FLOAT' },    // cfg
      'Seed Generator INT': { type: 'INT' }, // seed
      scheduler: { type: 'STRING' }, // scheduler
      sampler: { type: 'STRING' },   // sampler
      sampler_name: { type: 'STRING' }, // sampler_name
      'Scheduler Selector (Image Saver) scheduler': { type: 'STRING' }, // scheduler for Image Saver
      scheduler_name: { type: 'STRING' }  // scheduler_name
    },
    param_mapping: {
      steps: { source: 'widget', key: 'steps' },
      cfg: { source: 'widget', key: 'cfg' },
      seed: { source: 'widget', key: 'seed' },
      scheduler: { source: 'widget', key: 'scheduler' },
      sampler_name: { source: 'widget', key: 'sampler_name' }
    },
    widget_order: ['steps', 'cfg', 'seed', 'scheduler', 'sampler_name', 'scheduler_name']
  },

  // --- UTILS NODES (Processamento de Texto e Wildcards) ---
// Adicione após a definição do node 'ImpactWildcardProcessor' existente (ou substitua):

ImpactWildcardProcessor: {
  category: 'UTILS',
  roles: ['SOURCE'],
  inputs: { populated_text: { type: 'STRING' }, wildcard_text: { type: 'STRING' } },
  outputs: { STRING: { type: 'STRING' } },
  param_mapping: {
    prompt: {
      source: 'custom_extractor',
      extractor: (node: ParserNode, state, graph, traverseFromLink) => {
        const linkedTextInputs = [node.inputs?.populated_text, node.inputs?.wildcard_text];
        for (const linkedTextInput of linkedTextInputs) {
          if (Array.isArray(linkedTextInput) && linkedTextInput.length === 2) {
            const tracedText = traverseFromLink(linkedTextInput as any, state, graph, []);
            if (tracedText !== null && tracedText !== undefined) {
              const cleanedTracedText = extractors.cleanWildcardText(String(tracedText));
              if (cleanedTracedText) {
                return cleanedTracedText;
              }
            }
          }
        }

        const text = extractors.getWildcardOrPopulatedText(node);
        return extractors.cleanWildcardText(text);
      }
    }
  },
  widget_order: ['wildcard_text', 'populated_text', 'mode', 'seed', 'seed_mode', 'select_wildcard']
},
ImpactWildcardEncode: {
  category: 'UTILS',
  roles: ['SOURCE', 'TRANSFORM'],
  inputs: {
    model: { type: 'MODEL' },
    clip: { type: 'CLIP' }
  },
  outputs: {
    model: { type: 'MODEL' },
    clip: { type: 'CLIP' },
    conditioning: { type: 'CONDITIONING' },
    populated_text: { type: 'STRING' }
  },
  param_mapping: {
    lora: {
      source: 'custom_extractor',
      extractor: (node: ParserNode) => {
        const text = node.inputs?.wildcard_text || node.widgets_values?.[0] || '';
        return extractors.extractLorasFromText(text);
      }
    },
    prompt: {
      source: 'custom_extractor',
      extractor: (node: ParserNode) => {
        const text = node.inputs?.wildcard_text || node.widgets_values?.[0] || '';
        return extractors.removeLoraTagsFromText(text) || null;
      }
    }
  },
  widget_order: ['wildcard_text', 'populated_text', 'mode', 'Select to add LoRA', 'Select to add Wildcard', 'seed', 'seed_mode', 'speak_and_recognation'],
  pass_through_rules: [
    { from_input: 'model', to_output: 'model' },
    { from_input: 'clip', to_output: 'clip' }
  ]
},
JWStringConcat: {
  category: 'UTILS',
  roles: ['TRANSFORM'],
  inputs: {
    a: { type: 'STRING' },
    b: { type: 'STRING' }
  },
  outputs: {
    STRING: { type: 'STRING' }
  },
  param_mapping: {
    prompt: {
      source: 'custom_extractor',
      extractor: (node, state, graph, traverseFromLink) => {
        return extractors.concatTextExtractor(node, state, graph, traverseFromLink, ['a', 'b']);
      }
    }
  },
  widget_order: ['a', 'b']
},
String: {
  category: 'UTILS',
  roles: ['SOURCE'],
  inputs: {},
  outputs: { STRING: { type: 'STRING' } },
  param_mapping: {
    prompt: { source: 'widget', key: 'String' },
    negativePrompt: { source: 'widget', key: 'String' }
  },
  widget_order: ['String', 'speak_and_recognation']
},
  // --- LOADING NODES (LoRA Stack Management) ---
  'CR Apply LoRA Stack': {
  category: 'LOADING',
  roles: ['TRANSFORM'],
  inputs: {
    model: { type: 'MODEL' },
    clip: { type: 'CLIP' },
    lora_stack: { type: 'LORA_STACK' }
  },
  outputs: {
    MODEL: { type: 'MODEL' },
    CLIP: { type: 'CLIP' },
    show_help: { type: 'STRING' }
  },
  param_mapping: {
    lora: { source: 'trace', input: 'lora_stack' },
    model: { source: 'trace', input: 'model' }
  },
  pass_through_rules: [
    { from_input: 'model', to_output: 'MODEL' },
    { from_input: 'clip', to_output: 'CLIP' }
  ]
},
'CR LoRA Stack': {
  category: 'LOADING',
  roles: ['TRANSFORM'],
  inputs: {
    lora_stack: { type: 'LORA_STACK' }
  },
  outputs: {
    LORA_STACK: { type: 'LORA_STACK' },
    show_help: { type: 'STRING' }
  },
  param_mapping: {
    lora: {
      source: 'custom_extractor',
      extractor: (node: ParserNode) => {
        const widgets = node.widgets_values || [];
        return extractors.extractLorasFromStack(widgets, 4, 0, 1);
      }
    }
  },
  widget_order: [
    'switch_1', 'lora_name_1', 'model_weight_1', 'clip_weight_1',
    'switch_2', 'lora_name_2', 'model_weight_2', 'clip_weight_2',
    'switch_3', 'lora_name_3', 'model_weight_3', 'clip_weight_3'
  ],
  pass_through_rules: []
},
// --- TEXT AND PROMPT NODES ---
'DF_Text_Box': {
  category: 'CONDITIONING',
  roles: ['SOURCE'],
  inputs: {},
  outputs: { STRING: { type: 'STRING' } },
  param_mapping: {
    prompt: { source: 'widget', key: 'Text' }
  },
  widget_order: ['Text']
},
// --- SDXL LOADER NODE ---
'Eff. Loader SDXL': {
  category: 'LOADING',
  roles: ['SOURCE', 'TRANSFORM'],
  inputs: {
    lora_stack: { type: 'LORA_STACK' },
    positive: { type: 'STRING' },
    negative: { type: 'STRING' },
    empty_latent_width: { type: 'INT' },
    empty_latent_height: { type: 'INT' },
    batch_size: { type: 'INT' }
  },
  outputs: {
    SDXL_TUPLE: { type: 'SDXL_TUPLE' },
    LATENT: { type: 'LATENT' },
    VAE: { type: 'VAE' },
    DEPENDENCIES: { type: 'ANY' }
  },
  param_mapping: {
    prompt: { source: 'trace', input: 'positive' },
    negativePrompt: { source: 'trace', input: 'negative' },
    model: { source: 'widget', key: 'base_ckpt_name' },
    vae: { source: 'widget', key: 'vae_name' },
    lora: { source: 'trace', input: 'lora_stack' }
  },
  widget_order: [
    'base_ckpt_name', 'base_clip_skip', 'refiner_ckpt_name', 'refiner_clip_skip',
    'positive_ascore', 'negative_ascore', 'vae_name', 'positive', 'negative',
    'token_normalization', 'weight_interpretation', 'empty_latent_width',
    'empty_latent_height', 'batch_size'
  ]
},
// --- SDXL UNPACKER NODE ---
'Unpack SDXL Tuple': {
  category: 'TRANSFORM',
  roles: ['PASS_THROUGH'],
  inputs: {
    sdxl_tuple: { type: 'SDXL_TUPLE' }
  },
  outputs: {
    BASE_MODEL: { type: 'MODEL' },
    BASE_CLIP: { type: 'CLIP' },
    'BASE_CONDITIONING+': { type: 'CONDITIONING' },
    'BASE_CONDITIONING-': { type: 'CONDITIONING' },
    REFINER_MODEL: { type: 'MODEL' },
    REFINER_CLIP: { type: 'CLIP' },
    'REFINER_CONDITIONING+': { type: 'CONDITIONING' },
    'REFINER_CONDITIONING-': { type: 'CONDITIONING' }
  },
  param_mapping: {
    prompt: { source: 'trace', input: 'sdxl_tuple' },
    negativePrompt: { source: 'trace', input: 'sdxl_tuple' },
    model: { source: 'trace', input: 'sdxl_tuple' },
    vae: { source: 'trace', input: 'sdxl_tuple' }
  },
  pass_through_rules: [
    { from_input: 'sdxl_tuple', to_output: 'BASE_MODEL' },
    { from_input: 'sdxl_tuple', to_output: 'BASE_CLIP' },
    { from_input: 'sdxl_tuple', to_output: 'BASE_CONDITIONING+' },
    { from_input: 'sdxl_tuple', to_output: 'BASE_CONDITIONING-' }
  ]
},

// --- CUSTOM SAMPLER NODES ---
SamplerCustom: {
  category: 'SAMPLING',
  roles: ['SINK'],
  inputs: {
    model: { type: 'MODEL' },
    positive: { type: 'CONDITIONING' },
    negative: { type: 'CONDITIONING' },
    sampler: { type: 'SAMPLER' },
    sigmas: { type: 'SIGMAS' },
    latent_image: { type: 'LATENT' }
  },
  outputs: {
    output: { type: 'LATENT' },
    denoised_output: { type: 'LATENT' }
  },
  param_mapping: {
    seed: { source: 'widget', key: 'noise_seed' },
    cfg: { source: 'widget', key: 'cfg' },
    sampler_name: { source: 'trace', input: 'sampler' },
    scheduler: { source: 'trace', input: 'sigmas' },
    steps: { source: 'trace', input: 'sigmas' },
    denoise: { source: 'trace', input: 'sigmas' },
    model: { source: 'trace', input: 'model' },
    prompt: { source: 'trace', input: 'positive' },
    negativePrompt: { source: 'trace', input: 'negative' }
  },
  widget_order: ['add_noise', 'noise_seed', 'seed_mode', 'cfg']
},

AlignYourStepsScheduler: {
  category: 'UTILS',
  roles: ['TRANSFORM'],
  inputs: {
    model: { type: 'MODEL' }
  },
  outputs: {
    SIGMAS: { type: 'SIGMAS' }
  },
  param_mapping: {
    steps: { source: 'widget', key: 'steps' },
    denoise: { source: 'widget', key: 'denoise' }
  },
  widget_order: ['model_type', 'steps', 'denoise']
},

PerturbedAttention: {
  category: 'TRANSFORM',
  roles: ['PASS_THROUGH'],
  inputs: {
    model: { type: 'MODEL' }
  },
  outputs: {
    MODEL: { type: 'MODEL' }
  },
  param_mapping: {},
  widget_order: ['scale', 'adaptive_scale', 'unet_block', 'unet_block_id', 'sigma_start', 'sigma_end', 'rescale', 'rescale_mode', 'unet_block_list'],
  pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
},

'Automatic CFG': {
  category: 'TRANSFORM',
  roles: ['PASS_THROUGH'],
  inputs: {
    model: { type: 'MODEL' }
  },
  outputs: {
    MODEL: { type: 'MODEL' }
  },
  param_mapping: {},
  widget_order: ['hard_mode', 'boost'],
  pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
},

PathchSageAttentionKJ: {
  category: 'TRANSFORM',
  roles: ['PASS_THROUGH'],
  inputs: { model: { type: 'MODEL' } },
  outputs: { MODEL: { type: 'MODEL' } },
  param_mapping: {},
  pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }],
  widget_order: ['sage_attention', 'allow_compile']
},

TiledDiffusion: {
  category: 'TRANSFORM',
  roles: ['PASS_THROUGH'],
  inputs: {
    model: { type: 'MODEL' }
  },
  outputs: {
    MODEL: { type: 'MODEL' }
  },
  param_mapping: {},
  widget_order: ['method', 'tile_width', 'tile_height', 'tile_overlap', 'tile_batch_size'],
  pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
},

FreeU_V2: {
  category: 'TRANSFORM',
  roles: ['PASS_THROUGH'],
  inputs: {
    model: { type: 'MODEL' }
  },
  outputs: {
    MODEL: { type: 'MODEL' }
  },
  param_mapping: {},
  widget_order: ['b1', 'b2', 's1', 's2'],
  pass_through_rules: [{ from_input: 'model', to_output: 'MODEL' }]
},

VAEEncodeTiled: {
  category: 'TRANSFORM',
  roles: ['TRANSFORM'],
  inputs: {
    pixels: { type: 'IMAGE' },
    vae: { type: 'VAE' }
  },
  outputs: {
    LATENT: { type: 'LATENT' }
  },
  param_mapping: {
    vae: { source: 'trace', input: 'vae' }
  },
  widget_order: ['tile_size']
},

VAEDecodeTiled: {
  category: 'TRANSFORM',
  roles: ['TRANSFORM'],
  inputs: {
    samples: { type: 'LATENT' },
    vae: { type: 'VAE' }
  },
  outputs: {
    IMAGE: { type: 'IMAGE' }
  },
  param_mapping: {
    vae: { source: 'trace', input: 'vae' }
  },
  widget_order: ['tile_size']
},

ControlNetLoader: {
  category: 'LOADING',
  roles: ['SOURCE'],
  inputs: {},
  outputs: {
    CONTROL_NET: { type: 'CONTROL_NET' }
  },
  param_mapping: {},
  widget_order: ['control_net_name']
},

ControlNetApplyAdvanced: {
  category: 'TRANSFORM',
  roles: ['TRANSFORM'],
  inputs: {
    positive: { type: 'CONDITIONING' },
    negative: { type: 'CONDITIONING' },
    control_net: { type: 'CONTROL_NET' },
    image: { type: 'IMAGE' }
  },
  outputs: {
    positive: { type: 'CONDITIONING' },
    negative: { type: 'CONDITIONING' }
  },
  param_mapping: {
    prompt: { source: 'trace', input: 'positive' },
    negativePrompt: { source: 'trace', input: 'negative' }
  },
  widget_order: ['strength', 'start_percent', 'end_percent']
},

ImageScaleBy: {
  category: 'TRANSFORM',
  roles: ['TRANSFORM'],
  inputs: {
    image: { type: 'IMAGE' }
  },
  outputs: {
    IMAGE: { type: 'IMAGE' }
  },
  param_mapping: {},
  widget_order: ['upscale_method', 'scale_by']
},

FilmGrain: {
  category: 'TRANSFORM',
  roles: ['TRANSFORM'],
  inputs: {
    image: { type: 'IMAGE' }
  },
  outputs: {
    IMAGE: { type: 'IMAGE' }
  },
  param_mapping: {},
  widget_order: ['intensity', 'scale', 'temperature', 'vignette']
},

'Image Comparer (rgthree)': {
  category: 'IO',
  roles: ['SINK'],
  inputs: {
    image_a: { type: 'IMAGE' },
    image_b: { type: 'IMAGE' }
  },
  outputs: {},
  param_mapping: {},
  widget_order: []
},

PrimitiveNode: {
  category: 'UTILS',
  roles: ['SOURCE'],
  inputs: {},
  outputs: {
    '*': { type: 'ANY' }
  },
  param_mapping: {
    prompt: { source: 'widget', key: 'value' },
    negativePrompt: { source: 'widget', key: 'value' },
    seed: { source: 'widget', key: 'value' },
    steps: { source: 'widget', key: 'value' },
    cfg: { source: 'widget', key: 'value' },
    denoise: { source: 'widget', key: 'value' }
  },
  widget_order: ['value', 'control_after_generate']
},

  KSamplerAdvanced: {
    category: 'SAMPLING', roles: ['SINK'],
    inputs: {
      model: { type: 'MODEL' },
      positive: { type: 'CONDITIONING' },
      negative: { type: 'CONDITIONING' },
      latent_image: { type: 'LATENT' }
    },
    outputs: { LATENT: { type: 'LATENT' } },
    param_mapping: {
      seed: { source: 'widget', key: 'noise_seed' },
      steps: { source: 'widget', key: 'steps' },
      cfg: { source: 'widget', key: 'cfg' },
      sampler_name: { source: 'widget', key: 'sampler_name' },
      scheduler: { source: 'widget', key: 'scheduler' },
      model: { source: 'trace', input: 'model' },
      prompt: { source: 'trace', input: 'positive' },
      negativePrompt: { source: 'trace', input: 'negative' },
      denoise: { source: 'custom_extractor', extractor: extractors.calculateDenoise }
    },
    widget_order: ['add_noise', 'noise_seed', 'steps', 'cfg', 'sampler_name', 'scheduler', 'start_at_step', 'end_at_step', 'return_with_leftover_noise']
  },
  VHS_VideoCombine: {
    category: 'IO', roles: ['SINK'],
    inputs: { images: { type: 'IMAGE' } },
    outputs: {},
    param_mapping: {},
    widget_order: ['frame_rate', 'loop_count', 'filename_prefix', 'format', 'pix_fmt', 'crf', 'save_metadata', 'trim_to_audio', 'pingpong', 'save_output']
  },
  WanImageToVideo: {
    category: 'TRANSFORM',
    roles: ['TRANSFORM', 'PASS_THROUGH'],
    inputs: {
      width: { type: 'INT' },
      height: { type: 'INT' },
      length: { type: 'INT' },
      batch_size: { type: 'INT' },
      positive: { type: 'CONDITIONING' },
      negative: { type: 'CONDITIONING' },
      vae: { type: 'VAE' },
      start_image: { type: 'IMAGE' }
    },
    outputs: {
      positive: { type: 'CONDITIONING' },
      negative: { type: 'CONDITIONING' },
      latent: { type: 'LATENT' }
    },
    param_mapping: {
      prompt: { source: 'trace', input: 'positive' },
      negativePrompt: { source: 'trace', input: 'negative' },
      width: { source: 'widget', key: 'width' },
      height: { source: 'widget', key: 'height' },
      vae: { source: 'trace', input: 'vae' },
    },
    widget_order: ['width', 'height', 'length', 'batch_size']
  },
  Int: {
    category: 'UTILS', roles: ['TRANSFORM'],
    inputs: { Number: { type: 'INT' } },
    outputs: { INT: { type: 'INT' } },
    param_mapping: {
      steps: { source: 'widget', key: 'Number' },
      seed: { source: 'widget', key: 'Number' },
      width: { source: 'widget', key: 'Number' },
      height: { source: 'widget', key: 'Number' }
    },
    widget_order: ['Number']
  },
  PrimitiveInt: {
    category: 'UTILS', roles: ['TRANSFORM'],
    inputs: { value: { type: 'INT' } },
    outputs: { INT: { type: 'INT' } },
    param_mapping: {
      steps: { source: 'widget', key: 'value' },
      seed: { source: 'widget', key: 'value' },
      width: { source: 'widget', key: 'value' },
      height: { source: 'widget', key: 'value' }
    },
    widget_order: ['value']
  },
  PrimitiveFloat: {
    category: 'UTILS', roles: ['TRANSFORM'],
    inputs: { value: { type: 'FLOAT' } },
    outputs: { FLOAT: { type: 'FLOAT' } },
    param_mapping: {
      cfg: { source: 'widget', key: 'value' },
      denoise: { source: 'widget', key: 'value' }
    },
    widget_order: ['value']
  }
};

