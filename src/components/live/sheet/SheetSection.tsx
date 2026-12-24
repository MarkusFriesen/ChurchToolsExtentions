"use client";

import type { SongSection } from "@/lib/chordpro/parse";
import { useT } from "@/i18n/client";
import styles from "./ChordSheet.module.css";
import SheetLine from "./SheetLine";

/**
 * A section of the song. `data-block` marks where the song view may stop when it scrolls on (lib/client/scrollStep.ts);
 * the children of a block (heading, lines) are the finer stops for a block taller than the screen.
 */
export default function SheetSection({ section, chord }: { section: SongSection; chord: (c: string) => string }) {
  const t = useT();
  const chorus = section.kind === "chorus";
  if (section.recall) {
    return (
      <div className={`${styles.section} ${styles.chorus}`} data-block>
        <p className={`${styles.label} ${styles.recall}`}>{t.live.sheet.recall(section.label)}</p>
      </div>
    );
  }
  return (
    <div className={`${styles.section} ${chorus ? styles.chorus : ""}`} data-block>
      {section.label && <p className={styles.label}>{section.label}</p>}
      {section.lines.map((line, i) => <SheetLine key={i} line={line} chord={chord} />)}
    </div>
  );
}
