import { collectActiveNodeIds, resolve, resolveAll, resolveFacts } from './comfyui/traversalEngine';
import { NodeRegistry } from './comfyui/nodeRegistry';
import type { ParserNode, WorkflowFacts } from './comfyui/types';
import type { GenerationType, ImageLineage, SourceImageReference } from '../../types';

// Lazy-loaded zlib for Node.js environment
let zlibPromise: Promise<any> | null = null;

async function getZlib(): Promise<any> {
  if (typeof window !== 'undefined') {
    return null; // Browser environment
  }

  if (!zlibPromise) {
    zlibPromise = import('zlib').catch(() => {
      console.warn('[ComfyUI Parser] zlib not available, compression support disabled');
      return null;
    });
  }

  return zlibPromise;
}

type Graph = Record<string, ParserNode>;

interface ParseResult {
  data: any;
  detectionMethod: 'json' | 'base64' | 'compressed' | 'regex' | 'unknown';
  warnings: string[];
}

const MAX_COMFY_PAYLOAD_CHARS = 4 * 1024 * 1024;
const MAX_COMFY_BASE64_CHARS = 2 * 1024 * 1024;
const MAX_COMFY_COMPRESSED_BYTES = 1024 * 1024;
const MAX_COMFY_DECOMPRESSED_BYTES = 16 * 1024 * 1024;
const MAX_COMFY_REGEX_SCAN_CHARS = 512 * 1024;

/**
 * Tenta parsear payload do ComfyUI com múltiplas estratégias de descompressão e fallback
 */
async function tryParseComfyPayload(raw: string): Promise<ParseResult | null> {
  const warnings: string[] = [];

  if (raw.length > MAX_COMFY_PAYLOAD_CHARS) {
    warnings.push('Payload too large to parse safely');
    return null;
  }
  
  // 1. Try direct JSON
  try {
    const parsed = JSON.parse(raw);
    return { data: parsed, detectionMethod: 'json', warnings };
  } catch (e) {
    warnings.push('Direct JSON parse failed');
  }
  
  // 2. Base64 decode
  try {
    if (raw.length > MAX_COMFY_BASE64_CHARS) {
      warnings.push('Base64 payload too large to decode safely');
    } else {
      const decoded = Buffer.from(raw, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded);
      return { data: parsed, detectionMethod: 'base64', warnings };
    }
  } catch (e) {
    warnings.push('Base64 decode failed');
  }
  
  // 3. zlib/gzip decompression (Node.js only)
  const zlib = await getZlib();
  if (zlib && typeof Buffer !== 'undefined') {
    try {
      // Detect zlib magic bytes (\x78\x9c)
      const buffer = Buffer.from(raw, 'base64');
      if (buffer.length > MAX_COMFY_COMPRESSED_BYTES) {
        warnings.push('Compressed payload too large to inflate safely');
      } else if (buffer.length >= 2 && buffer[0] === 0x78 && buffer[1] === 0x9c) {
        const inflated = zlib.inflateSync(buffer, {
          maxOutputLength: MAX_COMFY_DECOMPRESSED_BYTES,
        });
        const parsed = JSON.parse(inflated.toString('utf8'));
        return { data: parsed, detectionMethod: 'compressed', warnings };
      }
    } catch (e) {
      warnings.push('zlib decompression failed');
    }
  }
  
  // 4. Regex fallback - find large JSON blocks
  try {
    if (raw.length > MAX_COMFY_REGEX_SCAN_CHARS) {
      warnings.push('Skipped regex fallback for oversized payload');
    } else {
      const match = raw.match(/\{[\s\S]{200,}\}/);
      if (match) {
        const parsed = JSON.parse(match[0]);
        warnings.push('Used regex fallback to find JSON block');
        return { data: parsed, detectionMethod: 'regex', warnings };
      }
    }
  } catch (e) {
    warnings.push('Regex JSON fallback failed');
  }
  
  return null;
}

/**
 * Detecção agressiva de payload ComfyUI em chunks PNG
 */
function detectComfyPayload(chunks: string[]): { payload: string; method: string } | null {
  const rawPayload = chunks.join('\n');
  const combinedText = rawPayload.toLowerCase();
  
  // Procura por strings indicativas do ComfyUI
  const comfyIndicators = ['comfyui', 'workflow', 'nodes', 'comfy', 'class_type'];
  const hasComfyIndicator = comfyIndicators.some(indicator => combinedText.includes(indicator));
  
  if (hasComfyIndicator) {
    return { payload: rawPayload, method: 'keyword' };
  }
  
  // Regex para detectar blocos JSON grandes (>200 caracteres)
  if (rawPayload.length <= MAX_COMFY_REGEX_SCAN_CHARS) {
    const largeJsonMatch = rawPayload.match(/\{[\s\S]{200,}\}/);
    if (largeJsonMatch) {
      return { payload: largeJsonMatch[0], method: 'regex_large_json' };
    }
  }
  
  return null;
}

/**
 * Fallback regex inteligente para extrair parâmetros de strings de texto
 */
