type Point = { x: number; y: number };
type Size = { width: number; height: number };
export type Box = { left: number; top: number; right: number; bottom: number };

const OFFSET_X = 14;
const OFFSET_Y = 16;
const EDGE_GAP = 8;

/**
 * Puts the tooltip below and to the right of the cursor. At the right or bottom edge it slides
 * along the edge, which keeps its motion continuous. Only in the corner, where sliding both ways
 * would put it under the cursor, does it move above.
 */
export function placeTooltip(cursor: Point, size: Size, bounds: Box): Point {
  const maxX = bounds.right - EDGE_GAP - size.width;
  const maxY = bounds.bottom - EDGE_GAP - size.height;
  const x = cursor.x + OFFSET_X;
  const y = cursor.y + OFFSET_Y;

  return {
    x: Math.max(bounds.left + EDGE_GAP, Math.min(x, maxX)),
    y: Math.max(bounds.top + EDGE_GAP, x > maxX && y > maxY ? cursor.y - OFFSET_Y - size.height : Math.min(y, maxY)),
  };
}
