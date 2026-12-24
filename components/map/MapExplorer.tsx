"use client";

import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Legend } from "./Legend";
import { USChoropleth } from "./USChoropleth";
import { useMediaQuery } from "./useMediaQuery";
import { createMetricColorScale } from "@/lib/mapScales";
import { formatMetricValue } from "@/lib/format";
import type { MapGeometry } from "@/lib/mapGeometry";
import { placeLegend, type LegendLayout } from "@/lib/mapLayout";
import { StateInfo } from "@/lib/types";
import { DataTablePanel } from "./DataTablePanel";
import { MapToolbar } from "./MapToolbar";

type MetricData = {
  id: string;
  name: string;
  unit?: string | null;
  description?: string | null;
  sourceName?: string | null;
  category?: string | null;
  isDefault?: boolean | null;
  years: number[];
  minYear: number | null;
  maxYear: number | null;
  dataByYear: Record<number, Record<string, number | null>>;
  minValue: number | null;
  maxValue: number | null;
};

const NO_YEARS: number[] = [];

type Props = {
  metrics: MetricData[];
  defaultMetricId: string;
  defaultYear: number;
  states: StateInfo[];
  geometry: MapGeometry;
};

function getYearDomain(valuesForYear: Record<string, number | null> | undefined): [number, number] | null {
  if (!valuesForYear) return null;
  const vals = Object.values(valuesForYear).filter((v): v is number => typeof v === "number" && !Number.isNaN(v));
  if (!vals.length) return null;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) return null;
  return [min, max];
}