function extractParamsWithRegex(text: string): Partial<Record<string, any>> {
  const params: any = { raw_parsed_with_regex: true };
  
  // Prompt block
  const promptMatch = text.match(/Prompt[:\n]\s*(.+?)(?:\n(?:Negative prompt|Steps|Sampler|Seed)|$)/i);
  if (promptMatch) params.prompt = promptMatch[1].trim();
  
  // Negative prompt
  const negativeMatch = text.match(/Negative prompt[:\n]\s*(.+?)(?:\n(?:Steps|Sampler|Seed)|$)/i);
  if (negativeMatch) params.negativePrompt = negativeMatch[1].trim();
  
  // Steps
  const stepsMatch = text.match(/Steps[:=]\s*(\d{1,4})/i);
  if (stepsMatch) params.steps = parseInt(stepsMatch[1], 10);
  
  // CFG
  const cfgMatch = text.match(/(?:CFG|cfg_scale|guidance_scale)[:=]\s*([0-9]*\.?[0-9]+)/i);
  if (cfgMatch) params.cfg = parseFloat(cfgMatch[1]);
  
  // Sampler
  const samplerMatch = text.match(/Sampler[:=]\s*([A-Za-z0-9\-_+]+)/i);
  if (samplerMatch) params.sampler_name = samplerMatch[1];
  
  // Seed
  const seedMatch = text.match(/Seed[:=]\s*(\d+)/i);
  if (seedMatch) params.seed = parseInt(seedMatch[1], 10);
  
  // Model
  const modelMatch = text.match(/Model[:=]\s*(.+?)(?:\n|,|$)/i);
  if (modelMatch) params.model = modelMatch[1].trim();
  
  return params;
}

function normalizePromptWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function isNonBlankPromptText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isLegacyKrea2FalsePromptPayload(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const record = payload as Record<string, any>;
  if (record.prompt !== 'False' || typeof record.model !== 'string' || !record.model.toLowerCase().includes('krea2')) {
    return false;
  }
  return record.prompt_api && typeof record.prompt_api === 'object'
    && Object.values(record.prompt_api).some((node: any) => node?.class_type === 'ComfySwitchNode');
}

function firstNonBlankString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value;
    }
  }
  return undefined;
}

function firstNonNullish<T>(...values: Array<T | null | undefined>): T | undefined {
  for (const value of values) {
    if (value !== null && value !== undefined) {
      return value;
    }
  }
  return undefined;
}

/**
 * Advanced Seed Extraction with multiple formats:
 * - Numeric: "seed": 12345
 * - Hex: "seed": "0xabc123"
 * - Derived: "derived_seed": {...} → approximateSeed flag
 */
function extractAdvancedSeed(node: ParserNode | null, graph: Graph): { seed: number | null; approximateSeed?: boolean } {
  // Handle null node
  if (!node) {
    return { seed: null };
  }

  // Try numeric seed first (standard path)
  if (typeof node.inputs?.seed === 'number') {
    return { seed: node.inputs.seed };
  }
  
  // Try hex format as string in inputs: "seed": "0xabc123"
  if (typeof node.inputs?.seed === 'string' && node.inputs.seed.startsWith('0x')) {
    const hexSeed = parseInt(node.inputs.seed, 16);
    if (!isNaN(hexSeed)) {
      return { seed: hexSeed };
    }
  }
  
  // Try widgets_values for numeric seed
  if (Array.isArray(node.widgets_values)) {
    for (const value of node.widgets_values) {
      if (typeof value === 'number' && value >= 0 && value <= Number.MAX_SAFE_INTEGER) {
        return { seed: value };
      }
      // Try hex in widgets_values
      if (typeof value === 'string' && value.startsWith('0x')) {
        const hexSeed = parseInt(value, 16);
        if (!isNaN(hexSeed)) {
          return { seed: hexSeed };
        }
      }
    }
  }
  
  // Try derived_seed (randomized seed based on other inputs)
  if (node.inputs?.derived_seed || node.inputs?.random_seed) {
    // Use timestamp-based approximation
    const approximateSeed = Math.floor(Date.now() / 1000) % 2147483647;
    return { seed: approximateSeed, approximateSeed: true };
  }
  
  return { seed: null };
}

/**
 * Advanced Model Detection with hash mapping:
 * - Extracts model name from CheckpointLoader, LoraLoader nodes
 * - Maps model hashes to "unknown (hash: xxxx)" format
 */
function extractAdvancedModel(node: ParserNode | null, graph: Graph): string | null {
  // Handle null node
  if (!node) {
    return null;
  }

  // FIRST: Traverse to source nodes (CheckpointLoader) via model connections
  // This ensures we follow the chain: LoraLoader -> LoraLoader -> CheckpointLoader
  if (node.inputs?.model && Array.isArray(node.inputs.model)) {
    const [sourceId] = node.inputs.model;
    const sourceNode = graph[sourceId];
    if (sourceNode) {
      const sourceModel = extractAdvancedModel(sourceNode, graph);
      if (sourceModel) {
        return sourceModel;
      }
    }
  }

  // SECOND: Try direct input values (for nodes that have model_name/ckpt_name in inputs)
  if (typeof node.inputs?.model_name === 'string') {
    return node.inputs.model_name;
  }

  if (typeof node.inputs?.ckpt_name === 'string') {
    return node.inputs.ckpt_name;
  }

  // THIRD: Try widgets_values for model name (only for CheckpointLoader-type nodes)
  // Check if this is a checkpoint loader node to avoid picking up LoRA names
  const isCheckpointLoader = node.class_type?.toLowerCase().includes('checkpoint') ||
                             node.class_type?.toLowerCase().includes('unet') ||
                             node.class_type === 'CheckpointLoaderSimple';

  if (isCheckpointLoader && Array.isArray(node.widgets_values)) {
    for (const value of node.widgets_values) {
      if (typeof value === 'string' && (value.endsWith('.safetensors') || value.endsWith('.ckpt') || value.endsWith('.pt'))) {
        return value;
      }
    }
  }

  // LAST: Try model hash fallback
  const hashMatch = JSON.stringify(node).match(/"(?:model_hash|hash)"\s*:\s*"([0-9a-fA-F]{8,})"/);
  if (hashMatch) {
    return `unknown (hash: ${hashMatch[1].substring(0, 8)})`;
  }

  return null;
}

/**
 * Extract ControlNet, LoRA, and VAE with weights and parameters
 */
