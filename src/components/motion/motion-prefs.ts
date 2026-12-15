/**
 * Shared settings for the scripted effects in this folder. They use the browser's own
 * IntersectionObserver and Web Animations API (no animation library), so they add almost
 * nothing to the bundle. The easing mirrors the `--ease-out` token in globals.css (the
 * animation API needs the literal value, not the CSS variable).
 */
export const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

/** Ease-out curve for values animated by hand (close to `EASE_OUT`). */
export const easeOut = (t: number) => 1 - (1 - t) ** 4;

/** True when the person asked their device for less motion (or there is no window). */
export function prefersReducedMotion(): boolean {
  return typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Calls `onEnter` once per element when it becomes visible, then stops watching it. */
export function onceInView(
  elements: Element[],
  onEnter: (element: Element) => void,
  threshold: number,
): () => void {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      onEnter(entry.target);
    }
  }, { threshold });
  elements.forEach((element) => observer.observe(element));
  return () => observer.disconnect();
}
