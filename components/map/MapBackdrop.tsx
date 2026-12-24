import { memo } from "react";
import type { MapGeometry } from "@/lib/mapGeometry";

type Props = {
  graticule: MapGeometry["graticule"];
  outline: string;
  viewBox: string;
  fitTransform: string;
  zoomTransform: string;
  isCompact: boolean;
};

/**
 * The geographic grid and the shadow under the states. It sits in its own SVG behind the
 * interactive one, so hovering and recoloring the states never repaints it.
 */
export const MapBackdrop = memo(function MapBackdrop({
  graticule,
  outline,
  viewBox,
  fitTransform,
  zoomTransform,
  isCompact,
}: Props) {
  return (
    <svg
      viewBox={viewBox}
      preserveAspectRatio={isCompact ? "xMidYMin meet" : "xMidYMid meet"}
      // Overflows its box so the grid also runs behind the controls and the open data table.
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <filter id="ss-map-extrusion-shadow" x="-8%" y="-8%" width="116%" height="116%" colorInterpolationFilters="sRGB">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1.6" floodColor="#0f172a" floodOpacity="0.12" />
        </filter>
      </defs>
      <g transform={zoomTransform} className="[will-change:transform]">
        <g transform={fitTransform} className="ss-graticule">
          {isCompact ? null : (
            <path d={graticule.minor} strokeOpacity={0.15} vectorEffect="non-scaling-stroke" />
          )}
          <path d={graticule.major} strokeOpacity={isCompact ? 0.18 : 0.25} vectorEffect="non-scaling-stroke" />
        </g>
        <g
          transform={`translate(0 ${isCompact ? 1.8 : 3})`}
          opacity={isCompact ? 0.16 : 0.22}
          filter="url(#ss-map-extrusion-shadow)"
        >
          <path d={outline} transform={fitTransform} fill="#064e3b" />
        </g>
      </g>
    </svg>
  );
});
