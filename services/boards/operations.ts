import { facingBoardSides } from './connectionGeometry';
import { stackMembership, stackSelectionClosure, remapStackMembers } from './stackMembership';
import { createFrameDetacher } from './smartFrameOperations';
import type { BoardAssetInput, BoardAssetObject, BoardConnection, BoardDocument, BoardLinkObject, BoardObject, BoardTextObject, BoardTool } from './types';
import { normalizeBoardDocument } from './document.mjs';
import { findFreeBoardPosition, findContainingFrame, getBoardBounds, gridPositions, type BoardPoint, type BoardBounds } from './layout';

const id = () => crypto.randomUUID();
const changed = (document: BoardDocument, patch: Partial<BoardDocument>) => normalizeBoardDocument({ ...document, ...patch, updatedAt: Date.now() });
const top = (document: BoardDocument) => Math.max(0, ...document.objects.map(object => object.zIndex));

export function addAssets(document: BoardDocument, assets: BoardAssetInput[], anchor: BoardPoint, automatic = false): BoardDocument {
  return addBoardItems(document, assets, anchor, automatic);
}

export type BoardDropItem = BoardAssetInput | Pick<BoardLinkObject, 'url' | 'title'>;

export function addBoardItems(document: BoardDocument, items: BoardDropItem[], anchor: BoardPoint, automatic = false): BoardDocument {
  const firstZIndex = top(document) + 1;
  const objects = items.map<BoardAssetObject | BoardLinkObject>((item, index) => {
    const base = { id: id(), x: 0, y: 0, width: 280, zIndex: firstZIndex + index, frameId: null };
    if ('url' in item) return { ...base, type: 'link', height: 120, url: item.url, title: item.title, color: '#93c5fd' };
    return {
      ...base, type: 'asset',
      height: Math.max(100, Math.min(420, item.width && item.height ? 280 * item.height / item.width : 210)) + 32,
      reference: item.reference, name: item.name, mediaType: item.mediaType, visibleFields: [],
    };
  });
  const initial = gridPositions(objects, { x: 0, y: 0 });
  const size = getBoardBounds(objects.map((object, index) => ({ ...object, ...initial[index] })));
  const point = automatic ? findFreeBoardPosition(document.objects, size, { x: anchor.x - size.width / 2, y: anchor.y - size.height / 2 }) : anchor;
  const positions = gridPositions(objects, point);
  return changed(document, { objects: [...document.objects, ...objects.map((object, index) => {
    const positioned = { ...object, ...positions[index] };
    return { ...positioned, frameId: findContainingFrame(positioned, document.objects)?.id ?? null };
  })] });
}

export function addText(document: BoardDocument, position: BoardPoint): BoardDocument {
  const object: BoardTextObject = { id: id(), type: 'text', ...position, width: 280, height: 120, zIndex: top(document) + 1, frameId: null, text: '', fontSize: 24, color: '#e5e7eb' };
  object.frameId = findContainingFrame(object, document.objects)?.id ?? null;
  return changed(document, { objects: [...document.objects, object] });
}

export function createFrame(document: BoardDocument, selectedObjectIds: string[], position: BoardPoint = { x: 0, y: 0 }): BoardDocument {
  const selectedIds = stackSelectionClosure(document, selectedObjectIds);
  const selected = document.objects.filter(object => selectedIds.has(object.id) && object.type !== 'frame' && object.type !== 'smart-frame');
  const bounds = selected.length ? getBoardBounds(selected) : { ...position, width: 560, height: 360 };
  const frameId = id();
  const frame: BoardObject = { id: frameId, type: 'frame', x: bounds.x - 24, y: bounds.y - 48, width: bounds.width + 48, height: bounds.height + 72, zIndex: Math.min(0, ...document.objects.map(object => object.zIndex)) - 1, frameId: null, title: 'Frame', color: '#6366f1' };
  return changed(document, { objects: [frame, ...document.objects.map(object => object.type !== 'frame' && object.type !== 'smart-frame' && selected.includes(object) ? { ...object, frameId } : object)] });
}

