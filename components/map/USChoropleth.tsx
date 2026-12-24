"use client";

import { RotateCcw } from "lucide-react";
import type { FocusEvent, KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MapGeometry, StateShape } from "@/lib/mapGeometry";
import { COMPACT_MAP_WIDTH, fitMap, toSvgTransform } from "@/lib/mapLayout";
import { formatMetricValue } from "@/lib/format";
import { MapBackdrop } from "./MapBackdrop";
import { MapTooltip } from "./MapTooltip";
import { useMapZoom } from "./useMapZoom";
import { useTooltipPosition } from "./useTooltipPosition";

type Props = {
  geometry: MapGeometry;
  valuesByStateId: Record<string, number | null>;
  rankByStateId: Record<string, number>;
  stateCount: number;
  unit?: string;
  colorScale: (value: number | null) => string;
  selectedYear: number;
  isDraggingYear: boolean;
  pinnedStateId: string | null;
  onStateClick: (stateId: string) => void;
};

// Long enough to cross a strait or a border without the tooltip blinking off and on.
const HOVER_GRACE_MS = 80;

type RgbColor = {
  r: number;
  g: number;
  b: number;
};

const PALE_FILL_LUMINANCE_THRESHOLD = 0.86;
const DEFAULT_STATE_BORDER = {
  stroke: "#f3fbf7",
  strokeOpacity: 0.82,
  strokeWidth: 0.75,
};
const PALE_STATE_BORDER = {
  stroke: "#9fb7af",
  strokeOpacity: 0.9,
  strokeWidth: 0.85,
};

function parseMapColor(color: string): RgbColor | null {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const raw = hex[1];
    const normalized =
      raw.length === 3
        ? raw
            .split("")
            .map((char) => `${char}${char}`)
            .join("")
        : raw;
    return {
      r: Number.parseInt(normalized.slice(0, 2), 16),
      g: Number.parseInt(normalized.slice(2, 4), 16),
      b: Number.parseInt(normalized.slice(4, 6), 16),
    };
  }

  const rgb = color.trim().match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!rgb) return null;
  return {
    r: Number(rgb[1]),
    g: Number(rgb[2]),
    b: Number(rgb[3]),
  };
}