function extractAdvancedModifiers(graph: Graph, activeLoraNodeIds: ReadonlySet<string>): {
  controlnets: Array<{ name: string; weight?: number; module?: string; applied_to?: string }>;
  loras: Array<{ name: string; weight?: number }>;
  vaes: Array<{ name: string }>;
} {
  const controlnets: any[] = [];
  const loras: any[] = [];
  const vaes: any[] = [];
  const loraKeys = new Set<string>();

  const addLora = (name: unknown, weight?: unknown) => {
    if (typeof name !== 'string' || !name.trim() || name === 'None' || name === 'unknown') {
      return;
    }

    const numericWeight = typeof weight === 'number' ? weight : undefined;
    const resolvedWeight = numericWeight ?? 1.0;
    const key = `${name}::${resolvedWeight}`;
    if (loraKeys.has(key)) {
      return;
    }

    loraKeys.add(key);
    loras.push({ name, weight: resolvedWeight });
  };

  const addRgthreePowerLoras = (node: ParserNode) => {
    const addEntry = (value: unknown) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return;
      }

      const entry = value as Record<string, unknown>;
      if (entry.on === false) {
        return;
      }

      addLora(entry.lora || entry.lora_name || entry.name, entry.strength || entry.strength_model || entry.weight);
    };

    for (const [key, value] of Object.entries(node.inputs || {})) {
      if (/^lora_\d+$/i.test(key)) {
        addEntry(value);
      }
    }

    for (const value of node.widgets_values || []) {
      addEntry(value);
    }
  };
  
  for (const nodeId in graph) {
    const node = graph[nodeId];
    if (!node.class_type) continue; // Skip nodes without class_type
    const classType = node.class_type.toLowerCase();
    
    // ControlNet detection (only from loaders, not apply nodes)
    if (classType.includes('controlnet') && classType.includes('loader')) {
      const name = node.inputs?.control_net_name || node.inputs?.model || node.widgets_values?.[0] || 'unknown';
      
      // Try to find corresponding apply node for weight
      let weight = 1.0;
      const module = node.inputs?.preprocessor || node.inputs?.module;
      let applied_to = undefined;
      
      // Search for ControlNetApply nodes that reference this loader
      for (const applyNodeId in graph) {
        const applyNode = graph[applyNodeId];
        if (!applyNode.class_type) continue; // Skip nodes without class_type
        if (applyNode.class_type.toLowerCase().includes('controlnetapply')) {
          // Check if this apply node uses our loader
          if (applyNode.inputs?.control_net && Array.isArray(applyNode.inputs.control_net)) {
            const [refId] = applyNode.inputs.control_net;
            if (refId === nodeId) {
              weight = applyNode.inputs?.strength || applyNode.inputs?.weight || applyNode.widgets_values?.[0] || 1.0;
              applied_to = applyNode.inputs?.image ? 'image' : applyNode.inputs?.latent ? 'latent' : undefined;
              break;
            }
          }
        }
      }
      
      controlnets.push({ name, weight, module, applied_to });
    }
    
    // LoRA detection
    if (classType.includes('lora') && activeLoraNodeIds.has(nodeId)) {
      if (node.class_type === 'Power Lora Loader (rgthree)') {
        addRgthreePowerLoras(node);
      } else {
        const name = node.inputs?.lora_name || node.widgets_values?.[0] || 'unknown';
        const weight = node.inputs?.strength_model || node.inputs?.weight || node.widgets_values?.[1] || 1.0;
        addLora(name, weight);
      }
    }
    
    // VAE detection
    if (classType.includes('vae') && classType.includes('loader')) {
      const name = node.inputs?.vae_name || node.widgets_values?.[0] || 'unknown';
      vaes.push({ name });
    }
  }
  
  return { controlnets, loras, vaes };
}

/**
 * Extract edit history from SaveImage and LoadImage nodes
 */
function extractEditHistory(graph: Graph): Array<{ action: string; timestamp?: number; index?: number }> {
  const history: any[] = [];
  
  for (const nodeId in graph) {
    const node = graph[nodeId];
    if (!node.class_type) continue; // Skip nodes without class_type

    if (node.class_type === 'SaveImage') {
      const timestamp = node.inputs?.timestamp || Date.now();
      history.push({ action: 'save', timestamp: Number(timestamp) });
    }
    
    if (node.class_type === 'LoadImage') {
      const filename = node.inputs?.image || node.widgets_values?.[0];
      const index = history.length;
      history.push({ action: 'load', filename, index });
    }
  }
  
  return history.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

/**
 * Detect ComfyUI version from metadata
 */
function extractComfyVersion(workflow: any, prompt: any): string | null {
  // Check workflow metadata
  if (workflow?.version) {
    return String(workflow.version);
  }
  
  if (workflow?.meta?.comfyui_version) {
    return String(workflow.meta.comfyui_version);
  }
  
  // Try regex on combined text
  const workflowText = JSON.stringify(workflow) ?? '';
  const promptText = JSON.stringify(prompt) ?? '';
  const text = `${workflowText}${promptText}`;
  const versionMatch = text.match(/"version"\s*:\s*"?([0-9]+\.[0-9]+\.[0-9]+)"?/);
  if (versionMatch) {
    return versionMatch[1];
  }
  
  return null;
}

function getConnectionNodeId(value: any): string | null {
  if (!Array.isArray(value) || value.length < 2) {
    return null;
  }

  return String(value[0]);
}

function extractSourceReferenceFromNode(node: ParserNode): SourceImageReference | null {
  const imageValue = node.inputs?.image ?? node.inputs?.file ?? node.widgets_values?.[0];
  if (typeof imageValue !== 'string' || !imageValue.trim()) {
    return null;
  }

  const normalized = imageValue.trim().replace(/\s+\[(input|output|temp)\]$/i, '').replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  return {
    fileName: segments[segments.length - 1] || normalized,
    relativePath: normalized,
    nodeId: node.id,
    nodeType: node.class_type,
  };
}

function detectModel3DLineageFromGraph(
  graph: Graph
): { generationType?: Exclude<GenerationType, 'txt2img'>; lineage?: ImageLineage } {
  const startNodeIds: string[] = [];

  for (const node of Object.values(graph)) {
    const normalizedClassType = node.class_type?.toLowerCase().replace(/[^a-z0-9]/g, '') || '';
    const is3DSaveNode = normalizedClassType.includes('save3d')
      || normalizedClassType.includes('saveglb')
      || normalizedClassType === 'metahubsavemodel';
    if (!is3DSaveNode) continue;

    const modelInput = node.inputs?.model_3d ?? node.inputs?.mesh ?? node.inputs?.model;
    const startNodeId = getConnectionNodeId(modelInput);
    if (startNodeId) startNodeIds.push(startNodeId);
  }

  if (startNodeIds.length === 0) return {};

  const queue = [...startNodeIds];
  const visited = new Set<string>();
  let queueIndex = 0;

  while (queueIndex < queue.length) {
    const nodeId = queue[queueIndex++]!;
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);

    const node = graph[nodeId];
    if (!node?.class_type || node.mode === 2 || node.mode === 4) continue;
    const normalizedClassType = node.class_type.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalizedClassType === 'loadimage') {
      const sourceImage = extractSourceReferenceFromNode(node);
      if (sourceImage) {
        return {
          generationType: 'image2model3d',
          lineage: {
            detection: 'inferred',
            sourceImage,
          },
        };
      }
    }

    for (const inputValue of Object.values(node.inputs || {})) {
      const upstreamNodeId = getConnectionNodeId(inputValue);
      if (upstreamNodeId && !visited.has(upstreamNodeId)) queue.push(upstreamNodeId);
    }
  }

  return {};
}

