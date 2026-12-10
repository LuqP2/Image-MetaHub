import { normalizeSetExpression, normalizeQueryCriteria, normalizeGroupConstraints, normalizeQueryLayout, validateQueryGraph, mapSetExpression } from './queryDocument.mjs';
export class BoardError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'BoardError';
    this.code = code;
  }
}

const fail = (message) => { throw new BoardError('BOARD_INVALID_DOCUMENT', message); };
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const string = (value, label, nonempty = false) => {
  if (typeof value !== 'string' || (nonempty && !value.trim())) fail(`${label} must be a ${nonempty ? 'non-empty ' : ''}string.`);
  return value;
};
const number = (value, label, minimum = -Infinity) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum) fail(`${label} is invalid.`);
  return value;
};
const integer = (value, label) => {
  number(value, label, 0);
  if (!Number.isSafeInteger(value)) fail(`${label} must be a non-negative safe integer.`);
  return value;
};
export const isBoardId = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export function validateBoardId(value) {
  if (!isBoardId(value)) fail('Board ID must be a UUID.');
  return value;
}
const color = (value) => {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) fail('Color must be a six-digit hex color.');
  return value;
};
const side = (value) => {
  if (!['top', 'right', 'bottom', 'left'].includes(value)) fail('Invalid connection side.');
  return value;
};
function normalizeThumbnailCamera(value) {
  const vector = (items, label) => {
    if (!Array.isArray(items) || items.length !== 3) fail(`Invalid camera ${label}.`);
    return Array.from(items, item => number(item, label));
  };
  if (!record(value) || !['perspective', 'orthographic'].includes(value.projection)) fail('Invalid camera projection.');
  const position = vector(value.position, 'position');
  const target = vector(value.target, 'target');
  const up = vector(value.up, 'up');
  const zoom = number(value.zoom, 'Camera zoom', Number.MIN_VALUE);
  const fov = number(value.fov, 'Camera field of view', Number.MIN_VALUE);
  if (fov >= 180 || up.every(component => component === 0) || position.every((component, index) => component === target[index])) fail('Invalid camera view.');
  return { projection: value.projection, position, target, up, zoom, fov };
}
const metadataFields = new Set(['model', 'loras', 'seed', 'dimensions', 'generator', 'rating', 'prompt']);

export function normalizeBoardLocator(value) {
  if (!record(value)) fail('Asset locator is required.');
  if (value.directoryPath !== null && typeof value.directoryPath !== 'string') fail('Invalid directory path.');
  const relativePath = string(value.relativePath, 'Relative path', true).replace(/\\/g, '/');
  if (/^(?:\/|[a-z]:)/i.test(relativePath) || relativePath.split('/').some(part => part === '..')) fail('Asset path must stay relative to its directory.');
  return {
    imageId: string(value.imageId, 'Image ID', true),
    directoryPath: value.directoryPath,
    relativePath,
  };
}

function normalizeStable(value) {
  const result = {};
  for (const key of ['assetId', 'revisionId', 'locationId', 'rootId']) result[key] = validateBoardId(value[key]);
  return result;
}

function normalizeReference(value) {
  if (!record(value) || !['stable', 'path', 'external'].includes(value.kind)) fail('Invalid asset reference.');
  if (value.kind === 'external' && (typeof value.locator?.directoryPath !== 'string' || !/^(?:\/|[a-z]:[\\/])/i.test(value.locator.directoryPath))) fail('External files require an absolute directory.');
  if (value.appliedRemapIds !== undefined && (!Array.isArray(value.appliedRemapIds) || value.appliedRemapIds.some(id => typeof id !== 'string' || !id.trim()))) fail('Invalid applied remap IDs.');
  return {
    kind: value.kind,
    ...(value.kind === 'stable' ? normalizeStable(value) : {}),
    locator: normalizeBoardLocator(value.locator),
    appliedRemapIds: [...new Set(value.appliedRemapIds ?? [])],
  };
}

