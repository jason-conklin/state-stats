"use client";

import { type ReactNode, type RefObject, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Banknote,
  BarChart3,
  Briefcase,
  Check,
  ChevronDown,
  CloudRain,
  Home,
  Snowflake,
  Thermometer,
  Tornado,
  UserRound,
  Users,
} from "lucide-react";

export type MetricOption = {
  id: string;
  name: string;
  unit?: string | null;
  category?: string | null;
};

type Props = {
  metrics: MetricOption[];
  value: string;
  onChange: (metricId: string) => void;
  className?: string;
  variant?: "default" | "stealthTitle" | "toolbar";
  /** What the menu lines up with, if not the button itself. */
  anchorRef?: RefObject<HTMLElement | null>;
  portal?: boolean;
  showLabel?: boolean;
  showCategoryChip?: boolean;
};

type DropdownPosition = {
  left: number;
  width: number;
  maxHeight: number;
  /** Distance from the top of the window, or from the bottom when the menu opens upwards. */
  top?: number;
  bottom?: number;
};

export type MetricGroup = "Weather" | "People" | "Money" | "Other";

type MetricGroupSection = {
  group: MetricGroup;
  metrics: Array<{ metric: MetricOption; index: number }>;
};

const DROPDOWN_VIEWPORT_PADDING = 12;
const DROPDOWN_VERTICAL_GAP = 8;
const DROPDOWN_MIN_WIDTH = 368;
const DROPDOWN_MAX_HEIGHT = 560;
/** Below this height the menu opens upwards if there is more room above. */
const DROPDOWN_COMFORTABLE_HEIGHT = 280;
const TYPEAHEAD_RESET_MS = 600;
const METRIC_GROUP_ORDER: MetricGroup[] = ["Money", "People", "Weather", "Other"];
const METRIC_GROUP_BY_ID: Record<string, MetricGroup> = {
  annual_precipitation: "Weather",
  annual_snowfall: "Weather",
  average_annual_temperature: "Weather",
  earthquake_count: "Weather",
  tornado_count: "Weather",
  population_total: "People",
  unemployment_rate: "People",
  median_age: "People",
  median_home_value: "Money",
  median_household_income: "Money",
};
const METRIC_ORDER_BY_ID: Record<string, number> = {
  annual_precipitation: 0,
  annual_snowfall: 1,
  average_annual_temperature: 2,
  earthquake_count: 3,
  tornado_count: 4,
  population_total: 5,
  unemployment_rate: 6,
  median_age: 7,
  median_home_value: 8,
  median_household_income: 9,
};

export function getMetricGroup(metricId: string): MetricGroup {
  return METRIC_GROUP_BY_ID[metricId] ?? "Other";
}

function buildMetricGroupSections(metrics: MetricOption[]): MetricGroupSection[] {
  const sortedMetrics = metrics
    .map((metric, originalIndex) => ({ metric, originalIndex }))
    .sort((left, right) => {
      const leftGroupIndex = METRIC_GROUP_ORDER.indexOf(getMetricGroup(left.metric.id));
      const rightGroupIndex = METRIC_GROUP_ORDER.indexOf(getMetricGroup(right.metric.id));

      if (leftGroupIndex !== rightGroupIndex) {
        return leftGroupIndex - rightGroupIndex;
      }

      const leftMetricIndex = METRIC_ORDER_BY_ID[left.metric.id] ?? Number.MAX_SAFE_INTEGER;
      const rightMetricIndex = METRIC_ORDER_BY_ID[right.metric.id] ?? Number.MAX_SAFE_INTEGER;

      if (leftMetricIndex !== rightMetricIndex) {
        return leftMetricIndex - rightMetricIndex;
      }

      return left.originalIndex - right.originalIndex;
    });

  const groupedMetrics = new Map<MetricGroup, MetricOption[]>();
  sortedMetrics.forEach(({ metric }) => {
    const group = getMetricGroup(metric.id);
    const groupMetrics = groupedMetrics.get(group) ?? [];
    groupMetrics.push(metric);
    groupedMetrics.set(group, groupMetrics);
  });

  let optionIndex = 0;
  return METRIC_GROUP_ORDER.flatMap((group) => {
    const groupMetrics = groupedMetrics.get(group);
    if (!groupMetrics?.length) return [];

    return [
      {
        group,
        metrics: groupMetrics.map((metric) => ({
          metric,
          index: optionIndex++,
        })),
      },
    ];
  });
}

function EarthquakeIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
      focusable="false"
    >
      <path d="M3 12h3l2-5 3 12 3-14 2 7h5" />
      <path d="M3 18h18" opacity="0.35" />
    </svg>
  );
}

export function getMetricIcon(metricId: string, className = "h-4 w-4"): ReactNode {
  switch (metricId) {
    case "median_household_income":
      return <Banknote className={className} aria-hidden />;
    case "median_home_value":
      return <Home className={className} aria-hidden />;
    case "population_total":
      return <Users className={className} aria-hidden />;
    case "unemployment_rate":
      return <Briefcase className={className} aria-hidden />;
    case "median_age":
      return <UserRound className={className} aria-hidden />;
    case "annual_precipitation":
      return <CloudRain className={className} aria-hidden />;
    case "annual_snowfall":
      return <Snowflake className={className} aria-hidden />;
    case "average_annual_temperature":
      return <Thermometer className={className} aria-hidden />;
    case "earthquake_count":
      return <EarthquakeIcon className={className} />;
    case "tornado_count":
      return <Tornado className={className} aria-hidden />;
    default:
      return <BarChart3 className={className} aria-hidden />;
  }
}

function getMetricMeta(metric: MetricOption): string {
  const parts = [metric.category, getUnitLabel(metric.unit)].filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(" · ") : "State-level metric";
}

const UNIT_LABELS: Record<string, string> = { in: "inches" };

function getUnitLabel(unit?: string | null): string {
  return unit ? (UNIT_LABELS[unit] ?? unit) : "";
}

function normalizePillLabel(rawValue: string): string {
  const cleaned = rawValue.replace(/[()]/g, "").trim();
  if (!cleaned) return "";

  const lower = cleaned.toLowerCase();
  if (lower.includes("%") || lower === "percent" || lower === "percentage") return "%";
  if (lower === "usd" || lower === "us dollars" || lower === "dollars" || lower === "$") return "USD";
  if (lower === "people" || lower === "person" || lower === "persons") return "PEOPLE";
  if (lower === "years" || lower === "year" || lower === "yrs") return "YEARS";

  return cleaned.toUpperCase();
}

function getUnitPillLabel(metric?: MetricOption): string | null {
  if (!metric) return null;

  if (metric.unit) {
    const normalizedUnit = normalizePillLabel(metric.unit);
    if (normalizedUnit) return normalizedUnit;
  }

  if (metric.category) {
    const normalizedCategory = normalizePillLabel(metric.category);
    if (normalizedCategory) return normalizedCategory;
  }

  return null;
}

