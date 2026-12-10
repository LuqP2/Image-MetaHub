import type { Model3DCameraState } from '../model3DCamera';
import type { BoardSmartFrameObject } from './queryTypes';
export type { BoardSmartFrameObject } from './queryTypes';
export type BoardObjectType = 'stack' | 'asset' | 'text' | 'frame' | 'smart-frame' | 'sticky' | 'shape' | 'link' | 'prompt';
export type BoardTool = 'select' | 'text' | 'frame' | 'connect' | 'sticky' | BoardShape;
export type BoardShape = 'rectangle' | 'ellipse' | 'diamond' | 'callout' | 'arrow';
export type BoardArrowDirection = 'right' | 'down' | 'left' | 'up';
export type BoardSide = 'top' | 'right' | 'bottom' | 'left';
export interface BoardCalloutTail {
  side: BoardSide;
  offset: number;
  tipX: number;
  tipY: number;
}
export type BoardMediaType = 'image' | 'video' | 'audio' | 'model3d';
export type BoardMetadataField = 'model' | 'loras' | 'seed' | 'dimensions' | 'generator' | 'rating' | 'prompt';

export interface BoardAssetLocator {
  imageId: string;
  directoryPath: string | null;
  relativePath: string;
}

export interface BoardStableReference {
  assetId: string;
  revisionId: string;
  locationId: string;
  rootId: string;
}

export type BoardAssetReference =
  | ({ kind: 'stable'; locator: BoardAssetLocator; appliedRemapIds?: string[] } & BoardStableReference)
  | { kind: 'path' | 'external'; locator: BoardAssetLocator; appliedRemapIds?: string[] };

export interface BoardObjectBase {
  id: string;
  type: BoardObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  frameId: string | null;
}

export interface BoardAssetObject extends BoardObjectBase {
  type: 'asset';
  reference: BoardAssetReference;
  name: string;
  label?: string;
  mediaType: BoardMediaType;
  visibleFields: BoardMetadataField[];
  thumbnailCamera?: Model3DCameraState;
}

export interface BoardTextObject extends BoardObjectBase {
  type: 'text';
  text: string;
  fontSize: number;
  fontFamily?: string;
  backgroundColor?: string | null;
  textAlign?: 'left' | 'center' | 'right';
  /** Corner radius in CSS pixels; the editor uses 0–24 px. */
  backgroundRoundness?: number;
  color: string;
}

export interface BoardFrameObject extends BoardObjectBase {
  type: 'frame';
  frameId: null;
  title: string;
  color: string;
}

export interface BoardStickyObject extends BoardObjectBase {
  type: 'sticky'; text: string; fontSize: number; color: string;
}
export interface BoardShapeObject extends BoardObjectBase {
  type: 'shape'; shape: BoardShape; arrowDirection?: BoardArrowDirection; text: string; fontSize: number; color: string; borderColor: string; borderWidth: number;
  arrowRotation?: number;
  calloutTail?: BoardCalloutTail;
  fontFamily?: string;
  textColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  backgroundColor?: string | null;
  backgroundRoundness?: number;
  cornerRadius?: number;
}
export interface BoardLinkObject extends BoardObjectBase {
  type: 'link'; title: string; url: string; color: string;
  preview?: { title: string; imageData?: string };
}
export interface BoardStackObject extends BoardObjectBase {
  type: 'stack';
  memberIds: string[];
  coverId: string;
}
export interface BoardPromptObject extends BoardObjectBase {
  type: 'prompt';
  title: string;
  positivePrompt: string;
  negativePrompt: string;
  origin?: { kind: 'library'; id: string; revision: number } | { kind: 'image'; reference: BoardAssetReference };
}
export type BoardPromptInput = Pick<BoardPromptObject, 'title' | 'positivePrompt' | 'negativePrompt' | 'origin'>;
export type BoardObject = BoardPromptObject | BoardStackObject | BoardAssetObject | BoardTextObject | BoardFrameObject | BoardSmartFrameObject | BoardStickyObject | BoardShapeObject | BoardLinkObject;

export interface BoardConnection {
  id: string;
  type: 'manual';
  sourceObjectId: string;
  targetObjectId: string;
  width?: number;
  lineStyle?: 'solid' | 'dashed';
  routing?: 'curved' | 'orthogonal';
  anchoring?: 'manual' | 'automatic';
  labelFontSize?: number;
  labelOffset?: { x: number; y: number };
  sourceSide: BoardSide;
  targetSide: BoardSide;
  label: string;
  color: string;
}

export interface BoardDocument {
  schemaVersion: 6;
  backgroundColor?: string | null;
  id: string;
  revision: number;
  name: string;
  createdAt: number;
  updatedAt: number;
  viewport: { x: number; y: number; zoom: number };
  objects: BoardObject[];
  connections: BoardConnection[];
}

export interface BoardSummary {
  id: string;
  name: string;
  revision: number;
  createdAt: number;
  updatedAt: number;
  objectCount: number;
  error?: string;
}

export interface BoardReferenceRemap {
  operationId: string;
  oldLocator: BoardAssetLocator;
  newLocator: BoardAssetLocator;
  stableReference?: BoardStableReference;
}

export type BoardApiResult<T> =
  | { success: true; data: T }
  | { success: false; code: string; error: string };

export interface BoardRepository {
  list(): Promise<BoardSummary[]>;
  load(id: string): Promise<BoardDocument>;
  save(document: BoardDocument, expectedRevision: number): Promise<BoardDocument>;
  remove(id: string, expectedRevision: number): Promise<void>;
  remapReferences(remaps: BoardReferenceRemap[]): Promise<void>;
  flush(): Promise<void>;
}

export interface BoardAssetInput {
  reference: BoardAssetReference;
  name: string;
  mediaType: BoardMediaType;
  width?: number;
  height?: number;
}
