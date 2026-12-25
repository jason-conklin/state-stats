"use client";

import Image from "next/image";

const ANIMATION_FRAMES = [
  "/statestats-animation-frame1.png",
  "/statestats-animation-frame2.png",
  "/statestats-animation-frame3.png",
  "/statestats-animation-frame4.png",
  "/statestats_logo.png",
] as const;

const FRAME_INTERVAL_MS = 110;
const TOTAL_DURATION_MS = ANIMATION_FRAMES.length * FRAME_INTERVAL_MS;

/**
 * "hidden" takes the loader out of the page's layout, which also ends its animations. Its images stay
 * in the document, so they are ready for the next time.
 */
export type LoaderPhase = "visible" | "fading" | "hidden";

type Props = {
  phase?: LoaderPhase;
  /** Called when the fade has really finished, however busy the browser is with the new page. */
  onFadedOut?: () => void;
  message?: string;
};

export function StateStatsLoader({
  phase = "visible",
  onFadedOut,
  message = "Loading StateStats...",
}: Props) {
  return (
    <div
      aria-hidden={phase !== "visible"}
      className={`pointer-events-none fixed inset-0 z-[140] items-center justify-center bg-slate-50/72 backdrop-blur-sm transition-opacity duration-200 ${
        phase === "hidden" ? "hidden" : "flex"
      } ${phase === "visible" ? "opacity-100" : "opacity-0"}`}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && phase === "fading") onFadedOut?.();
      }}
    >
      <div
        role="status"
        aria-live="polite"
        className="ss-loader-pulse flex flex-col items-center gap-6 rounded-[32px] border border-white/75 bg-white/72 px-10 py-9 text-center shadow-[0_18px_48px_rgba(15,23,42,0.12)] sm:px-12 sm:py-10"
      >
        <div className="relative w-36 sm:w-44 md:w-52">
          {ANIMATION_FRAMES.map((src, index) => (
            <Image
              key={src}
              src={src}
              alt=""
              aria-hidden
              width={208}
              height={208}
              priority
              className={`ss-loader-frame absolute inset-0 h-auto w-full ${
                index === ANIMATION_FRAMES.length - 1 ? "ss-loader-frame-final" : ""
              }`}
              style={{
                animationDelay: `${index * FRAME_INTERVAL_MS}ms`,
                animationDuration: `${TOTAL_DURATION_MS}ms`,
              }}
              sizes="(max-width: 640px) 144px, (max-width: 768px) 176px, 208px"
            />
          ))}
          <div className="w-full pb-[100%]" aria-hidden />
        </div>
        <p className="text-lg font-medium tracking-[0.14em] text-slate-600 sm:text-xl md:text-2xl">
          {message}
        </p>
      </div>
    </div>
  );
}
