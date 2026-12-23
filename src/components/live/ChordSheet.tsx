"use client";

import { memo, type ReactNode } from "react";
import type { ChordSegment, SongLine, SongSection } from "@/lib/chordpro/parse";
import { displayChord, type PreparedSong, type ResolvedKeys } from "@/lib/chordpro/sheet";
import { useT } from "@/i18n/client";
import styles from "./ChordSheet.module.css";

interface Piece { chord: string | null; text: string }

/**
 * Groups the chord/text segments of a line into words, so a line only wraps between words (never inside a word
 * whose syllables carry different chords). A word ends after its trailing space.
 */
function toWords(segments: ChordSegment[]): Piece[][] {
  const words: Piece[][] = [];
  let word: Piece[] = [];
  for (const seg of segments) {
    const tokens = seg.text === "" ? [""] : (seg.text.match(/\s+|\S+\s*/g) ?? [""]);
    tokens.forEach((token, i) => {
      word.push({ chord: i === 0 ? seg.chord : null, text: token });
      if (/\s$/.test(token)) {
        words.push(word);
        word = [];
      }
    });
  }
  if (word.length) words.push(word);
  return words;
}

/** Bar lines and repeat signs written in chord brackets ([|], [||], [|:], [:|], [%], [/]): notation, not a chord. */
const BAR_MARK = /^[|:.%/\s]+$/;

function Line({ line, chord }: { line: SongLine; chord: (c: string) => string }) {
  switch (line.type) {
    case "empty":
      return <div className={styles.empty} />;
    case "tab":
      return <div className={styles.tab} data-scroll-x>{line.text}</div>;
    case "comment": {
      const cls = line.style === "box" ? styles.commentBox : line.style === "italic" ? styles.commentItalic : styles.comment;
      return <div><span className={cls}>{line.text}</span></div>;
    }
    case "lyrics": {
      const hasChords = line.segments.some((s) => s.chord);
      if (!hasChords) {
        return <div className={styles.line}><span className={styles.lyric}>{line.segments.map((s) => s.text).join("")}</span></div>;
      }
      const lyricsEmpty = line.segments.every((s) => !s.text.trim());
      return (
        <div className={`${styles.line} ${styles.lineWithChords}`}>
          {toWords(line.segments).map((word, wi) => (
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
  }
}

/**
 * A section of the song. `data-block` marks where the song view may stop when it scrolls on (LiveSetlistView); the
 * children of a block (heading, lines) are the finer stops for a block taller than the screen.
 */
function Section({ section, chord }: { section: SongSection; chord: (c: string) => string }) {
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
      {section.lines.map((line, i) => <Line key={i} line={line} chord={chord} />)}
    </div>
  );
}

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
          {prepared?.song.sections.map((s, i) => <Section key={i} section={s} chord={chord} />)}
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
