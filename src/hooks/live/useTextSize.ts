"use client";

import { useDevicePref } from "./useDevicePref";

const TEXT_SIZES = [14, 16, 18, 20, 22, 25, 28, 32];
const DEFAULT_TEXT_SIZE = 18;

export type TextSize = ReturnType<typeof useTextSize>;

/** The text size of the chord sheets on this device. */
export function useTextSize() {
  const [textSize, setTextSize] = useDevicePref<number>("textSize", DEFAULT_TEXT_SIZE);

  const changeTextSize = (step: -1 | 1) => {
    const i = Math.max(0, Math.min(TEXT_SIZES.length - 1, TEXT_SIZES.indexOf(textSize) + step));
    setTextSize(TEXT_SIZES[i]);
  };

  return {
    textSize,
    changeTextSize,
    canShrink: textSize > TEXT_SIZES[0],
    canGrow: textSize < TEXT_SIZES[TEXT_SIZES.length - 1],
  };
}
