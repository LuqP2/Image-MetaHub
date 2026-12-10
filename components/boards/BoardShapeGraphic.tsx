import type { SVGProps } from 'react';
import type { BoardArrowDirection, BoardCalloutTail, BoardShape } from '../../services/boards/types';
import { calloutPath, defaultCalloutTail } from '../../services/boards/shapeGeometry';

const arrowRotation = { right: 0, down: 90, left: 180, up: 270 };

export default function BoardShapeGraphic({ shape, direction = 'right', calloutTail, rx, ry, ...style }: {
  shape: BoardShape;
  direction?: BoardArrowDirection;
  calloutTail?: BoardCalloutTail;
  rx?: number;
  ry?: number;
} & Pick<SVGProps<SVGElement>, 'fill' | 'stroke' | 'strokeWidth'>) {
  const appearance = { ...style, vectorEffect: 'non-scaling-stroke', strokeLinejoin: 'round' } as const;
  switch (shape) {
    case 'ellipse':
      return <ellipse cx="50" cy="50" rx="49" ry="49" {...appearance} />;
    case 'diamond':
      return <polygon points="50,1 99,50 50,99 1,50" {...appearance} />;
    case 'arrow':
      return <polygon points="2,32 60,32 60,3 98,50 60,97 60,68 2,68" transform={'rotate(' + arrowRotation[direction] + ' 50 50)'} {...appearance} />;
    case 'callout':
      return <path d={calloutPath(calloutTail ?? defaultCalloutTail)} {...appearance} />;
    case 'rectangle':
      return <rect x="1" y="1" width="98" height="98" rx={rx} ry={ry} {...appearance} />;
  }
}