export function MetricSelect({
  metrics,
  value,
  onChange,
  className,
  variant = "default",
  anchorRef,
  portal = true,
  showLabel = true,
  showCategoryChip = true,
}: Props) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isUsingKeyboard, setIsUsingKeyboard] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState<DropdownPosition | null>(null);
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const portalRef = useRef<HTMLDivElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const typeaheadRef = useRef({ text: "", at: 0 });

  const metricGroupSections = useMemo(() => buildMetricGroupSections(metrics), [metrics]);
  const orderedMetrics = useMemo(
    () => metricGroupSections.flatMap((section) => section.metrics.map(({ metric }) => metric)),
    [metricGroupSections],
  );
  const selectedIndex = useMemo(() => orderedMetrics.findIndex((metric) => metric.id === value), [orderedMetrics, value]);
  const selectedMetric = selectedIndex >= 0 ? orderedMetrics[selectedIndex] : orderedMetrics[0];
  const triggerPillLabel = useMemo(() => getUnitPillLabel(selectedMetric), [selectedMetric]);
  const isStealth = variant === "stealthTitle";
  const isToolbar = variant === "toolbar";

  const getDropdownPosition = useCallback((): DropdownPosition | null => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const anchor = anchorRef?.current?.getBoundingClientRect() ?? rect;

    const maxWidth = window.innerWidth - DROPDOWN_VIEWPORT_PADDING * 2;
    const width = Math.min(Math.max(rect.width, DROPDOWN_MIN_WIDTH), maxWidth);
    const maxLeft = window.innerWidth - DROPDOWN_VIEWPORT_PADDING - width;
    const left = Math.min(Math.max(DROPDOWN_VIEWPORT_PADDING, anchor.left), maxLeft);

    // Next to the button, and clear of the bar as well where the button is on its last row.
    const below = (anchor.bottom - rect.bottom < rect.height / 2 ? anchor.bottom : rect.bottom) + DROPDOWN_VERTICAL_GAP;
    const roomBelow = window.innerHeight - DROPDOWN_VIEWPORT_PADDING - below;
    const roomAbove = rect.top - DROPDOWN_VERTICAL_GAP - DROPDOWN_VIEWPORT_PADDING;
    if (roomBelow < DROPDOWN_COMFORTABLE_HEIGHT && roomAbove > roomBelow) {
      return {
        left,
        width,
        bottom: window.innerHeight - rect.top + DROPDOWN_VERTICAL_GAP,
        maxHeight: Math.min(DROPDOWN_MAX_HEIGHT, roomAbove),
      };
    }
    return { left, width, top: below, maxHeight: Math.min(DROPDOWN_MAX_HEIGHT, roomBelow) };
  }, [anchorRef]);

  const openMenu = (targetIndex: number) => {
    if (!orderedMetrics.length) return;
    const nextPosition = getDropdownPosition();
    if (!nextPosition) return;
    const bounded = Math.min(Math.max(targetIndex, 0), orderedMetrics.length - 1);
    setActiveIndex(bounded);
    setDropdownPosition(nextPosition);
    setIsOpen(true);
  };

  const closeMenu = () => {
    setIsOpen(false);
  };

  const selectByIndex = (index: number) => {
    const next = orderedMetrics[index];
    if (!next) return;
    onChange(next.id);
    setActiveIndex(index);
    closeMenu();
    triggerRef.current?.focus();
  };

  const goTo = (index: number) => {
    setActiveIndex(index);
    optionRefs.current[index]?.scrollIntoView({ block: "nearest" });
  };

  const moveActive = (delta: number) => {
    if (!orderedMetrics.length) return;
    goTo((activeIndex + delta + orderedMetrics.length) % orderedMetrics.length);
  };

  /** Typing "tor" goes to Tornado Count. Repeating a letter steps through the names it starts. */
  const typeahead = (key: string, now: number) => {
    const previous = now - typeaheadRef.current.at < TYPEAHEAD_RESET_MS ? typeaheadRef.current.text : "";
    const text = previous === key.toLowerCase() ? previous : previous + key.toLowerCase();
    typeaheadRef.current = { text, at: now };
    const count = orderedMetrics.length;
    const start = text.length === 1 ? activeIndex + 1 : activeIndex;
    for (let offset = 0; offset < count; offset += 1) {
      const index = (start + offset) % count;
      if (orderedMetrics[index].name.toLowerCase().startsWith(text)) return goTo(index);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      const rootContains = rootRef.current?.contains(target);
      const portalContains = portalRef.current?.contains(target);
      if (!rootContains && !portalContains) {
        closeMenu();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const nextPosition = getDropdownPosition();
      if (!nextPosition) {
        setIsOpen(false);
        return;
      }
      if ((listboxRef.current?.scrollHeight ?? 0) > nextPosition.maxHeight) {
        // End halfway through a row, which shows that there is more below.
        const middles = optionRefs.current.map((option) => (option ? option.offsetTop + option.offsetHeight / 2 : 0));
        nextPosition.maxHeight = Math.max(0, ...middles.filter((middle) => middle <= nextPosition.maxHeight));
      }
      setDropdownPosition((previous) => {
        if (
          previous &&
          previous.left === nextPosition.left &&
          previous.top === nextPosition.top &&
          previous.bottom === nextPosition.bottom &&
          previous.maxHeight === nextPosition.maxHeight &&
          previous.width === nextPosition.width
        ) {
          return previous;
        }
        return nextPosition;
      });
    };

    updatePosition();
    window.addEventListener("scroll", updatePosition, true);
    window.addEventListener("resize", updatePosition);
    return () => {
      window.removeEventListener("scroll", updatePosition, true);
      window.removeEventListener("resize", updatePosition);
    };
  }, [getDropdownPosition, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    // Right away, so that no key press can land on the button behind the open menu.
    listboxRef.current?.focus({ preventScroll: true });
    listboxRef.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [isOpen]);

  const dropdownContent = (
    <div
      id={listboxId}
      role="listbox"
      aria-label="Select metric"
      aria-activedescendant={orderedMetrics[activeIndex] ? `${listboxId}-option-${activeIndex}` : undefined}
      tabIndex={-1}
      ref={listboxRef}
      onKeyDown={(event) => {
        if (!orderedMetrics.length) return;
        setIsUsingKeyboard(true);
        if (event.key === "ArrowDown") {
          event.preventDefault();
          moveActive(1);
          return;
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          moveActive(-1);
          return;
        }
        if (event.key === "Home") {
          event.preventDefault();
          goTo(0);
          return;
        }
        if (event.key === "End") {
          event.preventDefault();
          goTo(orderedMetrics.length - 1);
          return;
        }
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          selectByIndex(activeIndex);
          return;
        }
        if (event.key === "Escape") {
          event.preventDefault();
          closeMenu();
          triggerRef.current?.focus();
          return;
        }
        if (event.key === "Tab") {
          // The menu sits at the end of the document, so Tab has to carry on from the button.
          closeMenu();
          triggerRef.current?.focus();
          return;
        }
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          typeahead(event.key, event.timeStamp);
        }
      }}
      style={{ maxHeight: portal ? dropdownPosition?.maxHeight : DROPDOWN_MAX_HEIGHT }}
      className="@container/menu overflow-y-auto overscroll-contain rounded-xl border border-line bg-white p-1.5 shadow-popover focus:outline-none"
    >
      {metricGroupSections.map((section, sectionIndex) => (
        <div
          key={section.group}
          role="group"
          aria-labelledby={`${listboxId}-group-${section.group.toLowerCase()}`}
          className={sectionIndex === 0 ? "" : "mt-1.5 border-t border-line pt-1.5"}
        >
          <div
            id={`${listboxId}-group-${section.group.toLowerCase()}`}
            className="px-2.5 pb-1 pt-1.5 text-[11px] font-medium leading-4 text-ink-muted"
          >
            {section.group}
          </div>
          {section.metrics.map(({ metric, index }) => {
            const isSelected = metric.id === value;
            const isActive = index === activeIndex;
            const background = isSelected
              ? isActive
                ? "bg-accent-soft-active"
                : "bg-accent-soft"
              : isActive
                ? "bg-slate-100"
                : "";
            return (
              <div
                key={metric.id}
                ref={(node) => {
                  optionRefs.current[index] = node;
                }}
                id={`${listboxId}-option-${index}`}
                role="option"
                aria-selected={isSelected}
                onMouseMove={() => {
                  setActiveIndex(index);
                  setIsUsingKeyboard(false);
                }}
                onClick={() => selectByIndex(index)}
                className={`flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 pointer-coarse:h-11 @[20rem]/menu:gap-3 ${background} ${
                  isActive && isUsingKeyboard ? "ring-2 ring-inset ring-accent" : ""
                }`}
              >
                <span className={`shrink-0 ${isSelected ? "text-accent" : "text-ink-muted"}`}>
                  {getMetricIcon(metric.id, "h-[18px] w-[18px]")}
                </span>
                <span
                  className={`shrink-0 text-sm font-medium ${isSelected ? "text-accent-strong" : "text-ink"}`}
                >
                  {metric.name}
                </span>
                <span className="min-w-0 flex-1 truncate text-right text-xs text-ink-muted">
                  <span className="@[21rem]/menu:hidden">{getUnitLabel(metric.unit)}</span>
                  <span className="hidden @[21rem]/menu:inline">{getMetricMeta(metric)}</span>
                </span>
                <span className="w-4 shrink-0">
                  {isSelected ? <Check className="h-4 w-4 text-accent" strokeWidth={2.5} aria-hidden /> : null}
                </span>
              </div>
            );
          })}
        </div>
      ))}
      {!metricGroupSections.length ? (
        <div className="px-3 py-2 text-sm text-slate-500">No metrics available</div>
      ) : null}
    </div>
  );

  const dropdownWrapperClass = portal
    ? ""
    : "absolute left-0 right-0 top-[calc(100%+0.5rem)] z-30";

  const dropdown =
    isOpen && dropdownPosition
      ? portal && typeof window !== "undefined"
        ? createPortal(
            <div ref={portalRef}>
              {/* The click that closes the menu should not also pin the state behind it. */}
              {isToolbar ? <div className="fixed inset-0 z-[9998]" aria-hidden onClick={closeMenu} /> : null}
              <div
                style={{
                  position: "fixed",
                  left: dropdownPosition.left,
                  top: dropdownPosition.top,
                  bottom: dropdownPosition.bottom,
                  width: dropdownPosition.width,
                  zIndex: 9999,
                }}
              >
                {dropdownContent}
              </div>
            </div>,
            document.body,
          )
        : (
            <div ref={portalRef} className={dropdownWrapperClass}>
              {dropdownContent}
            </div>
          )
      : null;

  return (
    <div className={className} ref={rootRef}>
      <div className={`relative w-full ${isToolbar ? "h-full" : ""}`}>
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-label={isStealth ? "Change metric" : undefined}
          onClick={() => {
            setIsUsingKeyboard(false);
            if (isOpen) closeMenu();
            else openMenu(selectedIndex >= 0 ? selectedIndex : 0);
          }}
          onKeyDown={(event) => {
            if (!orderedMetrics.length) return;
            setIsUsingKeyboard(true);
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (!isOpen) {
                openMenu(selectedIndex >= 0 ? selectedIndex : 0);
              } else {
                moveActive(event.key === "ArrowDown" ? 1 : -1);
              }
              return;
            }
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              if (!isOpen) {
                openMenu(selectedIndex >= 0 ? selectedIndex : 0);
              } else {
                selectByIndex(activeIndex);
              }
            }
            if (event.key === "Escape" && isOpen) {
              event.preventDefault();
              closeMenu();
            }
          }}
          className={
            isToolbar
              ? "ss-control flex h-full min-h-[3.25rem] w-full items-center gap-2 px-2.5 text-left @[22.5rem]/toolbar:gap-3 @[22.5rem]/toolbar:px-3"
              : isStealth
              ? `group inline-flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-lg border text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
                  isOpen
                    ? "border-slate-200/80 bg-slate-900/5 px-2 py-1"
                    : "border-transparent bg-transparent px-1 py-0.5 hover:border-slate-200/80 hover:bg-slate-900/5 hover:px-2 hover:py-1 focus-visible:border-slate-200/80 focus-visible:bg-slate-900/5 focus-visible:px-2 focus-visible:py-1"
                }`
              : "group flex w-full cursor-pointer items-center justify-between gap-3 rounded-full border border-slate-200 bg-white/85 px-3 py-2 text-left shadow-[0_6px_16px_rgba(0,0,0,0.07)] backdrop-blur-sm transition-colors duration-150 hover:border-slate-300 hover:bg-white/95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
          }
        >
          {isToolbar ? (
            <>
              <span className="shrink-0 text-accent">{getMetricIcon(selectedMetric?.id ?? "", "h-5 w-5")}</span>
              <span className="@container/metric min-w-0 flex-1">
                <span className="block text-[11px] font-medium leading-4 text-ink-muted">Metric</span>
                {/* On the same baseline as the year. Each step is where the longest name fits: first on
                    one line instead of two, then with its unit. */}
                <span className="flex min-h-7 items-center gap-1.5 @[12.125rem]/metric:items-baseline @[12.125rem]/metric:pt-1">
                  <span className="line-clamp-2 min-w-0 text-sm font-semibold leading-4 text-ink @[12.125rem]/metric:line-clamp-1 @[12.125rem]/metric:leading-5">{selectedMetric?.name ?? "Select metric"}</span>
                  <span className="hidden shrink-0 text-xs text-ink-muted @[13.25rem]/metric:inline">{getUnitLabel(selectedMetric?.unit)}</span>
                </span>
              </span>
            </>
          ) : (
          <span className="min-w-0">
            {showLabel ? (
              <span className="block text-[10px] font-semibold uppercase tracking-[0.24em] text-slate-500">Metric</span>
            ) : null}
            <span className={`flex min-w-0 items-center gap-1.5 ${showLabel ? "mt-0.5" : ""}`}>
              <span
                className={
                  isStealth
                    ? "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-slate-200/70 text-slate-600"
                    : "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"
                }
              >
                {getMetricIcon(selectedMetric?.id ?? "", isStealth ? "h-3 w-3" : "h-4 w-4")}
              </span>
              <span
                className={
                  isStealth
                    ? "min-w-0 flex-1 text-base font-semibold leading-tight text-slate-900"
                    : "truncate text-sm font-medium text-slate-900"
                }
              >
                {selectedMetric?.name ?? "Select metric"}
              </span>
              {showCategoryChip && triggerPillLabel ? (
                <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 sm:inline-flex">
                  {triggerPillLabel}
                </span>
              ) : null}
            </span>
          </span>
          )}
          <ChevronDown
            className={
              isToolbar
                ? `h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`
                : isStealth
                ? `h-3.5 shrink-0 text-slate-500 transition-all duration-150 ${
                    isOpen ? "ml-1 w-3.5 opacity-100 scale-100 rotate-180" : "ml-0 w-0 opacity-0 scale-90"
                  } group-hover:ml-1 group-hover:w-3.5 group-hover:opacity-100 group-hover:scale-100 group-focus-visible:ml-1 group-focus-visible:w-3.5 group-focus-visible:opacity-100 group-focus-visible:scale-100`
                : `h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`
            }
            aria-hidden
          />
        </button>
        {dropdown}
      </div>
    </div>
  );
}