export function resolveModel3DLineageFromGraph(workflow: any, prompt: any) {
  return detectModel3DLineageFromGraph(createNodeMap(workflow, prompt));
}

function detectComfyLineageFromGraph(
  graph: Graph,
  terminalNode: ParserNode | null,
  denoise: number | null | undefined
): { generationType?: Exclude<GenerationType, 'txt2img'>; lineage?: ImageLineage } {
  if (!terminalNode) {
    return {};
  }

  const samplerNode = terminalNode.class_type?.toLowerCase().includes('sampler')
    ? terminalNode
    : null;
  if (!samplerNode) {
    return {};
  }

  const latentInput =
    samplerNode.inputs?.latent_image ??
    samplerNode.inputs?.latent ??
    samplerNode.inputs?.samples;
  const startNodeId = getConnectionNodeId(latentInput);
  if (!startNodeId) {
    return {};
  }

  const queue = [startNodeId];
  const visited = new Set<string>();
  let sourceReference: SourceImageReference | null = null;
  let hasLoadImage = false;
  let hasMaskInput = false;
  let hasInpaintMarkers = false;
  let hasOutpaintMarkers = false;
  let queueIndex = 0;

  while (queueIndex < queue.length) {
    const nodeId = queue[queueIndex++]!;
    if (visited.has(nodeId)) {
      continue;
    }
    visited.add(nodeId);

    const node = graph[nodeId];
    if (!node?.class_type) {
      continue;
    }

    const classType = node.class_type.toLowerCase();
    const normalizedClassType = classType.replace(/\s+/g, '');

    if (normalizedClassType === 'loadimage') {
      hasLoadImage = true;
      sourceReference ||= extractSourceReferenceFromNode(node);
    }

    if (normalizedClassType === 'loadimagemask') {
      hasMaskInput = true;
    }

    if (
      normalizedClassType.includes('outpaint') ||
      normalizedClassType.includes('padforoutpaint') ||
      normalizedClassType.includes('imagepadforoutpaint')
    ) {
      hasOutpaintMarkers = true;
    }

    if (
      normalizedClassType.includes('inpaint') ||
      normalizedClassType === 'setlatentnoisemask' ||
      normalizedClassType === 'vaeencodeforinpaint'
    ) {
      hasInpaintMarkers = true;
    }

    for (const inputValue of Object.values(node.inputs || {})) {
      const upstreamNodeId = getConnectionNodeId(inputValue);
      if (upstreamNodeId && !visited.has(upstreamNodeId)) {
        queue.push(upstreamNodeId);
      }
    }
  }

  if (!hasLoadImage && !hasMaskInput) {
    return {};
  }

  const generationType: Exclude<GenerationType, 'txt2img'> | undefined =
    hasOutpaintMarkers
      ? 'outpaint'
      : hasInpaintMarkers
        ? 'inpaint'
        : hasLoadImage
          ? 'img2img'
          : undefined;

  if (!generationType) {
    return {};
  }

  return {
    generationType,
    lineage: {
      detection: 'inferred',
      denoiseStrength: denoise ?? null,
      sourceImage: sourceReference ?? undefined,
    },
  };
}

/**
 * Constrói um mapa de nós simplificado a partir dos dados do workflow e do prompt.
 */
