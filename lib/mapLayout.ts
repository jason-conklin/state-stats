export type Size = { width: number; height: number };
export type Transform = { scale: number; x: number; y: number };

type Bounds = [[number, number], [number, number]];

export const COMPACT_MAP_WIDTH = 640;
const DESKTOP_MAP_WIDTH = 768;
/** The legend, the pinned state and the data table button, which share the area below the map on phones. */
const PHONE_CONTROLS_HEIGHT = 310;
const PHONE_MIN_GAP = 6;

/** Fits the map's fixed frame into the viewport, clear of the controls over its top edge. */
export function fitMap([[x0, y0], [x1, y1]]: Bounds, { width, height }: Size): Transform {
  const padding = Math.max(12, Math.min(24, Math.round(Math.min(width, height) * 0.03)));
  const top =
    width >= DESKTOP_MAP_WIDTH ? padding + Math.max(52, Math.min(88, Math.round(height * 0.09))) : padding;
  const availableWidth = Math.max(1, width - padding * 2);
  const availableHeight = Math.max(1, height - padding - top);

  const scale = Math.min(availableWidth / (x1 - x0), availableHeight / (y1 - y0));
  const x = padding + (availableWidth - scale * (x0 + x1)) / 2;
  const centeredY = top + (availableHeight - scale * (y0 + y1)) / 2;
  if (width >= COMPACT_MAP_WIDTH) return { scale, x, y: centeredY };

  return { scale, x, y: phoneGap(scale * (y1 - y0), height) - scale * y0 };
}

/** Phones have height to spare. It is shared evenly: above the map, below it, and below the legend. */
function phoneGap(mapHeight: number, height: number) {
  return Math.max(PHONE_MIN_GAP, Math.round((height - mapHeight - PHONE_CONTROLS_HEIGHT) / 3));
}

export type LegendLayout = { x: number; y: number; coversMap: boolean };

const LEGEND_X = 12;
const LEGEND_Y = 580;
const LEGEND_GAP = 24;
const LEGEND_WIDTH = 240;
/** Room for the legend's button and its tallest panel. */
const LEGEND_HEIGHT = 160;
const TYPICAL_LEGEND_HEIGHT = 124;

/**
 * Where the legend starts out: below the map if it fits there, otherwise on the left, where the
 * open legend may cover some of the states.
 */
export function placeLegend(bounds: Bounds, westernOutline: [number, number][], size: Size): LegendLayout {
  const { scale, x, y } = fitMap(bounds, size);
  if (size.width < COMPACT_MAP_WIDTH) {
    const gap = phoneGap(scale * (bounds[1][1] - bounds[0][1]), size.height);
    return { x: LEGEND_X, y: Math.round(y + scale * bounds[1][1]) + gap, coversMap: false };
  }

  const belowMap = Math.round(y + scale * bounds[1][1]) + LEGEND_GAP;
  const lowest = size.height - LEGEND_HEIGHT;
  if (belowMap <= lowest) return { x: LEGEND_X, y: belowMap, coversMap: false };

  const top = Math.max(0, Math.min(LEGEND_Y, lowest));
  const coversMap = westernOutline.some(([pointX, pointY]) => {
    const left = x + scale * pointX;
    const pointTop = y + scale * pointY;
    return left > LEGEND_X && left < LEGEND_X + LEGEND_WIDTH && pointTop > top && pointTop < top + TYPICAL_LEGEND_HEIGHT;
  });
  return { x: LEGEND_X, y: top, coversMap };
}

export function toSvgTransform({ scale, x, y }: Transform): string {
  return `translate(${x} ${y}) scale(${scale})`;
}
