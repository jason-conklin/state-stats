"use client";

import { Table2 } from "lucide-react";
import { memo, useRef } from "react";
import { MetricSelect, type MetricOption } from "@/components/controls/MetricSelect";
import { YearTimeline } from "./YearTimeline";

type Props = {
  metrics: MetricOption[];
  metricId: string;
  onMetricChange: (metricId: string) => void;
  years: number[];
  year: number;
  onYearChange: (year: number) => void;
  onYearDragStart: () => void;
  /** Undefined where the table is always on the page and the button only scrolls to it. */
  isTableOpen: boolean | undefined;
  onTableToggle: () => void;
};

/** One row where there is room for it. Otherwise the timeline gets a row of its own. */
export const MapToolbar = memo(function MapToolbar({
  metrics,
  metricId,
  onMetricChange,
  years,
  year,
  onYearChange,
  onYearDragStart,
  isTableOpen,
  onTableToggle,
}: Props) {
  const barRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="@container/toolbar mx-auto w-full max-w-[1040px]">
      <div
        ref={barRef}
        role="group"
        aria-label="Map controls"
        className="pointer-events-auto grid grid-cols-[minmax(0,1fr)_auto] rounded-xl border border-line bg-surface shadow-panel @[38rem]/toolbar:grid-cols-[19.5rem_minmax(0,1fr)_auto]"
      >
        <div className="min-w-0 p-1">
          <MetricSelect
            metrics={metrics}
            value={metricId}
            onChange={onMetricChange}
            variant="toolbar"
            anchorRef={barRef}
            className="h-full"
          />
        </div>

        <div className="order-last col-span-2 flex min-w-0 border-t border-line px-4 py-2 @[38rem]/toolbar:order-none @[38rem]/toolbar:col-span-1 @[38rem]/toolbar:border-x @[38rem]/toolbar:border-t-0 @[54rem]/toolbar:px-5">
          <YearTimeline years={years} year={year} onYearChange={onYearChange} onDragStart={onYearDragStart} />
        </div>

        <div className="border-l border-line p-1 @[38rem]/toolbar:border-l-0">
          <button
            type="button"
            onClick={onTableToggle}
            aria-pressed={isTableOpen}
            aria-label="Data table"
            title="Data table"
            className={`ss-control flex h-full min-w-12 items-center justify-center gap-2 px-3 text-sm font-medium @[54rem]/toolbar:px-4 ${
              isTableOpen ? "bg-accent-soft text-accent-strong hover:bg-accent-soft-active" : "text-ink"
            }`}
          >
            <Table2 className={`h-[18px] w-[18px] shrink-0 ${isTableOpen ? "" : "text-ink-muted"}`} aria-hidden />
            <span className="hidden whitespace-nowrap @[54rem]/toolbar:inline">Data table</span>
          </button>
        </div>
      </div>
    </div>
  );
});