/** Draw at exact board coordinates; adopt objects whose centers lie inside a new frame. */
export function drawBoardObject(document: BoardDocument, type: Exclude<BoardTool, 'select' | 'connect'> | 'link', bounds: BoardBounds): BoardDocument {
  if (type !== 'text' && type !== 'frame') {
    const base = { id: id(), ...bounds, zIndex: top(document) + 1, frameId: null };
    const object: BoardObject = type === 'link'
      ? { ...base, type: 'link', url: 'https://example.com/', title: 'Link', color: '#93c5fd' }
      : type === 'sticky' ? { ...base, type: 'sticky', text: '', fontSize: 24, color: '#fde68a' }
        : { ...base, type: 'shape', shape: type, text: '', fontSize: 24, color: '#c7d2fe', borderColor: '#6366f1', borderWidth: 2 };
    object.frameId = findContainingFrame(object, document.objects)?.id ?? null;
    return changed(document, { objects: [...document.objects, object] });
  }
  const next = type === 'text' ? addText(document, bounds) : createFrame(document, [], bounds);
  const object = next.objects.find(item => !document.objects.some(existing => existing.id === item.id))!;
  const positioned = { ...object, ...bounds } as BoardObject;
  const objects = next.objects.map(item => item.id === object.id ? positioned : item);
  const owners = stackMembership(objects);
  return changed(next, { objects: objects.map(item => {
    if (item.type === 'frame' || item.type === 'smart-frame' || (type === 'text' && item.id !== object.id)) return item;
    // Drawing a frame only adopts its own enclosed objects. Resizing an existing
    // frame can leave members outside its bounds without breaking their membership.
    const frame = findContainingFrame(owners.get(item.id) ?? item, type === 'frame' ? [positioned] : objects);
    if (type === 'frame' && !frame) return item;
    return { ...item, frameId: frame?.id ?? null };
  }) });
}

export type BoardObjectUpdate = { id: string } & Partial<BoardObject>;
export function updateObjects(document: BoardDocument, updates: BoardObjectUpdate[], { resizeStart = document.objects, preserveFrameContents = false }: { resizeStart?: BoardObject[]; preserveFrameContents?: boolean } = {}): BoardDocument {
  const byId = new Map(updates.map(update => [update.id, update]));
  const initial = new Map(resizeStart.map(object => [object.id, object]));
  const resizingFrames = new Set(document.objects.filter(object => object.type === 'frame' && (byId.get(object.id)?.width !== undefined || byId.get(object.id)?.height !== undefined)).map(object => object.id));
  const objects = document.objects.map(object => {
    const update = byId.get(object.id);
    let next = update ? { ...object, ...update, id: object.id, type: object.type } as BoardObject : object;
    // Images and stacks follow a frame's resize with a uniform scale. Explicit
    // member geometry wins, including a multi-selection resize in the same update.
    const parentUpdate = object.frameId ? byId.get(object.frameId) : null;
    const parent = parentUpdate ? document.objects.find(candidate => candidate.id === object.frameId) : null;
    if (parent && parentUpdate && !(preserveFrameContents && resizingFrames.has(parent.id))) {
      // Pointer updates supply absolute frame bounds. Always scale from the
      // gesture's starting geometry so axis changes and reversals cannot compound.
      const fromStart = resizingFrames.has(parent.id);
      const baseParent = fromStart ? initial.get(parent.id) ?? parent : parent;
      const base = fromStart ? initial.get(object.id) ?? object : object;
      const scalable = object.type === 'stack' || (object.type === 'asset' && object.mediaType === 'image');
      const scale = scalable ? Math.min((parentUpdate.width ?? parent.width) / baseParent.width, (parentUpdate.height ?? parent.height) / baseParent.height) : 1;
      next = {
        ...next,
        x: update?.x ?? (parentUpdate.x ?? parent.x) + (base.x - baseParent.x) * scale,
        y: update?.y ?? (parentUpdate.y ?? parent.y) + (base.y - baseParent.y) * scale,
        width: update?.width ?? base.width * scale,
        height: update?.height ?? base.height * scale,
      } as BoardObject;
    }
    return next;
  });
  const owners = stackMembership(document.objects);
  const nextById = new Map(objects.map(object => [object.id, object]));
  for (let index = 0; index < objects.length; index++) {
    let object = document.objects[index], owner = owners.get(object.id);
    if (!owner || object.type !== 'asset') continue;
    if (preserveFrameContents && owner.frameId && resizingFrames.has(owner.frameId) && !byId.has(owner.id) && !byId.has(object.id)) continue;
    if (!preserveFrameContents && owner.frameId && resizingFrames.has(owner.frameId)) {
      object = initial.get(object.id) ?? object;
      const initialOwner = initial.get(owner.id);
      if (initialOwner?.type === 'stack') owner = initialOwner;
    }
    const nextOwner = nextById.get(owner.id)!;
    const sx = nextOwner.width / owner.width, sy = nextOwner.height / owner.height;
    const explicit = byId.get(object.id);
    objects[index] = { ...objects[index], frameId: nextOwner.frameId,
      x: explicit?.x ?? nextOwner.x + (object.x - owner.x) * sx,
      y: explicit?.y ?? nextOwner.y + (object.y - owner.y) * sy,
      width: explicit?.width ?? object.width * sx, height: explicit?.height ?? object.height * sy } as BoardAssetObject;
  }
  const frames = new Map(objects.filter(object => object.type === 'frame').map(object => [object.id, object]));
  // Ensure parent frames never cover members even after bring-to-front operations.
  return changed(document, { objects: objects.map(object => object.frameId && frames.has(object.frameId)
    ? { ...object, zIndex: Math.max(object.zIndex, frames.get(object.frameId)!.zIndex + 1) } : object) });
}

