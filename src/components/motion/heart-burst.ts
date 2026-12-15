import { EASE_OUT, prefersReducedMotion } from "@/components/motion/motion-prefs";

const HEART_PATH =
  "M12 19.5S4 14.5 4 9.2A4.2 4.2 0 0 1 8.2 5c1.9 0 3.1 1 3.8 2.1C12.7 6 13.9 5 15.8 5A4.2 4.2 0 0 1 20 9.2c0 5.3-8 10.3-8 10.3Z";
const COUNT = 6;

/**
 * A few small hearts float up and fade from `anchor` when something is favourited.
 * Purely decorative: inert, hidden from assistive tech, removed when done, skipped for
 * reduced motion. Colour follows the anchor's `currentColor` (the primary token).
 */
export function burstHearts(anchor: HTMLElement) {
  if (prefersReducedMotion()) return;
  // Anchor the layer to the button without overriding a caller's `absolute` placement.
  const restorePosition = getComputedStyle(anchor).position === "static" ? anchor.style.position : null;
  if (restorePosition !== null) anchor.style.position = "relative";
  const layer = document.createElement("span");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:visible";
  anchor.appendChild(layer);

  const runs = Array.from({ length: COUNT }, (_, i) => {
    const heart = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    heart.setAttribute("viewBox", "0 0 24 24");
    heart.setAttribute("fill", "currentColor");
    heart.style.cssText = "position:absolute;left:50%;top:50%;width:0.6rem;height:0.6rem;margin:-0.3rem 0 0 -0.3rem";
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", HEART_PATH);
    heart.appendChild(path);
    layer.appendChild(heart);

    // Fan the hearts across the upper half, each drifting a slightly different distance.
    const angle = (-150 + (120 / (COUNT - 1)) * i) * (Math.PI / 180);
    const distance = 1.3 + (i % 3) * 0.35;
    const x = `${(Math.cos(angle) * distance).toFixed(2)}rem`;
    const y = `${(Math.sin(angle) * distance).toFixed(2)}rem`;
    return heart.animate(
      [
        { transform: "translate(0, 0) scale(0.4)", opacity: 0 },
        { transform: `translate(${x}, ${y}) scale(1)`, opacity: 1 },
        { transform: `translate(${x}, ${y}) scale(0.6)`, opacity: 0 },
      ],
      { duration: 700, delay: i * 25, easing: EASE_OUT, fill: "both" },
    );
  });

  void Promise.all(runs.map((run) => run.finished)).finally(() => {
    layer.remove();
    if (restorePosition !== null) anchor.style.position = restorePosition;
  });
}
