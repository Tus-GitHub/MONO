"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { EASE_OUT, onceInView, prefersReducedMotion } from "@/components/motion/motion-prefs";

type RevealTag = "div" | "ol" | "ul" | "section";

/**
 * Staggered scroll reveal for a list or grid (IntersectionObserver + Web Animations API).
 *
 * Server-rendered content stays fully visible: only children that start *below* the fold are
 * hidden after hydration, then rise in as they scroll into view. Nothing in the first screen
 * is delayed, so this never costs Largest Contentful Paint. Reduced motion skips it entirely.
 */
export function Reveal({
  as: Tag = "div",
  className,
  children,
  stagger = 60,
}: {
  as?: RevealTag;
  className?: string;
  children: ReactNode;
  /** Milliseconds between neighbouring items that enter together. */
  stagger?: number;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion()) return;
    const fold = window.innerHeight;
    const pending = Array.from(root.children).filter(
      (child): child is HTMLElement => child instanceof HTMLElement && child.getBoundingClientRect().top > fold,
    );
    if (pending.length === 0) return;

    // `data-reveal="wait"` lets CSS hold a tile's own entrance effects until it is revealed.
    const hide = (el: HTMLElement) => { el.style.opacity = "0"; el.style.transform = "translateY(0.875rem)"; el.dataset.reveal = "wait"; };
    const clear = (el: HTMLElement) => { el.style.opacity = ""; el.style.transform = ""; delete el.dataset.reveal; };
    pending.forEach(hide);

    let batch = 0;
    let batchTimer: ReturnType<typeof setTimeout> | undefined;
    const stop = onceInView(pending, (target) => {
      const el = target as HTMLElement;
      const delay = batch++ * stagger;
      batchTimer ??= setTimeout(() => { batch = 0; batchTimer = undefined; }, 120);
      // `fill: backwards` holds the hidden frame during the delay; inline styles are cleared at
      // once so the element's own CSS (e.g. hover lift) applies again when the animation ends.
      clear(el);
      el.animate(
        [{ opacity: 0, transform: "translateY(0.875rem)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 420, delay, easing: EASE_OUT, fill: "backwards" },
      );
    }, 0.15);

    return () => {
      stop();
      clearTimeout(batchTimer);
      pending.forEach(clear);
    };
  }, [stagger]);

  return (
    <Tag ref={ref as never} className={className}>
      {children}
    </Tag>
  );
}
