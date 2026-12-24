"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import { placeTooltip, type Box } from "./tooltipPlacement";

/**
 * Moves the tooltip with the pointer by writing its transform directly, so following the cursor
 * never renders React or reads layout. Sizes are cached and refreshed only when they change.
 */
export function useTooltipPosition(containerRef: RefObject<HTMLElement | null>) {
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const cursorRef = useRef({ x: 0, y: 0 });
  const sizeRef = useRef({ width: 0, height: 0 });
  const boundsRef = useRef<Box | null>(null);

  const place = useCallback(() => {
    const tooltip = tooltipRef.current;
    const container = containerRef.current;
    if (!tooltip || !container) return;

    if (!boundsRef.current) {
      const rect = container.getBoundingClientRect();
      boundsRef.current = {
        left: Math.max(0, rect.left),
        top: Math.max(0, rect.top),
        right: Math.min(window.innerWidth, rect.right),
        bottom: Math.min(window.innerHeight, rect.bottom),
      };
    }

    const { x, y } = placeTooltip(cursorRef.current, sizeRef.current, boundsRef.current);
    tooltip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }, [containerRef]);

  const moveTo = useCallback(
    (x: number, y: number) => {
      cursorRef.current = { x, y };
      place();
    },
    [place],
  );

  useEffect(() => {
    const tooltip = tooltipRef.current;
    const container = containerRef.current;
    if (!tooltip || !container) return;

    const forgetBounds = () => {
      boundsRef.current = null;
    };
    const containerObserver = new ResizeObserver(forgetBounds);
    const tooltipObserver = new ResizeObserver(() => {
      sizeRef.current = { width: tooltip.offsetWidth, height: tooltip.offsetHeight };
      place();
    });

    containerObserver.observe(container);
    tooltipObserver.observe(tooltip);
    window.addEventListener("resize", forgetBounds);
    window.addEventListener("scroll", forgetBounds, { capture: true, passive: true });
    return () => {
      containerObserver.disconnect();
      tooltipObserver.disconnect();
      window.removeEventListener("resize", forgetBounds);
      window.removeEventListener("scroll", forgetBounds, { capture: true });
    };
  }, [containerRef, place]);

  return { tooltipRef, moveTo };
}