export function MapExplorer({ metrics, defaultMetricId, defaultYear, states, geometry }: Props) {
  const metricMap = useMemo(() => {
    const map = new Map<string, MetricData>();
    metrics.forEach((metric) => map.set(metric.id, metric));
    return map;
  }, [metrics]);

  const [selectedMetricId, setSelectedMetricId] = useState<string>(defaultMetricId);
  const [selectedYear, setSelectedYear] = useState<number>(defaultYear);
  const [pinnedStateId, setPinnedStateId] = useState<string | null>(null);
  const [isDraggingYear, setIsDraggingYear] = useState(false);
  const [isTableOpen, setIsTableOpen] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileDataTableRef = useRef<HTMLElement | null>(null);
  // Unknown until the map is measured, so the legend never shows in one place and jumps to another.
  const [legendLayout, setLegendLayout] = useState<LegendLayout | null>(null);
  // Null until the visitor opens or closes the legend. Until then it opens where it covers no states.
  const [legendChoice, setLegendChoice] = useState<boolean | null>(null);
  const isLegendOpen = legendChoice ?? !legendLayout?.coversMap;
  const legendWasDraggedRef = useRef(false);
  const dragRef = useRef<{ isDragging: boolean; didDrag: boolean; offsetX: number; offsetY: number }>({
    isDragging: false,
    didDrag: false,
    offsetX: 0,
    offsetY: 0,
  });
  const isWide = useMediaQuery("(min-width: 768px)", false);

  const selectedMetric = metricMap.get(selectedMetricId) ?? metrics[0];
  const valuesByStateId = useMemo(() => selectedMetric?.dataByYear[selectedYear] ?? {}, [selectedMetric, selectedYear]);

  const rankByStateId = useMemo(() => {
    const entries = Object.entries(valuesByStateId).filter(
      ([, value]) => value !== null && value !== undefined && !Number.isNaN(value),
    ) as [string, number][];
    const sorted = entries.sort((a, b) => b[1] - a[1]);
    const ranks: Record<string, number> = {};
    sorted.forEach(([stateId], index) => {
      ranks[stateId] = index + 1;
    });
    return ranks;
  }, [valuesByStateId]);

  const globalMin = selectedMetric?.minValue ?? null;
  const globalMax = selectedMetric?.maxValue ?? null;
  const yearDomain = useMemo(() => getYearDomain(selectedMetric?.dataByYear[selectedYear]), [selectedMetric, selectedYear]);
  const colorDomain = useMemo(() => {
    if (yearDomain) return yearDomain;
    if (globalMin !== null && globalMax !== null && globalMin !== globalMax) return [globalMin, globalMax] as [number, number];
    return null;
  }, [yearDomain, globalMin, globalMax]);

  const { colorScale, gradient, legendDomain, legendTicks, legendNote } = useMemo(() => {
    if (!colorDomain) {
      return {
        colorScale: null,
        gradient: "",
        legendDomain: null,
        legendTicks: undefined,
        legendNote: undefined,
      };
    }
    const scale = createMetricColorScale(
      selectedMetric?.id,
      colorDomain[0],
      colorDomain[1],
      Object.values(valuesByStateId),
    );
    return {
      colorScale: scale.colorScale,
      gradient: scale.gradient,
      legendDomain: scale.domain,
      legendTicks: scale.legendTicks,
      legendNote: scale.legendNote,
    };
  }, [colorDomain, selectedMetric?.id, valuesByStateId]);

  const pinnedCard = useMemo(() => {
    if (!pinnedStateId) return null;
    const state = states.find((s) => s.id === pinnedStateId);
    const value = valuesByStateId[pinnedStateId] ?? null;
    const rank = rankByStateId[pinnedStateId];
    return { state, value, rank };
  }, [pinnedStateId, states, valuesByStateId, rankByStateId]);

  const tableProps = useMemo(() => {
    const unit = selectedMetric?.unit ?? undefined;
    return {
      year: selectedYear,
      selectedMetricId: selectedMetric?.id ?? "",
      metricName: selectedMetric?.name,
      metricUnit: selectedMetric?.unit,
      rows: states.map((state) => {
        const value = valuesByStateId[state.id] ?? null;
        return {
          rank: rankByStateId[state.id] ?? null,
          stateId: state.id,
          stateName: state.name,
          value,
          displayValue: formatMetricValue(value, unit),
        };
      }),
    };
  }, [states, valuesByStateId, rankByStateId, selectedMetric, selectedYear]);
  // The map answers the slider first; the table catches up when the browser has time.
  const deferredTableProps = useDeferredValue(tableProps);

  const setTableOpen = useCallback((next: boolean) => {
    setIsTableOpen(next);
    window.dispatchEvent(new CustomEvent("statestats:table-toggle", { detail: { open: next } }));
  }, []);

  const handleMetricSelect = useCallback(
    (nextMetricId: string) => {
      setSelectedMetricId(nextMetricId);
      const nextMetric = metrics.find((metric) => metric.id === nextMetricId);
      const latestYearValue = nextMetric?.years[nextMetric.years.length - 1];
      if (typeof latestYearValue === "number") {
        setSelectedYear(latestYearValue);
      }
    },
    [metrics],
  );

  const handleStateClick = useCallback(
    (stateId: string) => {
      setPinnedStateId(stateId);
      setTableOpen(true);
    },
    [setTableOpen],
  );

  const handleViewMobileDataTable = useCallback(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    mobileDataTableRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }, []);

  const closeTable = useCallback(() => setTableOpen(false), [setTableOpen]);
  const startYearDrag = useCallback(() => setIsDraggingYear(true), []);
  const toggleTable = useCallback(() => {
    if (isWide) setTableOpen(!isTableOpen);
    else handleViewMobileDataTable();
  }, [isWide, isTableOpen, setTableOpen, handleViewMobileDataTable]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      if (!dragRef.current.isDragging || !mapContainerRef.current) return;
      const rect = mapContainerRef.current.getBoundingClientRect();
      const x = event.clientX - rect.left - dragRef.current.offsetX;
      const y = event.clientY - rect.top - dragRef.current.offsetY;
      const clampedX = Math.min(Math.max(0, x), rect.width - 180);
      const clampedY = Math.min(Math.max(0, y), rect.height - 100);
      dragRef.current.didDrag = true;
      legendWasDraggedRef.current = true;
      setLegendLayout((prev) => prev && { ...prev, x: clampedX, y: clampedY });
    };

    const handlePointerUp = () => {
      dragRef.current.isDragging = false;
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, []);

  useLayoutEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const updateLegend = () => {
      if (legendWasDraggedRef.current) return;
      const size = { width: container.clientWidth, height: container.clientHeight };
      const next = placeLegend(geometry.bounds, geometry.westernOutline, size);
      setLegendLayout((prev) =>
        prev && prev.x === next.x && prev.y === next.y && prev.coversMap === next.coversMap ? prev : next,
      );
    };

    updateLegend();
    const observer = new ResizeObserver(updateLegend);
    observer.observe(container);
    return () => observer.disconnect();
  }, [geometry]);

  useEffect(() => {
    if (!isDraggingYear) return;
    const stopDragging = () => setIsDraggingYear(false);
    window.addEventListener("pointerup", stopDragging);
    window.addEventListener("pointercancel", stopDragging);
    return () => {
      window.removeEventListener("pointerup", stopDragging);
      window.removeEventListener("pointercancel", stopDragging);
    };
  }, [isDraggingYear]);

  const startDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (!mapContainerRef.current || !legendLayout) return;
    const rect = mapContainerRef.current.getBoundingClientRect();
    dragRef.current.isDragging = true;
    dragRef.current.didDrag = false;
    dragRef.current.offsetX = event.clientX - rect.left - legendLayout.x;
    dragRef.current.offsetY = event.clientY - rect.top - legendLayout.y;
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
  };

  const handleLegendToggle = () => {
    if (dragRef.current.isDragging || dragRef.current.didDrag) {
      // Prevent toggling when the user just dragged.
      dragRef.current.didDrag = false;
      return;
    }
    setLegendChoice(!isLegendOpen);
  };

  // Close the data table when the sidebar expands.
  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ collapsed?: boolean }>).detail;
      if (detail && detail.collapsed === false) {
        setTableOpen(false);
      }
    };
    window.addEventListener("statestats:sidebar-toggle", handler as EventListener);
    return () => window.removeEventListener("statestats:sidebar-toggle", handler as EventListener);
  }, [setTableOpen]);

  return (
    // On phones the fixed header takes the first 3rem of the screen.
    <div className="w-full min-h-[calc(100svh-3rem)] sm:min-h-[100svh] bg-sky-100 md:h-[calc(100vh-0px)] md:min-h-0 md:bg-slate-50">
      <section className="relative w-full min-h-[calc(100svh-3rem)] sm:min-h-[100svh] md:h-full md:min-h-0">
        <div
          className={`relative flex min-h-[calc(100svh-3rem)] w-full sm:min-h-[100svh] flex-col overflow-clip ss-water transition-[padding] duration-200 motion-reduce:transition-none md:h-[calc(100vh-0px)] md:min-h-0 ${
            isTableOpen ? "md:pr-[392px]" : "md:pr-0"
          }`}
        >
          <div
            // Next to the table there is only room to float over the map on the widest screens.
            className={`pointer-events-none relative z-20 w-full p-3 transition-[padding] duration-200 motion-reduce:transition-none ${
              isTableOpen ? "xl:absolute xl:inset-x-0 xl:top-0 xl:pr-[404px]" : "md:absolute md:inset-x-0 md:top-0"
            }`}
          >
            <MapToolbar
              metrics={metrics}
              metricId={selectedMetric?.id ?? ""}
              onMetricChange={handleMetricSelect}
              years={selectedMetric?.years ?? NO_YEARS}
              year={selectedYear}
              onYearChange={setSelectedYear}
              onYearDragStart={startYearDrag}
              isTableOpen={isWide ? isTableOpen : undefined}
              onTableToggle={toggleTable}
            />
          </div>

          <div className="relative z-10 w-full flex-1 min-h-[68svh] bg-transparent sm:min-h-0" ref={mapContainerRef}>
            {colorScale ? (
              <div className="absolute inset-0">
                <USChoropleth
                  geometry={geometry}
                  valuesByStateId={valuesByStateId}
                  rankByStateId={rankByStateId}
                  stateCount={states.length}
                  unit={selectedMetric?.unit ?? undefined}
                  colorScale={colorScale}
                  selectedYear={selectedYear}
                  isDraggingYear={isDraggingYear}
                  pinnedStateId={pinnedStateId}
                  onStateClick={handleStateClick}
                />
              </div>
            ) : null}

            {/* Legend */}
            {legendLayout ? (
              <div
                // On phones it leaves room for the pinned state to its right.
                className="pointer-events-auto absolute z-10 w-[clamp(7.5rem,100vw-13rem,12rem)] sm:w-60 sm:max-w-full"
                style={{ left: legendLayout.x, top: legendLayout.y }}
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={handleLegendToggle}
                    onPointerDown={startDrag}
                    aria-expanded={isLegendOpen}
                    className="inline-flex cursor-grab touch-none items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-3 py-2 text-xs font-medium text-slate-700 shadow-sm backdrop-blur-sm hover:bg-white active:cursor-grabbing"
                  >
                    <span className="h-2 w-2 rounded-full bg-[color:var(--ss-green-mid)]" aria-hidden />
                    Legend {isLegendOpen ? "▾" : "▸"}
                  </button>
                  {isLegendOpen ? (
                    <div className="absolute left-0 top-full z-10 mt-2 w-full">
                      <Legend
                        scaleType="continuous"
                        unitLabel={selectedMetric?.unit ?? undefined}
                        gradient={gradient}
                        domain={legendDomain}
                        ticks={legendTicks}
                        note={legendNote}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Pinned */}
              <div className="pointer-events-auto absolute bottom-16 right-3 z-10 max-w-full sm:bottom-4 sm:right-4">
                {pinnedCard && pinnedCard.state ? (
                  <>
                    <div className="flex w-44 flex-col gap-1.5 rounded-xl border border-[color:var(--ss-green-mid)]/30 bg-white/95 p-2.5 text-xs shadow-md backdrop-blur sm:hidden">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Pinned</p>
                        <button
                          type="button"
                          aria-label="Unpin state"
                          onClick={() => setPinnedStateId(null)}
                          className="cursor-pointer text-sm leading-none text-slate-500 hover:text-slate-700"
                        >
                          ✕
                        </button>
                      </div>
                      <p className="min-w-0 truncate text-lg font-semibold leading-tight text-slate-950">
                        {pinnedCard.state.name}
                      </p>
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-base font-medium tabular-nums text-slate-800">
                          {formatMetricValue(pinnedCard.value, selectedMetric?.unit ?? undefined)}
                        </p>
                        {pinnedCard.rank ? (
                          <p className="whitespace-nowrap text-right text-xs tabular-nums text-slate-500">
                            Rank {pinnedCard.rank} / {states.length}
                          </p>
                        ) : (
                          <p className="whitespace-nowrap text-right text-xs text-slate-500">No data</p>
                        )}
                      </div>
                      <Link
                        href={`/graph?metric=${selectedMetric?.id ?? ""}&states=${pinnedCard.state.abbreviation ?? pinnedCard.state.id}&startYear=${selectedYear}&endYear=${selectedYear}`}
                        className="ml-auto inline-flex shrink-0 rounded-full border border-[color:var(--ss-green)] px-3 py-1 text-[10px] font-medium leading-tight text-[color:var(--ss-green)] hover:bg-[color:var(--ss-green-light)]"
                      >
                        Add to compare
                      </Link>
                    </div>
                    <div className="hidden w-64 flex-col gap-1 rounded-xl border border-[color:var(--ss-green-mid)]/30 bg-white/95 p-3 text-xs shadow-md backdrop-blur sm:flex">
                      <div className="flex items-start justify-between gap-1">
                        <p className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Pinned</p>
                        <button
                          type="button"
                          aria-label="Unpin state"
                          onClick={() => setPinnedStateId(null)}
                          className="cursor-pointer text-xs leading-none text-slate-500 hover:text-slate-700"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="flex items-end justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">{pinnedCard.state.name}</p>
                          <p className="text-[10px] text-slate-700">
                            {formatMetricValue(pinnedCard.value, selectedMetric?.unit ?? undefined)}
                          </p>
                          {pinnedCard.rank ? (
                            <p className="text-[11px] text-slate-500">Rank {pinnedCard.rank} / {states.length}</p>
                          ) : (
                            <p className="text-[11px] text-slate-500">No data</p>
                          )}
                        </div>
                        <Link
                          href={`/graph?metric=${selectedMetric?.id ?? ""}&states=${pinnedCard.state.abbreviation ?? pinnedCard.state.id}&startYear=${selectedYear}&endYear=${selectedYear}`}
                          className="shrink-0 rounded-md border border-[color:var(--ss-green)] px-2 py-0.5 text-[9px] font-medium leading-tight text-[color:var(--ss-green)] hover:bg-[color:var(--ss-green-light)]"
                        >
                          Add to compare
                        </Link>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="hidden sm:block w-64 rounded-lg border border-dashed border-[color:var(--ss-green-mid)]/50 bg-white/90 p-3 text-xs text-slate-600 shadow-sm backdrop-blur opacity-70">
                    Click a state on the map to pin it.
                  </div>
                )}
              </div>

              <div className="pointer-events-auto absolute bottom-4 left-1/2 z-10 -translate-x-1/2 sm:hidden">
                <button
                  type="button"
                  onClick={handleViewMobileDataTable}
                  className="inline-flex items-center gap-2 rounded-full border border-white/50 bg-white/35 px-4 py-2 text-sm font-medium text-slate-700 shadow-[0_1px_8px_rgba(15,23,42,0.06)] backdrop-blur-[2px] transition hover:bg-white/50 active:scale-[0.98] active:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                >
                  <span>View data table</span>
                  <ArrowDown className="h-4 w-4 shrink-0" aria-hidden />
                </button>
              </div>
            </div>
        </div>

        {/* Below the map on small screens, an overlay on wide ones */}
        {isWide ? (
          <DataTablePanel
            {...deferredTableProps}
            variant="overlay"
            metrics={metrics}
            onMetricChange={handleMetricSelect}
            selectedStateId={pinnedStateId}
            isOpen={isTableOpen}
            onClose={closeTable}
          />
        ) : (
          <section
            ref={mobileDataTableRef}
            className="relative z-10 -mt-px w-full scroll-mt-20 px-3 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-5 sm:p-0 md:hidden"
          >
            <DataTablePanel
              {...deferredTableProps}
              variant="inline"
              metrics={metrics}
              onMetricChange={handleMetricSelect}
              selectedStateId={pinnedStateId}
            />
          </section>
        )}
      </section>
    </div>
  );
}