// Reconstruct explicitly: imported runtime data, handles and unknown fields never reach disk.
export function normalizeBoardDocument(input) {
  if (!record(input)) fail('Board document is required.');
  if (![1, 2, 3, 4, 5, 6].includes(input.schemaVersion)) throw new BoardError('BOARD_UNSUPPORTED_VERSION', 'Unsupported board version.');
  if (!Array.isArray(input.objects) || !Array.isArray(input.connections)) fail('Objects and connections must be arrays.');
  if (!record(input.viewport)) fail('Viewport is required.');
  const ids = new Set();
  const claim = (id) => {
    string(id, 'Object/connection ID', true);
    if (ids.has(id)) fail('Duplicate object or connection ID.');
    ids.add(id);
    return id;
  };
  const queryBudget = { count: 0 };
  const objects = input.objects.map(value => {
    if (!record(value) || !['asset', 'text', 'frame', 'smart-frame', 'sticky', 'shape', 'link', 'stack', 'prompt'].includes(value.type)) fail('Invalid board object.');
    if (['sticky', 'shape', 'link'].includes(value.type) && input.schemaVersion < 3) fail('New objects require schema v3.');
    const base = {
      id: claim(value.id), type: value.type,
      x: number(value.x, 'X'), y: number(value.y, 'Y'),
      width: number(value.width, 'Width', Number.MIN_VALUE),
      height: number(value.height, 'Height', Number.MIN_VALUE),
      zIndex: number(value.zIndex, 'Z index'),
      frameId: value.frameId === null ? null : string(value.frameId, 'Frame ID', true),
    };
    if (value.type === 'prompt') {
      if (input.schemaVersion < 5) fail('Prompt cards require schema v5.');
      let origin;
      if (value.origin !== undefined) {
        if (!record(value.origin)) fail('Invalid prompt origin.');
        if (value.origin.kind === 'library') origin = { kind: 'library', id: string(value.origin.id, 'Prompt ID', true), revision: integer(value.origin.revision, 'Prompt revision') };
        else if (value.origin.kind === 'image') origin = { kind: 'image', reference: normalizeReference(value.origin.reference) };
        else fail('Invalid prompt origin.');
      }
      return { ...base, title: string(value.title, 'Prompt title'), positivePrompt: string(value.positivePrompt, 'Positive prompt'), negativePrompt: string(value.negativePrompt, 'Negative prompt'), ...(origin ? { origin } : {}) };
    }
    if (value.type === 'stack') {
      if (input.schemaVersion < 4) fail('Stacks require schema v4.');
      if (!Array.isArray(value.memberIds) || value.memberIds.length < 2 || value.memberIds.some(id => typeof id !== 'string') || new Set(value.memberIds).size !== value.memberIds.length) fail('Invalid stack members.');
      return { ...base, memberIds: [...value.memberIds], coverId: string(value.coverId, 'Stack cover', true) };
    }
    if (value.type === 'smart-frame') {
      if (input.schemaVersion === 1 || base.frameId !== null) fail('Smart Frames require schema v2 and cannot be nested.');
      return { ...base, title: string(value.title, 'Smart Frame title'), color: color(value.color),
        source: normalizeSetExpression(value.source, normalizeReference, queryBudget),
        criteria: normalizeQueryCriteria(value.criteria), groupConstraints: normalizeGroupConstraints(value.groupConstraints),
        layout: normalizeQueryLayout(value.layout) };
    }
    if (value.type === 'frame') {
      if (base.frameId !== null) fail('Nested frames are not supported.');
      return { ...base, title: string(value.title, 'Frame title'), color: color(value.color) };
    }
    if (value.type === 'link') {
      let url;
      try { url = new URL(value.url); } catch { fail('Invalid link URL.'); }
      if (!['http:', 'https:'].includes(url.protocol)) fail('Link must use HTTP or HTTPS.');
      let preview;
      if (value.preview !== undefined) {
        if (!record(value.preview)) fail('Invalid link preview.');
        const title = string(value.preview.title, 'Preview title');
        const imageData = value.preview.imageData;
        if (title.length > 1000 || (imageData !== undefined && (typeof imageData !== 'string' || !/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$/i.test(imageData) || imageData.length > 4 * 1024 * 1024))) fail('Invalid preview image or title.');
        preview = { title, ...(imageData ? { imageData } : {}) };
      }
      return { ...base, title: string(value.title, 'Link title'), url: url.href, color: color(value.color), ...(preview ? { preview } : {}) };
    }
    if (['text', 'sticky', 'shape'].includes(value.type)) {
      const text = { ...base, text: string(value.text, 'Text'), fontSize: number(value.fontSize, 'Font size', 1), color: color(value.color) };
      if (value.type === 'text' || value.type === 'shape') {
        if (value.fontFamily !== undefined) {
          const family = string(value.fontFamily, 'Font family', true);
          if (family.length > 200 || Array.from(family).some(character => character.charCodeAt(0) < 32)) fail('Invalid font family.');
          text.fontFamily = family;
        }
        if (value.backgroundColor !== undefined) text.backgroundColor = value.backgroundColor === null ? null : color(value.backgroundColor);
        if (value.textAlign !== undefined) {
          if (!['left', 'center', 'right'].includes(value.textAlign)) fail('Invalid text alignment.');
          text.textAlign = value.textAlign;
        }
        if (value.backgroundRoundness !== undefined) {
          const roundness = number(value.backgroundRoundness, 'Background roundness', 0);
          if (roundness > 100) fail('Background roundness must not exceed 100.');
          text.backgroundRoundness = roundness;
        }
      }
      if (value.type !== 'shape') return text;
      if (!['rectangle', 'ellipse', 'diamond', 'callout', 'arrow'].includes(value.shape)) fail('Invalid shape.');
      if (![1, 2, 4].includes(value.borderWidth)) fail('Invalid border width.');
      if (value.textColor !== undefined) text.textColor = color(value.textColor);
      if (value.cornerRadius !== undefined) {
        const radius = number(value.cornerRadius, 'Rectangle corner radius', 0);
        if (radius > 24) fail('Rectangle corner radius must not exceed 24.');
        text.cornerRadius = radius;
      }
      if (value.shape === 'arrow' && value.arrowDirection !== undefined) {
        if (!['right', 'down', 'left', 'up'].includes(value.arrowDirection)) fail('Invalid arrow direction.');
        text.arrowDirection = value.arrowDirection;
      }
      if (value.shape === 'arrow' && value.arrowRotation !== undefined) {
        const angle = number(value.arrowRotation, 'Arrow rotation');
        text.arrowRotation = ((angle % 360) + 360) % 360;
      }
      if (value.shape === 'callout' && value.calloutTail !== undefined) {
        const tail = value.calloutTail;
        if (!record(tail)) fail('Invalid callout pointer.');
        const offset = number(tail.offset, 'Callout pointer offset', 0);
        if (offset > 100) fail('Invalid callout pointer offset.');
        text.calloutTail = { side: side(tail.side), offset, tipX: number(tail.tipX, 'Callout pointer X'), tipY: number(tail.tipY, 'Callout pointer Y') };
      }
      return { ...text, shape: value.shape, borderColor: color(value.borderColor), borderWidth: value.borderWidth };
    }
    if (!['image', 'video', 'audio', 'model3d'].includes(value.mediaType)) fail('Invalid media type.');
    if (!Array.isArray(value.visibleFields) || value.visibleFields.some(field => !metadataFields.has(field))) fail('Invalid visible metadata fields.');
    return { ...base, reference: normalizeReference(value.reference), name: string(value.name, 'Asset name'), ...(value.label === undefined ? {} : { label: string(value.label, 'Asset label') }), mediaType: value.mediaType, visibleFields: [...new Set(value.visibleFields)],
      ...(value.mediaType === 'model3d' && value.thumbnailCamera !== undefined ? { thumbnailCamera: normalizeThumbnailCamera(value.thumbnailCamera) } : {}) };
  });
  const byId = new Map(objects.map(object => [object.id, object]));
  for (const object of objects) {
    if (object.frameId !== null && byId.get(object.frameId)?.type !== 'frame') fail('Frame reference does not point to a frame.');
  }
  const claimedMembers = new Set();
  for (const stack of objects.filter(object => object.type === 'stack')) {
    if (!stack.memberIds.includes(stack.coverId)) fail('Stack cover must be a member.');
    for (const id of stack.memberIds) {
      const member = byId.get(id);
      if (!member || member.type !== 'asset' || member.mediaType !== 'image' || member.frameId !== stack.frameId || claimedMembers.has(id)) fail('Invalid or shared stack member.');
      claimedMembers.add(id);
    }
  }
  validateQueryGraph(objects);
  const connections = input.connections.map(value => {
    if (!record(value) || value.type !== 'manual') fail('Invalid connection.');
    if (value.width !== undefined && (number(value.width, 'Connection width', 0.5) > 12)) fail('Connection width is too large.');
    if (value.lineStyle !== undefined && !['solid', 'dashed'].includes(value.lineStyle)) fail('Invalid connection line style.');
    if (value.routing !== undefined && !['curved', 'orthogonal'].includes(value.routing)) fail('Invalid connection routing.');
    if (value.anchoring !== undefined && !['manual', 'automatic'].includes(value.anchoring)) fail('Invalid connection anchoring.');
    if (value.labelFontSize !== undefined && number(value.labelFontSize, 'Label font size', 8) > 72) fail('Label font size is too large.');
    if (value.labelOffset !== undefined && !record(value.labelOffset)) fail('Invalid label offset.');
    if (!byId.has(value.sourceObjectId) || !byId.has(value.targetObjectId)) fail('Connection endpoint is missing.');
    return {
      id: claim(value.id), type: 'manual', ...(value.lineStyle === undefined ? {} : { lineStyle: value.lineStyle }), ...(value.width === undefined ? {} : { width: value.width }), sourceObjectId: value.sourceObjectId, targetObjectId: value.targetObjectId,
      sourceSide: side(value.sourceSide), targetSide: side(value.targetSide), label: string(value.label, 'Connection label'), color: color(value.color),
      ...(value.routing === undefined ? {} : { routing: value.routing }),
      ...(value.anchoring === undefined ? {} : { anchoring: value.anchoring }),
      ...(value.labelFontSize === undefined ? {} : { labelFontSize: value.labelFontSize }),
      ...(value.labelOffset === undefined ? {} : { labelOffset: { x: number(value.labelOffset.x, 'Label X'), y: number(value.labelOffset.y, 'Label Y') } }),
    };
  });
  const zoom = number(input.viewport.zoom, 'Zoom', 0.1);
  if (zoom > 4) fail('Zoom cannot exceed 4.');
  return {
    schemaVersion: 6, id: validateBoardId(input.id), revision: integer(input.revision, 'Revision'), name: string(input.name, 'Board name', true),
    createdAt: integer(input.createdAt, 'Creation time'), updatedAt: integer(input.updatedAt, 'Update time'),
    backgroundColor: input.backgroundColor == null ? null : color(input.backgroundColor).toLowerCase(),
    viewport: { x: number(input.viewport.x, 'Viewport X'), y: number(input.viewport.y, 'Viewport Y'), zoom }, objects, connections,
  };
}

