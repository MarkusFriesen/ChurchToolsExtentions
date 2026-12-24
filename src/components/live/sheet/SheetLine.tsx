import type { SongLine } from "@/lib/chordpro/parse";
import styles from "./ChordSheet.module.css";
import LyricsLine from "./LyricsLine";

const COMMENT_CLASS = { box: styles.commentBox, italic: styles.commentItalic };

/** One line of a section: lyrics, a tab, a comment or an empty line. */
export default function SheetLine({ line, chord }: { line: SongLine; chord: (c: string) => string }) {
  switch (line.type) {
    case "empty":
      return <div className={styles.empty} />;
    case "tab":
      return <div className={styles.tab} data-scroll-x>{line.text}</div>;
    case "comment": {
      const own = line.style === "box" || line.style === "italic" ? COMMENT_CLASS[line.style] : styles.comment;
      return <div><span className={own}>{line.text}</span></div>;
    }
    case "lyrics":
      return <LyricsLine segments={line.segments} chord={chord} />;
  }
}