function getRelativeLuminance({ r, g, b }: RgbColor): number {
  const toLinear = (channel: number) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function getStateBorderStyle(fill: string) {
  const rgb = parseMapColor(fill);
  if (!rgb) return DEFAULT_STATE_BORDER;
  return getRelativeLuminance(rgb) >= PALE_FILL_LUMINANCE_THRESHOLD ? PALE_STATE_BORDER : DEFAULT_STATE_BORDER;
}

function getStateId(target: EventTarget): string | null {
  return target instanceof Element ? target.getAttribute("data-state-id") : null;
}

type StateShapesProps = {
  states: StateShape[];
  valuesByStateId: Record<string, number | null>;
  colorScale: (value: number | null) => string;
  unit?: string;
};

/** The fifty states. Renders only when their colors change, not on hover, zoom or resize. */
const StateShapes = memo(function StateShapes({ states, valuesByStateId, colorScale, unit }: StateShapesProps) {
  return states.map(({ id, name, d }) => {
    const value = valuesByStateId[id] ?? null;
    const fill = colorScale(value);
    const border = getStateBorderStyle(fill);

    return (
      <path
        key={id}
        data-state-id={id}
        d={d}
        fill={fill}
        stroke={border.stroke}
        strokeOpacity={border.strokeOpacity}
        strokeWidth={border.strokeWidth}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="ss-state"
        tabIndex={0}
        role="button"
        aria-label={`${name}: ${formatMetricValue(value, unit)}`}
      />
    );
  });
});

export const USChoropleth = memo(function USChoropleth({
  geometry,
  valuesByStateId,
  rankByStateId,
  stateCount,
  unit,
  colorScale,
  selectedYear,
  isDraggingYear,
  pinnedStateId,
  onStateClick,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ width: 960, height: 560 });
  const {
    transform: zoom,
    hasFinePointer,
    isPanning,
    isZoomed,
    reset: resetZoom,
    handlePointerDown: startPan,
    handlePointerMove: movePan,
    handlePointerUp: endPan,
    handlePointerCancel: cancelPan,
    consumeClickSuppressed,
  } = useMapZoom({ containerRef });
  const { tooltipRef, moveTo: moveTooltipTo } = useTooltipPosition(containerRef);

  // The last hovered state stays set while the tooltip fades out.
  const [hover, setHover] = useState<{ stateId: string | null; isVisible: boolean }>({
    stateId: null,
    isVisible: false,
  });
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTouchRef = useRef(false);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      setViewport((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const cancelHide = useCallback(() => {
    if (hideTimerRef.current === null) return;
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = null;
  }, []);

  const showState = useCallback(
    (stateId: string, x: number, y: number) => {
      cancelHide();
      moveTooltipTo(x, y);
      setHover((prev) => (prev.isVisible && prev.stateId === stateId ? prev : { stateId, isVisible: true }));
    },
    [cancelHide, moveTooltipTo],
  );

  const hideState = useCallback(() => {
    cancelHide();
    setHover((prev) => (prev.isVisible ? { ...prev, isVisible: false } : prev));
  }, [cancelHide]);

  const hideStateSoon = useCallback(() => {
    if (hideTimerRef.current === null) hideTimerRef.current = setTimeout(hideState, HOVER_GRACE_MS);
  }, [hideState]);

  useEffect(() => cancelHide, [cancelHide]);

  // The tooltip is anchored to the screen, so it goes once the page scrolls the map from under it.
  useEffect(() => {
    const handleScroll = (event: Event) => {
      if (event.target instanceof Node && event.target.contains(containerRef.current)) hideState();
    };
    window.addEventListener("scroll", handleScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", handleScroll, { capture: true });
  }, [hideState]);

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    isTouchRef.current = event.pointerType === "touch";
    startPan(event);
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    movePan(event);
    // Touch shows its tooltip on tap, so that scrolling over the map stays quiet.
    if (event.pointerType === "touch") return;
    if (isPanning) {
      hideState();
      return;
    }

    const stateId = getStateId(event.target);
    if (stateId) {
      showState(stateId, event.clientX, event.clientY);
      return;
    }
    if (hover.isVisible) {
      moveTooltipTo(event.clientX, event.clientY);
      hideStateSoon();
    }
  };

  const handleClick = (event: MouseEvent<SVGSVGElement>) => {
    if (consumeClickSuppressed()) return;

    const stateId = getStateId(event.target);
    if (!stateId) {
      hideState();
      return;
    }
    if (isTouchRef.current) showState(stateId, event.clientX, event.clientY);
    onStateClick(stateId);
  };

  const handleFocus = (event: FocusEvent<SVGSVGElement>) => {
    const stateId = getStateId(event.target);
    if (!stateId || !event.target.matches(":focus-visible")) return;
    const rect = event.target.getBoundingClientRect();
    showState(stateId, rect.left + rect.width / 2, rect.top + rect.height / 2);
  };

  const handleKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "Escape") {
      hideState();
      return;
    }
    const stateId = getStateId(event.target);
    if (!stateId || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    onStateClick(stateId);
  };

  const isCompact = viewport.width < COMPACT_MAP_WIDTH;
  const fit = useMemo(() => fitMap(geometry.bounds, viewport), [geometry.bounds, viewport]);
  const fitTransform = toSvgTransform(fit);
  const zoomTransform = toSvgTransform(zoom);
  const viewBox = `0 0 ${viewport.width} ${viewport.height}`;

  const toViewport = ([x, y]: [number, number]) => [fit.x + fit.scale * x, fit.y + fit.scale * y] as const;
  const [pacificAnchorX, pacificY] = toViewport(geometry.labels.pacific);
  const pacificX = isCompact ? Math.max(12, pacificAnchorX) : pacificAnchorX;
  const [atlanticX, atlanticY] = toViewport(isCompact ? geometry.labels.atlanticCompact : geometry.labels.atlantic);
  const [gulfAnchorX, gulfAnchorY] = toViewport(geometry.labels.gulf);
  const gulfX = gulfAnchorX + viewport.width * (isCompact ? 0.02 : -0.02);
  const gulfY =
    gulfAnchorY +
    (isCompact
      ? Math.min(30, Math.max(20, viewport.width * 0.065))
      : Math.min(72, Math.max(48, viewport.height * 0.08)));
  const sideLabelSize = isCompact ? 10 : 18;
  const gulfLabelSize = isCompact ? 9 : 14;

  const hoveredStateId = hover.isVisible ? hover.stateId : null;
  const highlighted = geometry.states.filter(({ id }) => id === pinnedStateId || id === hoveredStateId);

  return (
    <div ref={containerRef} className="relative h-full w-full">
      <MapBackdrop
        graticule={geometry.graticule}
        outline={geometry.outline}
        viewBox={viewBox}
        fitTransform={fitTransform}
        zoomTransform={zoomTransform}
        isCompact={isCompact}
      />
      <svg
        viewBox={viewBox}
        role="group"
        aria-label={`Choropleth map of U.S. states for year ${selectedYear}`}
        className="relative block h-full w-full"
        preserveAspectRatio={isCompact ? "xMidYMin meet" : "xMidYMid meet"}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPan}
        onPointerCancel={cancelPan}
        onPointerLeave={hideStateSoon}
        onClick={handleClick}
        onFocus={handleFocus}
        onBlur={hideStateSoon}
        onKeyDown={handleKeyDown}
      >
        <rect width="100%" height="100%" fill="transparent" />
        <g transform={zoomTransform} className="[will-change:transform]">
          <g
            transform={fitTransform}
            data-instant={isDraggingYear || undefined}
            className={zoom.scale > 1.01 ? (isPanning ? "cursor-grabbing" : "cursor-grab") : "cursor-pointer"}
          >
            <StateShapes
              states={geometry.states}
              valuesByStateId={valuesByStateId}
              colorScale={colorScale}
              unit={unit}
            />
          </g>
          <g transform={fitTransform} fill="none" strokeLinejoin="round" pointerEvents="none" aria-hidden="true">
            {highlighted.map(({ id, d }) => {
              const strokeWidth = (id === hoveredStateId ? 2.25 : 2) * (isCompact ? 0.6 : 1);
              return (
                <g key={id}>
                  <path
                    d={d}
                    stroke="#0a3d2d"
                    strokeOpacity={0.6}
                    strokeWidth={strokeWidth + (isCompact ? 1.2 : 2)}
                    vectorEffect="non-scaling-stroke"
                  />
                  <path d={d} stroke="#ffffff" strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
          </g>
          <g pointerEvents="none" aria-hidden="true">
            <text
              x={pacificX}
              y={pacificY}
              transform={`rotate(-90 ${pacificX} ${pacificY})`}
              textAnchor="middle"
              style={{ fontSize: sideLabelSize }}
              className="select-none fill-sky-950/20 font-serif italic tracking-[0.1em] drop-shadow-[0_1px_1px_rgba(255,255,255,0.2)] sm:fill-sky-950/30 sm:tracking-[0.18em]"
            >
              Pacific Ocean
            </text>
            <text
              x={atlanticX}
              y={atlanticY}
              transform={`rotate(90 ${atlanticX} ${atlanticY})`}
              textAnchor="middle"
              style={{ fontSize: sideLabelSize }}
              className="select-none fill-sky-950/20 font-serif italic tracking-[0.1em] drop-shadow-[0_1px_1px_rgba(255,255,255,0.2)] sm:fill-sky-950/30 sm:tracking-[0.18em]"
            >
              Atlantic Ocean
            </text>
            <text
              x={gulfX}
              y={gulfY}
              transform={`rotate(-10 ${gulfX} ${gulfY})`}
              textAnchor="middle"
              style={{ fontSize: gulfLabelSize }}
              className="select-none fill-sky-950/25 font-serif italic tracking-[0.08em] drop-shadow-[0_1px_1px_rgba(255,255,255,0.2)] sm:fill-sky-950/30 sm:tracking-[0.14em]"
            >
              Gulf of Mexico
            </text>
          </g>
        </g>
      </svg>

      <MapTooltip
        ref={tooltipRef}
        isVisible={hover.isVisible}
        stateName={geometry.states.find(({ id }) => id === hover.stateId)?.name ?? ""}
        value={formatMetricValue(hover.stateId ? valuesByStateId[hover.stateId] : null, unit)}
        rank={hover.stateId ? rankByStateId[hover.stateId] : undefined}
        stateCount={stateCount}
      />

      {hasFinePointer && isZoomed ? (
        <button
          type="button"
          onClick={resetZoom}
          className="absolute left-4 top-4 z-20 inline-flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white/92 px-3 py-2 text-xs font-medium text-slate-700 shadow-[0_6px_18px_rgba(15,23,42,0.08)] backdrop-blur-sm transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-1 focus-visible:ring-offset-transparent"
        >
          <RotateCcw className="h-4 w-4 shrink-0" aria-hidden />
          Reset view
        </button>
      ) : null}
    </div>
  );
});
