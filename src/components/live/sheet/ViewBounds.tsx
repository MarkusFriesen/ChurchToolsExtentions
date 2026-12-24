"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { songLines, type ViewBound } from "@/lib/client/liveSync/pages";
import { useT } from "@/i18n/client";
import styles from "./ViewBounds.module.css";

interface Mark { x: number; y: number }

/**
 * Faint name badges that hang from the right edge where the screens of the others start (`upper`) and end (`lower`,
 * Live sync), kept small so they do not distract from the song. They scroll with the sheet; the parent is the
 * positioned element around it.
 */
export function ViewBounds({ upper, lower }: { upper: ViewBound | null; lower: ViewBound | null }) {
  const t = useT().live.setlist;
  const ref = useRef<HTMLDivElement>(null);
  const [marks, setMarks] = useState<{ upper: Mark | null; lower: Mark | null }>({ upper: null, lower: null });
  const upperLine = upper?.line ?? -1;
  const lowerLine = lower?.line ?? -1;

  useLayoutEffect(() => {
    const sheet = ref.current?.parentElement;
    const slot = sheet?.parentElement;
    if (!sheet || !slot) return;
    const measure = () => {
      const base = sheet.getBoundingClientRect();
      const rects = songLines(sheet).els.map((el) => el.getBoundingClientRect());
      const lastColumn = Math.max(...rects.map((r) => r.right));
      const gap = parseFloat(getComputedStyle(sheet.firstElementChild ?? sheet).columnGap) || 0;
      const screenEdge = slot.getBoundingClientRect().left + slot.clientWidth;
      const mark = (line: number, edge: "top" | "bottom"): Mark | null => {
        const r = rects[line];
        if (!r) return null;
        // the edge of the screen, or the rule between two columns
        const x = r.right < lastColumn - 1 ? r.right + gap / 2 : screenEdge;
        return { x: x - base.left, y: r[edge] - base.top };
      };
      setMarks({ upper: mark(upperLine, "top"), lower: mark(lowerLine, "bottom") });
    };
    measure();
    // text size, key, columns, rotation
    const observer = new ResizeObserver(measure);
    observer.observe(sheet);
    if (sheet.firstElementChild) observer.observe(sheet.firstElementChild);
    return () => observer.disconnect();
  }, [upperLine, lowerLine]);

  const names = (b: ViewBound) => (b.names.length > 2 ? `${b.names.slice(0, 2).join(", ")} +${b.names.length - 2}` : b.names.join(", "));
  const badge = (mark: Mark | null, bound: ViewBound | null, edge: "upper" | "lower", text: (names: string) => string) =>
    mark && bound && (
      <span role="note" aria-label={text(names(bound))} className={`${styles.badge} ${styles[edge]}`} data-bound={edge} style={{ left: mark.x, top: mark.y }}>
        {names(bound)}
      </span>
    );

  return (
    <div ref={ref} className={styles.layer}>
      {badge(marks.upper, upper, "upper", t.seenFrom)}
      {badge(marks.lower, lower, "lower", t.seenTo)}
    </div>
  );
}
