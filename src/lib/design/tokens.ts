/**
 * JS mirror of the design tokens defined in `src/app/globals.css`.
 *
 * CSS is the source of truth for anything that renders; import from here only when logic
 * needs a token value.
 */

/** Icon sizes in px. The `<Icon>` component's `size` keyword maps to these. */
export const ICON_SIZE = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
} as const;

export type IconSize = keyof typeof ICON_SIZE;