function createNodeMap(workflow: any, prompt: any): Graph {
    const graph: Graph = {};
    const promptNodes = prompt && typeof prompt === 'object' && !Array.isArray(prompt)
        ? prompt
        : {};
    const workflowNodes = Array.isArray(workflow?.nodes) ? workflow.nodes : [];

    // Add/overlay from prompt (execution data: class_type, inputs)
    // Optimization: use for...in instead of Object.entries to avoid intermediate array allocation
    // Impact: reduces O(N) memory allocation and GC overhead during workflow graph traversal
    for (const id in promptNodes) {
        const pNode = promptNodes[id];
        if (!pNode || typeof pNode !== 'object' || Array.isArray(pNode)) {
            continue;
        }
        graph[id] = {
            id,
            class_type: pNode.class_type,
            inputs: pNode.inputs && typeof pNode.inputs === 'object' && !Array.isArray(pNode.inputs)
                ? pNode.inputs
                : {},
            widgets_values: pNode.widgets_values,  // Keep undefined if not present
            mode: 0,
        };
    }

    // Overlay from workflow (UI data: widgets_values, mode, type if missing)
    for (const wNode of workflowNodes) {
        if (!wNode || typeof wNode !== 'object' || wNode.id === undefined || wNode.id === null) {
            continue;
        }
        const id = wNode.id.toString();
        if (graph[id]) {
            graph[id].widgets_values = wNode.widgets_values || [];
            graph[id].properties = wNode.properties;
            graph[id].mode = wNode.mode || 0;
            graph[id].class_type = graph[id].class_type || wNode.type;
        } else {
            graph[id] = {
                id,
                class_type: wNode.type,
                inputs: {},
                widgets_values: wNode.widgets_values || [],
                properties: wNode.properties,
                mode: wNode.mode || 0,
            };
        }

        // For grouped workflow nodes: DON'T apply parent widgets to children
        // The child nodes already have correct values in their "inputs" from the prompt data
        // Applying parent widgets would break the indices since parent widgets are concatenated
        // The fallback logic in extractValue will read from inputs when widgets_values is empty
    }

    // Overlay UI metadata from ComfyUI subgraph definitions onto prompt nodes.
    // Prompt APIs can reference internal subgraph nodes with ids like "98:17";
    // those nodes often carry execution inputs while the widget values only exist
    // in workflow.definitions.subgraphs.
    const subgraphs = workflow?.definitions?.subgraphs;
    if (subgraphs && workflowNodes.length > 0) {
        const subgraphEntries: Array<[string, any]> = Array.isArray(subgraphs)
            ? subgraphs.map((subgraph: any) => [String(subgraph?.id ?? subgraph?.name ?? subgraph?.type ?? ''), subgraph])
            : Object.entries(subgraphs).map(([id, subgraph]) => [String(id), subgraph]);

        const subgraphsById = new Map(
            subgraphEntries.filter(([id, subgraph]) => id && subgraph)
        );

        for (const parentNode of workflowNodes) {
            if (!parentNode || typeof parentNode !== 'object') {
                continue;
            }
            const parentId = parentNode.id?.toString();
            const parentType = String(parentNode.type ?? '');
            const parentMode = parentNode.mode ?? 0;
            const parentIsMuted = parentMode === 2 || parentMode === 4;
            const subgraph = subgraphsById.get(parentType);
            const childNodes = subgraph?.nodes;

            if (!parentId || !Array.isArray(childNodes)) {
                continue;
            }

            for (const childNode of childNodes) {
                if (childNode?.id === undefined || childNode?.id === null) {
                    continue;
                }

                const id = `${parentId}:${childNode.id}`;
                const existingNode = graph[id];
                if (!existingNode) {
                    continue;
                }

                graph[id] = {
                    id,
                    class_type: existingNode?.class_type || childNode.type,
                    inputs: existingNode?.inputs || {},
                    widgets_values: childNode.widgets_values || existingNode?.widgets_values || [],
                    mode: parentIsMuted ? parentMode : childNode.mode ?? existingNode?.mode ?? 0,
                };
            }
        }
    }

    // Workflow link rows contain a target slot. The actual input name lives on
    // the target node; retain execution inputs when both carriers provide it.
    if (Array.isArray(workflow?.links)) {
        const nodesById = new Map(workflowNodes.filter((node: any) => node?.id != null)
            .map((node: any) => [String(node.id), node]));
        for (const link of workflow.links) {
            if (!Array.isArray(link)) continue;
            const [, sourceId, sourceSlot, targetId, targetSlot, , legacyName] = link;
            if (sourceId == null || targetId == null) continue;
            const targetNode = graph[String(targetId)];
            const targetWorkflowNode = nodesById.get(String(targetId)) as { inputs?: { name: string }[] } | undefined;
            const inputName = targetWorkflowNode?.inputs?.[targetSlot]?.name ?? legacyName;
            if (targetNode && typeof inputName === 'string' && !(inputName in targetNode.inputs)) {
                targetNode.inputs[inputName] = [String(sourceId), sourceSlot];
            }
        }
    }

    return graph;
}

/**
 * Encontra o nó terminal do grafo, que serve como ponto de partida para a travessia.
 * Prioriza nós de geração (KSampler) sobre pós-processamento (UltimateSDUpscale).
 * Ignora nós silenciados (muted).
 */
function findTerminalNode(graph: Graph): ParserNode | null {
    const videoOutput = Object.values(graph).find(node => node.mode !== 2 && node.mode !== 4
        && (node.class_type === 'SaveVideo' || node.class_type === 'SaveWEBM')
        && getConnectionNodeId(node.inputs.video ?? node.inputs.images) !== null);
    if (videoOutput) {
        // The execution graph can contain unrelated samplers and SaveImage previews.
        const outputId = getConnectionNodeId(videoOutput.inputs.video ?? videoOutput.inputs.images);
        const source = outputId === null ? undefined : graph[outputId];
        const sourceDefinition = source && NodeRegistry[source.class_type];
        if (source && sourceDefinition?.category === 'IO' && sourceDefinition.roles.includes('SOURCE')
            && sourceDefinition.param_mapping?.prompt) return source;
        const imageId = source?.class_type === 'CreateVideo' ? getConnectionNodeId(source.inputs.images) : null;
        const startNode = (imageId !== null && graph[imageId]) || videoOutput;
        for (const id of collectActiveNodeIds({ startNode, graph })) {
            const node = graph[id];
            if (node.class_type?.includes('Sampler') && NodeRegistry[node.class_type]?.roles.includes('SINK')) return node;
        }
        return videoOutput;
    }

    let terminalNode: ParserNode | null = null;
    let kSamplerNode: ParserNode | null = null;
    let fallbackSamplerNode: ParserNode | null = null;

    for (const nodeId in graph) {
        const node = graph[nodeId];

        // Skip nodes without class_type or muted nodes (mode 2 or 4)
        if (!node.class_type || node.mode === 2 || node.mode === 4) {
            continue;
        }

        const nodeDef = NodeRegistry[node.class_type];

        if (nodeDef?.roles.includes('SINK')) {
            // Prioritize KSampler variants and workflow sampler nodes (main generation nodes)
            if (node.class_type.includes('KSampler') || node.class_type.includes('Sampler')) {
                // Canvas copies with widget values only must not replace a connected sampler.
                const hasConnectedInput = Object.values(node.inputs || {}).some(value => {
                    const sourceId = getConnectionNodeId(value);
                    return sourceId !== null && !!graph[sourceId];
                });
                if (!hasConnectedInput) {
                    // Incomplete/workflow-only exports can still provide widget parameters.
                    fallbackSamplerNode = node;
                    continue;
                }
                kSamplerNode = node;
            } else if (!terminalNode) {
                terminalNode = node;
            }
        }
    }

    // Return KSampler if found, otherwise return any SINK node
    const result = kSamplerNode || fallbackSamplerNode || terminalNode;
    return result;
}/**
 * Ponto de entrada principal. Resolve todos os parâmetros de metadados de um grafo.
 */
