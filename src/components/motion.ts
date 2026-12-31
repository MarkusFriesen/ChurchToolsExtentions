// Motion that more than one part of the app uses, as styles for `sx`.

/** Media query of people who asked their system for less motion. */
export const REDUCED_MOTION = "@media (prefers-reduced-motion: reduce)";

/** Arrives fast and settles gently. */
export const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";

/** Something goes on right now. */
export const PULSE = {
  animation: "running-pulse 1.4s ease-in-out infinite alternate",
  "@keyframes running-pulse": { from: { opacity: 1 }, to: { opacity: 0.3 } },
  [REDUCED_MOTION]: { animation: "none" },
};