export function createBoardDocument(name = 'Untitled board', id = crypto.randomUUID(), now = Date.now()) {
  return normalizeBoardDocument({ schemaVersion: 6, id, revision: 0, name, createdAt: now, updatedAt: now, viewport: { x: 0, y: 0, zoom: 1 }, objects: [], connections: [] });
}

export function duplicateBoardDocument(document, name = `${document.name} (copy)`, id = crypto.randomUUID(), now = Date.now()) {
  return normalizeBoardDocument({ ...document, id, name, revision: 0, createdAt: now, updatedAt: now });
}

export function summarizeBoard(document) {
  const { id, name, revision, createdAt, updatedAt } = document;
  return { id, name, revision, createdAt, updatedAt, objectCount: document.objects.length };
}

export function normalizeReferenceRemap(value) {
  if (!record(value)) fail('Invalid reference remap.');
  return {
    operationId: string(value.operationId, 'Operation ID', true),
    oldLocator: normalizeBoardLocator(value.oldLocator), newLocator: normalizeBoardLocator(value.newLocator),
    ...(value.stableReference ? { stableReference: normalizeStable(value.stableReference) } : {}),
  };
}

const sameLocator = (a, b) => a.imageId === b.imageId && a.directoryPath === b.directoryPath && a.relativePath === b.relativePath;