export function resolvePromptFromGraph(workflow: any, prompt: any): Record<string, any> {
  const telemetry = {
    detection_method: 'standard',
    unknown_nodes_count: 0,
    warnings: [] as string[],
  };
  
  const graph = createNodeMap(workflow, prompt);
  
  // Count unknown nodes for telemetry
  for (const nodeId in graph) {
    const node = graph[nodeId];
    if (!node.class_type) continue; // Skip nodes without class_type
    if (!NodeRegistry[node.class_type]) {
      telemetry.unknown_nodes_count++;
      telemetry.warnings.push(`Unknown node type: ${node.class_type}`);
    }
  }
  
  const terminalNode = findTerminalNode(graph);

  // Check if terminal node was found
  if (!terminalNode) {
    telemetry.warnings.push('No terminal node found');
    return { _telemetry: telemetry };
  }

  // Note: width/height are NOT extracted from workflow, they're read from actual image dimensions
  const results = resolveAll({
    startNode: terminalNode,
    graph: graph,
    params: ['prompt', 'negativePrompt', 'seed', 'steps', 'cfg', 'model', 'sampler_name', 'scheduler', 'lora', 'vae', 'denoise']
  });

  // Post-processing: deduplicate arrays BEFORE cleaning prompts
  if (results.lora && Array.isArray(results.lora)) {
    // Remove duplicates while preserving order of first appearance
    results.lora = Array.from(new Set(results.lora));
  }

  // Fix duplicated prompts - check if prompt contains repeated segments
  if (results.prompt && typeof results.prompt === 'string') {
    const trimmedPrompt = results.prompt.trim();
    
    // Split by common delimiters (comma, comma+space, double space)
    const segments = trimmedPrompt.split(/,\s*|,|  +/).filter(s => s.trim());
    
    // Remove duplicate segments while preserving order
    const uniqueSegments = Array.from(new Set(segments));
    
    // If we removed duplicates, reconstruct the prompt
    if (uniqueSegments.length < segments.length) {
      results.prompt = uniqueSegments.join(', ');
    }
    
    // Additional check: if the entire prompt is literally repeated (e.g., "abc abc")
    const words = trimmedPrompt.split(/\s+/);
    const half = Math.floor(words.length / 2);
    if (words.length >= 4 && words.length % 2 === 0) {
      const firstHalf = words.slice(0, half).join(' ');
      const secondHalf = words.slice(half).join(' ');
      if (firstHalf === secondHalf && firstHalf.length > 0) {
        results.prompt = firstHalf;
      }
    }
  }

  if (results.prompt && typeof results.prompt === 'string') {
    results.prompt = normalizePromptWhitespace(results.prompt);
  }

  if (results.negativePrompt && typeof results.negativePrompt === 'string') {
    results.negativePrompt = normalizePromptWhitespace(results.negativePrompt);
  }

  // Phase 2: Advanced extraction using terminal node
  const advancedSeed = extractAdvancedSeed(terminalNode, graph);
  if (advancedSeed.seed !== null && !(Array.isArray(terminalNode?.inputs.seed) && typeof results.seed === 'number')) {
    results.seed = advancedSeed.seed;
    if (advancedSeed.approximateSeed) {
      results.approximateSeed = true;
      telemetry.warnings.push('Seed is approximate (derived from derived_seed or random_seed)');
    }
  }
  
  const advancedModel = extractAdvancedModel(terminalNode, graph);
  if (advancedModel) {
    results.model = advancedModel;
  }
  
  // Extract modifiers (ControlNet, LoRA, VAE)
  const activeNodeIds = collectActiveNodeIds({ startNode: terminalNode, graph });
  const modifiers = extractAdvancedModifiers(graph, activeNodeIds);
  if (modifiers.controlnets.length > 0) {
    results.controlnets = modifiers.controlnets;
  }
  if (modifiers.loras.length > 0) {
    const resolvedLoras = Array.isArray(results.lora) ? results.lora : [];
    const resolvedLoraNames = new Set(resolvedLoras.map((name: unknown) => String(name)));
    // resolveAll follows executed routing. Keep the graph-wide modifier scan only
    // as a fallback for legacy nodes that the traversal engine cannot resolve.
    const activeModifiers = resolvedLoraNames.size > 0
      ? modifiers.loras.filter((lora) => resolvedLoraNames.has(String(lora.name)))
      : modifiers.loras;

    results.loras = activeModifiers;
    results.lora = resolvedLoraNames.size > 0
      ? Array.from(resolvedLoraNames)
      : activeModifiers.map((lora) => lora.name);
  }
  if (modifiers.vaes.length > 0) {
    results.vaes = modifiers.vaes;
  }
  
  // Extract edit history
  const editHistory = extractEditHistory(graph);
  if (editHistory.length > 0) {
    results.editHistory = editHistory;
  }
  
  // Extract ComfyUI version
  const comfyVersion = extractComfyVersion(workflow, prompt);
  if (comfyVersion) {
    results.comfyui_version = comfyVersion;
  }

  const comfyLineage = detectComfyLineageFromGraph(graph, terminalNode, results.denoise);
  if (comfyLineage.generationType) {
    results.generationType = comfyLineage.generationType;
    results.lineage = comfyLineage.lineage;
  }

  results.generator = 'ComfyUI';

  return { ...results, _telemetry: telemetry };
}

