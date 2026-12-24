// Bluetooth footswitches and page turners look like a keyboard to the browser.

/**
 * Keys that move on / back (scroll a screen, or go to the next song). Bluetooth page turners send one of these pairs,
 * depending on their mode. Safari on iPad has reported the arrow and page keys as "UIKeyInput…" names; keyCode covers
 * older browsers.
 */
const NEXT_KEYS = new Set([
  "ArrowRight", "ArrowDown", "PageDown", " ", "Spacebar", "MediaTrackNext",
  "UIKeyInputRightArrow", "UIKeyInputDownArrow", "UIKeyInputPageDown",
]);
const PREV_KEYS = new Set([
  "ArrowLeft", "ArrowUp", "PageUp", "MediaTrackPrevious",
  "UIKeyInputLeftArrow", "UIKeyInputUpArrow", "UIKeyInputPageUp",
]);
const NEXT_KEY_CODES = new Set([32, 34, 39, 40]);
const PREV_KEY_CODES = new Set([33, 37, 38]);

/** Which way a key turns: 1 on, -1 back, 0 not a turning key. */
export function keyDirection(e: KeyboardEvent): 1 | -1 | 0 {
  const space = e.key === " " || e.key === "Spacebar" || (!e.key && e.keyCode === 32);
  if (space) return e.shiftKey ? -1 : 1;
  if (NEXT_KEYS.has(e.key)) return 1;
  if (PREV_KEYS.has(e.key)) return -1;
  // only when the browser gives no usable key name
  if (!e.key || e.key === "Unidentified") {
    if (NEXT_KEY_CODES.has(e.keyCode)) return 1;
    if (PREV_KEY_CODES.has(e.keyCode)) return -1;
  }
  return 0;
}