export function applyBoardReferenceRemaps(document, remaps) {
  const normalized = remaps.map(normalizeReferenceRemap);
  return normalizeBoardDocument({ ...document, objects: document.objects.map(object => {
    const remapReference = input => {
    let reference = input;
    const observed = new Set(reference.appliedRemapIds ?? []);
    // Track operations per reference, including non-matches: reused filenames must
    // not make an old operation match a reference that has already observed it.
    for (const remap of normalized) {
      if (observed.has(remap.operationId)) continue;
      const stableMatch = reference.kind === 'stable' && remap.stableReference
        && reference.assetId === remap.stableReference.assetId
        && reference.locationId === remap.stableReference.locationId;
      const locatorMatch = sameLocator(reference.locator, remap.oldLocator)
        && !(reference.kind === 'stable' && remap.stableReference && reference.assetId !== remap.stableReference.assetId);
      if (stableMatch || locatorMatch) {
        reference = { ...reference, ...(remap.stableReference && reference.kind === 'stable' ? remap.stableReference : {}), locator: remap.newLocator };
      }
      observed.add(remap.operationId);
    }
      return { ...reference, appliedRemapIds: [...observed] };
    };
    if (object.type === 'prompt' && object.origin?.kind === 'image') return { ...object, origin: { ...object.origin, reference: remapReference(object.origin.reference) } };
    if (object.type === 'asset') return { ...object, reference: remapReference(object.reference) };
    if (object.type === 'smart-frame') return { ...object, source: mapSetExpression(object.source, source => source.kind === 'snapshot'
      ? { ...source, references: source.references.map(remapReference) } : source) };
    return object;
  }) });
}

export function mergeReferenceRemaps(existing, additions) {
  const result = existing.map(normalizeReferenceRemap);
  const byId = new Map(result.map(value => [value.operationId, JSON.stringify(value)]));
  for (const input of additions) {
    const value = normalizeReferenceRemap(input);
    const previous = byId.get(value.operationId);
    if (previous && previous !== JSON.stringify(value)) throw new BoardError('BOARD_REMAP_CONFLICT', 'Operation ID was already used for a different remap.');
    if (!previous) { result.push(value); byId.set(value.operationId, JSON.stringify(value)); }
  }
  return result;
}