/**
 * Resolve structured workflow facts for ComfyUI graphs.
 * Uses the same graph construction as resolvePromptFromGraph.
 */
export function resolveWorkflowFactsFromGraph(
  workflow: any,
  prompt: any
): WorkflowFacts | null {
  try {
    let parsedWorkflow = workflow;
    let parsedPrompt = prompt;

    if (typeof parsedWorkflow === 'string') {
      parsedWorkflow = JSON.parse(parsedWorkflow);
    }
    if (typeof parsedPrompt === 'string') {
      parsedPrompt = JSON.parse(parsedPrompt);
    }

    if (!parsedWorkflow && !parsedPrompt) {
      return null;
    }

    const graph = createNodeMap(parsedWorkflow, parsedPrompt);
    const terminalNode = findTerminalNode(graph);
    if (!terminalNode) {
      return null;
    }

    return resolveFacts({ startNode: terminalNode, graph });
  } catch (error) {
    console.warn('[ComfyUI Parser] Failed to resolve workflow facts:', error);
    return null;
  }
}

/**
 * Extract metadata from MetaHub Save Node chunk (imagemetahub_data)
 * This chunk contains pre-extracted metadata, eliminating the need for graph traversal
 */
function resolveEmbeddedPrompt(
  stored: unknown,
  recovered: unknown,
  param: 'prompt' | 'negativePrompt',
  graph: Graph | null,
): string {
  const fallback = firstNonBlankString(recovered) || '';
  const prompt = firstNonBlankString(stored);
  if (!prompt) return fallback;
  if (!fallback || prompt === fallback || !graph) return prompt;
  const startNode = findTerminalNode(graph);
  if (!startNode) return prompt;
  const promptInstructions = new Set<string>();
  resolve({ startNode, graph, param, promptInstructions });
  return promptInstructions.has(prompt.trim()) ? fallback : prompt;
}

