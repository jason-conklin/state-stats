"use client";

import { useMemo } from "react";
import { describeCoverage, getYearPosition, getYearTicks } from "@/lib/timeline";

type Props = {
  /** The years with data, in ascending order. */
  years: number[];
  year: number;
  onYearChange: (year: number) => void;
  onDragStart: () => void;
};

const percent = (position: number) => `${position * 100}%`;

export function YearTimeline({ years, year, onYearChange, onDragStart }: Props) {
  const first = years[0];
  const last = years[years.length - 1];
  const coverage = useMemo(() => describeCoverage(years), [years]);
  const ticks = useMemo(() => (years.length ? getYearTicks(first, last) : []), [years.length, first, last]);

  const value = years.length ? Math.min(Math.max(year, first), last) : year;
  const position = getYearPosition(value, first, last);
  const hasData = years.includes(value);

  return (
    <div className="flex min-w-0 flex-1 gap-4">
      <div className="w-14 shrink-0">
        <p className="text-[11px] font-medium leading-4 text-ink-muted">Year</p>
        <p className="text-xl font-semibold leading-6 tracking-tight tabular-nums text-ink">
          {years.length ? value : "—"}
        </p>
      </div>

      <div className="@container/timeline min-w-0 flex-1">
        <p className={`truncate text-[11px] leading-4 ${hasData ? "text-ink-muted" : "font-medium text-amber-800"}`}>
          {hasData || !years.length ? (
            <>
              <span className="hidden @[13.5rem]/timeline:inline">Available data: </span>
              <span className="@[13.5rem]/timeline:hidden">Data: </span>
              {coverage}
            </>
          ) : (
            `No data for ${value}`
          )}
        </p>

        {years.length > 1 ? (
          <div className="relative -mb-1 h-8">
            <div className="absolute inset-x-0 top-2 h-[3px] overflow-hidden rounded-full bg-track" aria-hidden>
              <div className="h-full bg-accent" style={{ width: percent(position) }} />
            </div>

            <div className="absolute inset-x-0 top-[15px] select-none" aria-hidden>
              {ticks.map((tick, index) => (
                <span key={tick.year} className="absolute top-0" style={{ left: percent(getYearPosition(tick.year, first, last)) }}>
                  <span className={`absolute top-0 w-px -translate-x-1/2 ${tick.label ? "h-1.5 bg-ink-muted/60" : "h-1 bg-ink-muted/25"}`} />
                  {tick.label ? (
                    <span
                      className={`absolute top-[5px] text-[11px] leading-3 tabular-nums text-ink-muted ${
                        index === 0
                          ? "left-0"
                          : index === ticks.length - 1
                            ? "right-0"
                            : "hidden -translate-x-1/2 @[13.5rem]/timeline:block"
                      }`}
                    >
                      {tick.year}
                    </span>
                  ) : null}
                </span>
              ))}
            </div>

            <input
              type="range"
              min={first}
              max={last}
              step={1}
              value={value}
              onPointerDown={onDragStart}
              onChange={(event) => onYearChange(Number(event.target.value))}
              aria-label="Year"
              aria-valuetext={hasData ? String(value) : `${value}, no data`}
              data-empty={hasData ? undefined : ""}
              className="ss-year-slider"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
