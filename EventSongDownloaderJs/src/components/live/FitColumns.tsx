"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import styles from "./FitColumns.module.css";

interface Props {
  /** Text size of the sheet in px (the gap between columns grows with it). */
  textSize: number;
  /** Room for the sheet on the screen. */
  width: number;
  height: number;
  /** Changes whenever the sheet's content changes (song, key), so it is measured again. */
  layoutKey: string;
  children: ReactNode;
}

/**
 * Lays a chord sheet out in columns, side by side, when it is taller than the screen but then fits on it: on a wide
 * screen (an iPad in landscape, a laptop) a song needs no scrolling at all. A column is never narrower than the
 * sheet's widest line, so no line wraps that would not wrap anyway; sections keep together (break-inside in
 * ChordSheet.module.css). If no number of columns fits, the sheet stays one column and scrolls.
 *
 * The layout is set on the element directly (measuring needs to try it out), so React never re-renders for it.
 */
export function FitColumns({ textSize, width, height, layoutKey, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;

    const reset = () => {
      const s = el.style;
      s.columnCount = s.columnGap = s.columnFill = s.columnRule = s.height = s.width = s.maxWidth = "";
      el.dataset.columns = "1";
    };

    const fit = () => {
      if (cancelled) return;
      reset();
      if (width <= 0 || height <= 0 || el.scrollHeight <= height + 1) return;
      const s = el.style;
      const gap = Math.round(textSize * 1.6);

      // the widest line, unwrapped
      s.maxWidth = "none";
      s.width = "max-content";
      const natural = el.getBoundingClientRect().width;
      s.width = "";

      for (let n = 2; n * natural + (n - 1) * gap <= width; n++) {
        s.columnCount = String(n);
        s.columnGap = `${gap}px`;
        s.columnFill = "auto";
        s.height = `${height}px`;
        // what does not fit runs into extra columns to the right
        if (el.scrollWidth <= el.clientWidth + 1) {
          s.columnRule = "1px solid #e3e3e5";
          el.dataset.columns = String(n);
          return;
        }
      }
      reset();
    };

    fit();
    // the web font changes the widths once it is there
    void document.fonts?.ready.then(fit);
    return () => { cancelled = true; };
  }, [textSize, width, height, layoutKey]);

  return <div ref={ref} className={styles.fit}>{children}</div>;
}
