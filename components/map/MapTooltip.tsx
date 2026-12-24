import { memo, type Ref } from "react";

type Props = {
  ref: Ref<HTMLDivElement>;
  isVisible: boolean;
  stateName: string;
  value: string;
  rank?: number;
  stateCount: number;
};

/** Stays mounted and only fades, so its position never has to be animated. See useTooltipPosition. */
export const MapTooltip = memo(function MapTooltip({ ref, isVisible, stateName, value, rank, stateCount }: Props) {
  return (
    <div
      ref={ref}
      data-map-tooltip
      aria-hidden="true"
      className={`pointer-events-none fixed left-0 top-0 z-20 w-28 rounded-lg border border-slate-200 bg-white p-1.5 shadow-[0_6px_16px_rgba(0,0,0,0.10)] transition-opacity duration-100 ease-out will-change-transform motion-reduce:transition-none sm:w-56 sm:rounded-xl sm:p-3 sm:shadow-[0_8px_20px_rgba(0,0,0,0.12)] ${
        isVisible ? "opacity-100" : "opacity-0"
      }`}
    >
      <p className="truncate text-[11px] font-semibold leading-tight text-slate-900 sm:text-base">{stateName}</p>
      <p className="mt-0.5 text-xs font-bold leading-tight tabular-nums text-emerald-700 sm:mt-1 sm:text-lg">{value}</p>
      <div className="my-1 h-px bg-slate-200 sm:my-2" />
      <p className="text-[9px] leading-tight tabular-nums text-slate-500 sm:text-xs">
        {rank ? `Rank ${rank} / ${stateCount}` : "No data"}
      </p>
    </div>
  );
});