function extractFromMetaHubChunk(rawData: any): Record<string, any> | null {
  try {
    // Check if rawData is an object with imagemetahub_data field
    if (typeof rawData === 'object' && rawData !== null && rawData.imagemetahub_data) {
      const metahubData = rawData.imagemetahub_data;

      // Support both the native MetaHub Save Node payload and Image MetaHub's
      // normalized export payload written during Save As / strip workflows.
      if (metahubData.generator === 'ComfyUI' || metahubData.generator === 'Image MetaHub') {
        // Extract tags from imh_pro.user_tags (comma-separated string)
        const userTags = metahubData.imh_pro?.user_tags
          ? metahubData.imh_pro.user_tags.split(',').map((tag: string) => tag.trim()).filter((tag: string) => tag)
          : [];

        // Extract notes from imh_pro.notes
        const userNotes = metahubData.imh_pro?.notes || '';

        const explicitGenerationType = typeof metahubData.generation_type === 'string'
          ? metahubData.generation_type as Exclude<GenerationType, 'txt2img'>
          : undefined;
        const explicitParentImage = metahubData.parent_image && typeof metahubData.parent_image === 'object'
          ? metahubData.parent_image as SourceImageReference
          : undefined;
        const explicitSourceImage = metahubData.source_image && typeof metahubData.source_image === 'object'
          ? metahubData.source_image as SourceImageReference
          : undefined;
        const hasExplicitLineage = Boolean(explicitGenerationType && (explicitParentImage || explicitSourceImage));
        const workflowGraph = metahubData.workflow && typeof metahubData.workflow === 'object'
          ? metahubData.workflow
          : undefined;
        const promptGraph = metahubData.prompt_api && typeof metahubData.prompt_api === 'object'
          ? metahubData.prompt_api
          : metahubData.prompt && typeof metahubData.prompt === 'object'
            ? metahubData.prompt
            : undefined;
        const graph = workflowGraph || promptGraph
          ? createNodeMap(workflowGraph, promptGraph)
          : null;
        const graphMetadata = graph
          ? resolvePromptFromGraph(workflowGraph, promptGraph)
          : {};
        const hasLegacyKrea2FalsePrompt = isLegacyKrea2FalsePromptPayload(metahubData);
        const recoveredKrea2Prompt = hasLegacyKrea2FalsePrompt
          ? firstNonBlankString(graphMetadata.prompt)
          : undefined;
        const inferredLineage = !hasExplicitLineage && graph
          ? metahubData.media_type === 'model3d'
            ? detectModel3DLineageFromGraph(graph)
            : detectComfyLineageFromGraph(graph, findTerminalNode(graph), metahubData.denoise)
          : {};
        const generationType = explicitGenerationType || inferredLineage.generationType;
        const lineage = generationType
          ? {
              detection: explicitGenerationType ? 'explicit' : (inferredLineage.lineage?.detection || 'inferred'),
              denoiseStrength: metahubData.denoise ?? inferredLineage.lineage?.denoiseStrength ?? null,
              maskBlur: metahubData.mask_blur ?? inferredLineage.lineage?.maskBlur ?? null,
              maskedContent: metahubData.masked_content ?? inferredLineage.lineage?.maskedContent ?? null,
              resizeMode: metahubData.resize_mode ?? inferredLineage.lineage?.resizeMode ?? null,
              sourceImage: explicitParentImage || explicitSourceImage || inferredLineage.lineage?.sourceImage,
              workflowSourceImage: explicitParentImage && explicitSourceImage
                ? explicitSourceImage
                : undefined,
            }
          : undefined;
        const seedSource = metahubData.metadata_sources?.seed;
        const seedIsExplicit = seedSource === 'detected' || seedSource === 'manual_override' || metahubData.metadata_status === 'complete';
        const seed = firstNonNullish(
          metahubData.seed === 0 && !seedIsExplicit && graphMetadata.seed !== undefined ? graphMetadata.seed : metahubData.seed,
          graphMetadata.seed
        );

        const embeddedLoras = Array.isArray(metahubData.loras)
          ? metahubData.loras.filter((lora: any) =>
              typeof lora === 'string'
              || (lora && typeof lora === 'object' && typeof lora.name === 'string' && lora.name.trim())
            )
          : [];

        // Map MetaHub chunk fields to expected format
        return {
          prompt: hasLegacyKrea2FalsePrompt
            ? recoveredKrea2Prompt ?? ''
            : resolveEmbeddedPrompt(metahubData.prompt, graphMetadata.prompt, 'prompt',
              metahubData.metadata_sources?.prompt === 'manual_override' ? null : graph),
          negativePrompt: resolveEmbeddedPrompt(metahubData.negativePrompt, graphMetadata.negativePrompt, 'negativePrompt',
            metahubData.metadata_sources?.negativePrompt === 'manual_override' ? null : graph),
          seed,
          steps: firstNonNullish(metahubData.steps, graphMetadata.steps),
          cfg: firstNonNullish(metahubData.cfg, graphMetadata.cfg),
          sampler_name: firstNonBlankString(metahubData.sampler_name, graphMetadata.sampler_name) || '',
          scheduler: firstNonBlankString(metahubData.scheduler, graphMetadata.scheduler) || '',
          model: firstNonBlankString(metahubData.model, graphMetadata.model) || '',
          model_hash: metahubData.model_hash,
          vae: firstNonBlankString(metahubData.vae, graphMetadata.vae) || '',
          denoise: firstNonNullish(metahubData.denoise, graphMetadata.denoise),
          width: metahubData.width,
          height: metahubData.height,
          loras: embeddedLoras.length > 0 ? embeddedLoras : (graphMetadata.loras || []),
          lora: embeddedLoras.length > 0
            ? embeddedLoras.map((l: any) => typeof l === 'string' ? l : l.name)
            : graphMetadata.lora || [], // Backward compatibility
          tags: userTags,
          notes: userNotes,
          generator: metahubData.generator === 'ComfyUI' ? 'ComfyUI' : 'Image MetaHub',
          generationType,
          lineage,
          _detection_method: 'metahub_chunk',
          _metahub_pro: metahubData.imh_pro || null,
          imh_attribution: metahubData.imh_attribution || null,
          _analytics: metahubData.analytics || null,
          _metadata_status: metahubData.metadata_status || null,
          _metadata_sources: metahubData.metadata_sources || null,
        };
      }
    }

    // Try parsing from string if rawData is a JSON string containing imagemetahub_data
    if (typeof rawData === 'string') {
      try {
        const parsed = JSON.parse(rawData);
        if (parsed.imagemetahub_data) {
          return extractFromMetaHubChunk(parsed);
        }
      } catch {
        // Not a JSON string, continue
      }
    }
  } catch (error) {
    console.warn('[ComfyUI Parser] Failed to extract from MetaHub chunk:', error);
  }

  return null;
}

/**
 * Enhanced parsing with aggressive payload detection and decompression
 * This is the new entry point that should be used for robust ComfyUI parsing
 *
 * Priority:
 * 1. MetaHub Save Node chunk (imagemetahub_data) - fastest, no graph traversal needed
 * 2. Graph traversal (workflow + prompt) - fallback for standard ComfyUI exports
 * 3. Regex extraction - last resort for corrupted/partial data
 */
export async function parseComfyUIMetadataEnhanced(rawData: any): Promise<Record<string, any>> {
  const telemetry = {
    detection_method: 'unknown',
    warnings: [] as string[],
  };

  try {
    // PRIORITY 1: Try MetaHub Save Node chunk first (fastest path)
    const metahubData = extractFromMetaHubChunk(rawData);
    if (metahubData) {
      telemetry.detection_method = 'metahub_chunk';
      return { ...metahubData, _parse_telemetry: telemetry };
    }

    // PRIORITY 2: If already an object, try to parse it directly via graph traversal
    if (typeof rawData === 'object' && rawData !== null) {
      const workflow = rawData.workflow;
      const prompt = rawData.prompt;
      return resolvePromptFromGraph(workflow, prompt);
    }

    // If string, try aggressive payload detection
    if (typeof rawData === 'string') {
      const parseResult = await tryParseComfyPayload(rawData);
      
      if (parseResult) {
        telemetry.detection_method = parseResult.detectionMethod;
        telemetry.warnings = parseResult.warnings;
        
        const data = parseResult.data;
        const workflow = data.workflow;
        const prompt = data.prompt;
        
        const results = resolvePromptFromGraph(workflow, prompt);
        return { ...results, _parse_telemetry: telemetry };
      }
    }

    // Fallback: try regex extraction if all else fails
    const textData = typeof rawData === 'string' ? rawData : JSON.stringify(rawData);
    const regexParams = extractParamsWithRegex(textData);
    
    if (Object.keys(regexParams).length > 1) {
      telemetry.detection_method = 'regex_only';
      return { ...regexParams, _parse_telemetry: telemetry };
    }

  } catch (error) {
    telemetry.warnings.push(`Parse error: ${error}`);
    console.error('[ComfyUI Parser Enhanced] Error:', error);
  }

  return { _parse_telemetry: telemetry };
}

