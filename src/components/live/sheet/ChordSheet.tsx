"use client";

import { memo, type ReactNode } from "react";
import { displayChord, type PreparedSong, type ResolvedKeys } from "@/lib/chordpro/sheet";
import { useT } from "@/i18n/client";
import styles from "./ChordSheet.module.css";
import SheetSection from "./SheetSection";

interface ChordSheetProps {
  prepared: PreparedSong | null;
  keys: ResolvedKeys | null;
  /** Shown instead of the song body, e.g. when the song has no ChordPro file. */
  notice?: ReactNode;
}

/** One song as a chord sheet. Title, key and the other details are in the song view's top bar and settings. */
function ChordSheet({ prepared, keys, notice }: ChordSheetProps) {
  const t = useT();
  const meta = prepared?.song.meta;
  const chord = (c: string) => (prepared ? displayChord(c, prepared, keys) : c);

  return (
    <article className={styles.sheet}>
      {notice ?? (
        <div>
          {prepared?.song.sections.map((s, i) => <SheetSection key={i} section={s} chord={chord} />)}
        </div>
      )}

      {(meta?.copyright || meta?.ccli) && (
        <footer className={styles.footer} data-block>
          {meta.copyright && <p>© {meta.copyright.replace(/^©\s*/, "")}</p>}
          {meta.ccli && <p>{t.live.sheet.ccli(meta.ccli)}</p>}
        </footer>
      )}
    </article>
  );
}

export default memo(ChordSheet);
