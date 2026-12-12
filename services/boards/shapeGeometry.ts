import type { BoardBounds } from './layout';
import type { BoardCalloutTail, BoardObject, BoardShapeObject, BoardSide } from './types';

const directions = { right: 0, down: 90, left: 180, up: 270 };
export const arrowAngle = (object: BoardShapeObject) => object.arrowRotation ?? directions[object.arrowDirection ?? 'right'];
export const verticalArrow = (object: BoardShapeObject) => object.arrowDirection === 'up' || object.arrowDirection === 'down';

export const defaultCalloutTail: BoardCalloutTail = { side: 'bottom', offset: 32.5, tipX: 23, tipY: 97 };
const edgePositions = { top: 2, right: 98, bottom: 81, left: 2 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const horizontal = (side: BoardSide) => side === 'top' || side === 'bottom';

export function calloutAttachment(tail: BoardCalloutTail) {
  const offset = horizontal(tail.side) ? clamp(tail.offset, 18, 82) : clamp(tail.offset, 18, 65);
  return horizontal(tail.side) ? { x: offset, y: edgePositions[tail.side] } : { x: edgePositions[tail.side], y: offset };
}

export function moveCalloutAttachment(tail: BoardCalloutTail, x: number, y: number, width: number, height: number): BoardCalloutTail {
  const sides = Object.keys(edgePositions) as BoardSide[];
  const distance = (side: BoardSide) => {
    const along = horizontal(side) ? x : y;
    const clamped = horizontal(side) ? clamp(along, 2, 98) : clamp(along, 2, 81);
    return horizontal(side)
      ? Math.hypot((along - clamped) * width, (y - edgePositions[side]) * height)
      : Math.hypot((along - clamped) * height, (x - edgePositions[side]) * width);
  };
  const side = sides.reduce((nearest, candidate) => distance(candidate) < distance(nearest) ? candidate : nearest);
  const attachment = calloutAttachment({ ...tail, side, offset: horizontal(side) ? x : y });
  return { ...tail, side, offset: horizontal(side) ? attachment.x : attachment.y };
}

export function calloutPath(tail: BoardCalloutTail): string {
  const { x, y } = calloutAttachment(tail);
  const tip = `L${tail.tipX} ${tail.tipY}`;
  const top = tail.side === 'top' ? `H${x - 9.5} ${tip} L${x + 9.5} 2` : '';
  const right = tail.side === 'right' ? `V${y - 9.5} ${tip} L98 ${y + 9.5}` : '';
  const bottom = tail.side === 'bottom' ? `H${x + 9.5} ${tip} L${x - 9.5} 81` : '';
  const left = tail.side === 'left' ? `V${y + 9.5} ${tip} L2 ${y - 9.5}` : '';
  return `M7 2 ${top} H93 Q98 2 98 8 ${right} V75 Q98 81 93 81 ${bottom} H7 Q2 81 2 75 ${left} V8 Q2 2 7 2 Z`;
}

export function boardShapeBounds(object: BoardObject): BoardBounds {
  if (object.type !== 'shape') return object;
  if (object.shape === 'callout' && object.calloutTail) {
    const x = object.width * object.calloutTail.tipX / 100;
    const y = object.height * object.calloutTail.tipY / 100;
    return {
      x: object.x + Math.min(0, x), y: object.y + Math.min(0, y),
      width: Math.max(object.width, x) - Math.min(0, x),
      height: Math.max(object.height, y) - Math.min(0, y),
    };
  }
  if (object.shape !== 'arrow' || object.arrowRotation === undefined) return object;
  const angle = arrowAngle(object) * Math.PI / 180;
  const width = verticalArrow(object) ? object.height : object.width;
  const height = verticalArrow(object) ? object.width : object.height;
  const rotatedWidth = Math.max(object.width, Math.abs(Math.cos(angle)) * width + Math.abs(Math.sin(angle)) * height);
  const rotatedHeight = Math.max(object.height, Math.abs(Math.sin(angle)) * width + Math.abs(Math.cos(angle)) * height);
  return {
    x: object.x + (object.width - rotatedWidth) / 2,
    y: object.y + (object.height - rotatedHeight) / 2,
    width: rotatedWidth, height: rotatedHeight,
  };
}
