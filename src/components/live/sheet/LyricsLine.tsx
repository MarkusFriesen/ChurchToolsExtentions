import { BAR_MARK, type ChordSegment } from "@/lib/chordpro/parse";
import { toWords } from "@/lib/chordpro/words";
import styles from "./ChordSheet.module.css";

interface LyricsLineProps {
  segments: ChordSegment[];
  /** A chord as this device shows it. */
  chord: (c: string) => string;
}

/** A line of lyrics with its chords above the syllables. */
export default function LyricsLine({ segments, chord }: LyricsLineProps) {
  if (!segments.some((s) => s.chord)) {
    const text = segments.map((s) => s.text).join("");
    return <div className={styles.line}><span className={styles.lyric}>{text}</span></div>;
  }
  const lyricsEmpty = segments.every((s) => !s.text.trim());
  return (
    <div className={`${styles.line} ${styles.lineWithChords}`}>
      {toWords(segments).map((word, wi) => (
        <span className={styles.word} key={wi}>
          {word.map((p, pi) => (
            <span className={styles.piece} key={pi}>
              {p.chord && BAR_MARK.test(p.chord)
                ? <span className={`${styles.chord} ${styles.bar}`}>{p.chord}</span>
                : <span className={styles.chord}>{p.chord ? chord(p.chord) : " "}</span>}
              {!lyricsEmpty && <span className={styles.lyric}>{p.text}</span>}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}
