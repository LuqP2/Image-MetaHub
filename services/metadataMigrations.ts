import type { IndexedImage } from '../types';
import { isVideoFileName } from '../utils/mediaTypes.js';
import { PARSER_VERSION } from '../utils/parserVersion.js';
import { extractWorkflowNodeTypes } from './comfyUIWorkflowNodes';

type RecordData = Record<string, unknown>;
type Selection = 'candidate' | 'outside-scope' | 'insufficient-evidence';

export interface MetadataMigration {
  revision: number;
  select: (image: IndexedImage) => Selection;
}

let foregroundReparses = 0;

export function beginForegroundMetadataReparse() {
  foregroundReparses++;
  return () => { foregroundReparses--; };
}

export function isForegroundMetadataReparseActive() {
  return foregroundReparses > 0;
}

function asRecord(value: unknown): RecordData | undefined {
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return undefined; }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RecordData : undefined;
}

const changedVideoNodes = new Set([
  'SaveVideo', 'SaveWEBM', 'CreateVideo', 'HappyWanImageToVideoApi', 'ByteDance2ReferenceNodeV2',
  'ByteDance2FirstLastFrameNode', 'MinimaxHailuo03FirstLastFrameNode', 'LTXVConditioning',
  'LTXVDualCFGGuider', 'MiniMaxH3ImageToVideo',
].map(name => name.toLowerCase()));

function hasAffectedWorkflowLink(workflow: RecordData | undefined, execution: RecordData | undefined): boolean {
  if (!Array.isArray(workflow?.nodes) || !Array.isArray(workflow.links)) return false;
  const nodes = new Map(workflow.nodes.flatMap(value => {
    const node = asRecord(value);
    return node?.id == null ? [] : [[String(node.id), node] as const];
  }));
  return workflow.links.some(link => {
    if (!Array.isArray(link) || link[1] == null || link[3] == null) return false;
    const target = nodes.get(String(link[3]));
    const input = Array.isArray(target?.inputs) && asRecord(target.inputs[link[4]]);
    const inputName = input && input.name;
    const executionInputs = asRecord(asRecord(execution?.[String(link[3])])?.inputs);
    return typeof inputName === 'string' && inputName !== link[6] && !(inputName in (executionInputs ?? {}));
  });
}

function selectRevision18(image: IndexedImage): Selection {
  const raw = asRecord(image.metadata);
  const normalized = asRecord(raw?.normalizedMetadata);
  const embedded = asRecord(raw?.imagemetahub_data);
  const videoPayload = asRecord(raw?.videometahub_data);
  const rawKeys = Array.isArray(raw?._rawMetadataKeys) ? raw._rawMetadataKeys : [];
  const workflow = asRecord(raw?.workflow) ?? asRecord(embedded?.workflow) ?? asRecord(videoPayload?.workflow);
  const execution = asRecord(raw?.prompt) ?? asRecord(embedded?.prompt_api) ?? asRecord(embedded?.prompt)
    ?? asRecord(videoPayload?.prompt_api) ?? asRecord(videoPayload?.prompt);
  const nodes = new Set([...(image.workflowNodes ?? []), ...extractWorkflowNodeTypes({ workflow, prompt: execution })]
    .map(name => name.toLowerCase()));
  const hasGraph = nodes.size > 0;
  const sources = asRecord(embedded?.metadata_sources);
  const hasAutomaticPrompt = sources?.prompt !== 'manual_override' || sources?.negativePrompt !== 'manual_override';

  if ([...nodes].some(name => changedVideoNodes.has(name)) || hasAffectedWorkflowLink(workflow, execution)) return 'candidate';
  if (hasAutomaticPrompt && (nodes.has('textgeneratev2') || nodes.has('textgenerateltx2prompt')
    || (hasGraph && String(embedded?.generator ?? '').toLowerCase() === 'comfyui'))) return 'candidate';

  if (isVideoFileName(image.name, image.fileType)) {
    const video = asRecord(normalized?.video ?? raw?.video);
    const dimensionDiffers = (key: 'width' | 'height') => {
      const actual = video?.[key];
      return typeof actual === 'number' && actual > 0 && actual !== normalized?.[key];
    };
    if (normalized && (dimensionDiffers('width') || dimensionDiffers('height'))) return 'candidate';
    const knownMetaHubVideo = Boolean(videoPayload) || rawKeys.includes('videometahub_data');
    if ((hasGraph || knownMetaHubVideo) && !image.prompt?.trim()) return 'candidate';
    if (hasGraph && knownMetaHubVideo && !image.negativePrompt?.trim()) return 'candidate';
    return 'insufficient-evidence';
  }
  return raw?._rawMetadataCompacted && !hasGraph ? 'insufficient-evidence' : 'outside-scope';
}

export const metadataMigrations: readonly MetadataMigration[] = [
  { revision: 18, select: selectRevision18 },
];

export function getMetadataMigrationTarget(
  image: IndexedImage,
  migrations: readonly MetadataMigration[] = metadataMigrations,
  parserRevision = PARSER_VERSION,
): number {
  if (image.enrichmentState === 'catalog') return 0;
  const parsedRevision = image.metadataParserRevision ?? 0;
  return migrations.reduce((target, migration) => (
    migration.revision > parsedRevision && migration.revision <= parserRevision
      && migration.select(image) === 'candidate' ? Math.max(target, migration.revision) : target
  ), 0);
}
