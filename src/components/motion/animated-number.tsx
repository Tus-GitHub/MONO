"use client";

import { useEffect, useRef } from "react";

import { easeOut, onceInView, prefersReducedMotion } from "@/components/motion/motion-prefs";

/**
 * A number that counts up from zero the first time it scrolls into view
 * (IntersectionObserver + an animation-frame loop; no animation library).
 *
 * The server renders the final value, so the figure is correct without JavaScript and for
 * screen readers. Only the existing text node is rewritten (never replaced), so React keeps
 * ownership of it. Reduced motion shows the final value straight away.
 */
export function AnimatedNumber({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const text = value.toFixed(decimals);

  useEffect(() => {
    const el = ref.current;
    const node = el?.firstChild;
    if (!el || !(node instanceof Text) || prefersReducedMotion() || value === 0) return;
    let raf = 0;
    const stop = onceInView([el], () => {
      const duration = Math.min(1400, 600 + Math.log10(Math.abs(value) + 1) * 350);
      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - start) / duration);
        node.nodeValue = progress < 1 ? (value * easeOut(progress)).toFixed(decimals) : text;
        if (progress < 1) raf = requestAnimationFrame(step);
      };
      node.nodeValue = (0).toFixed(decimals);
      raf = requestAnimationFrame(step);
    }, 0.6);
    return () => {
      stop();
      cancelAnimationFrame(raf);
      node.nodeValue = text;
    };
  }, [value, decimals, text]);

  return (
    <span ref={ref} className="tabular-nums">
      {text}
    </span>
  );
}