export function removeObjects(document: BoardDocument, objectIds: string[]): BoardDocument {
  const removed = new Set(objectIds);
  for (const object of document.objects) if (object.type === 'stack' && removed.has(object.id)) object.memberIds.forEach(id => removed.add(id));
  const objects = document.objects.filter(object => !removed.has(object.id)).flatMap<BoardObject>(object => {
    if (object.type !== 'stack') return [object];
    const memberIds = object.memberIds.filter(id => !removed.has(id));
    if (memberIds.length < 2) { removed.add(object.id); return []; }
    return [{ ...object, memberIds, coverId: memberIds.includes(object.coverId) ? object.coverId : memberIds[0] }];
  });
  return changed(document, {
    objects: objects.map(object => object.frameId && removed.has(object.frameId) ? { ...object, frameId: null } : object),
    connections: document.connections.filter(connection => !removed.has(connection.sourceObjectId) && !removed.has(connection.targetObjectId)),
  });
}

export function duplicateObjects(document: BoardDocument, objectIds: string[], offset?: BoardPoint): BoardDocument {
  const selected = stackSelectionClosure(document, objectIds);
  const ids = new Map(document.objects.filter(object => selected.has(object.id)).map(object => [object.id, id()]));
  const detach = createFrameDetacher(document);
  const bounds = getBoardBounds(document.objects.filter(object => selected.has(object.id)));
  const point = offset ? { x: bounds.x + offset.x, y: bounds.y + offset.y } : findFreeBoardPosition(document.objects, bounds, { x: bounds.x + bounds.width + 64, y: bounds.y });
  const delta = { x: point.x - bounds.x, y: point.y - bounds.y };
  const copies = document.objects.filter(object => selected.has(object.id)).map(object => ({
    ...object, ...remapStackMembers(object, ids), ...(object.type === 'smart-frame' ? { source: detach(object.source) } : {}), id: ids.get(object.id)!, x: object.x + delta.x, y: object.y + delta.y,
    frameId: object.frameId ? ids.get(object.frameId) ?? object.frameId : null,
    zIndex: object.zIndex + top(document) + 2,
  } as BoardObject));
  return changed(document, { objects: [...document.objects, ...copies], connections: [...document.connections,
    ...document.connections.filter(connection => ids.has(connection.sourceObjectId) && ids.has(connection.targetObjectId)).map(connection => ({
      ...connection, id: id(), sourceObjectId: ids.get(connection.sourceObjectId)!, targetObjectId: ids.get(connection.targetObjectId)!,
    })),
  ] });
}

export function addConnection(document: BoardDocument, connection: Omit<BoardConnection, 'id' | 'type'>): BoardDocument {
  return changed(document, { connections: [...document.connections, { ...connection, id: id(), type: 'manual' }] });
}
export function updateConnection(document: BoardDocument, connectionId: string, patch: Partial<Omit<BoardConnection, 'id' | 'type'>>): BoardDocument {
  const owners = stackMembership(document.objects);
  return changed(document, { connections: document.connections.map(connection => {
    if (connection.id !== connectionId) return connection;
    const source = owners.get(connection.sourceObjectId) ?? document.objects.find(object => object.id === connection.sourceObjectId);
    const target = owners.get(connection.targetObjectId) ?? document.objects.find(object => object.id === connection.targetObjectId);
    const sides = connection.anchoring === 'automatic' && patch.anchoring === 'manual' && source && target ? facingBoardSides(source, target) : {};
    return { ...connection, ...sides, ...patch, id: connection.id, type: 'manual' as const };
  }) });
}
export function removeConnections(document: BoardDocument, connectionIds: string[]): BoardDocument {
  return changed(document, { connections: document.connections.filter(connection => !connectionIds.includes(connection.id)) });
}
export function arrangeObjectsInGrid(document: BoardDocument, objectIds: string[]): BoardDocument {
  const ids = new Set(objectIds);
  // Children of selected frames are moved with the frame rather than arranged a second time.
  const objects = document.objects.filter(object => ids.has(object.id) && !(object.frameId && ids.has(object.frameId)));
  const positions = gridPositions(objects, getBoardBounds(objects));
  return updateObjects(document, objects.map((object, index) => ({ id: object.id, ...positions[index] })));
}
export function setObjectFrame(document: BoardDocument, objectId: string, frameId: string | null): BoardDocument {
  return updateObjects(document, [{ id: objectId, frameId }]);
}

export function reverseConnections(document: BoardDocument, ids: string[]): BoardDocument {
  const selected = new Set(ids);
  return changed(document, { connections: document.connections.map(edge => selected.has(edge.id) ? { ...edge, sourceObjectId: edge.targetObjectId, targetObjectId: edge.sourceObjectId, sourceSide: edge.targetSide, targetSide: edge.sourceSide } : edge) });
}
