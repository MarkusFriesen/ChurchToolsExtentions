"use client";

import { useMemo } from "react";
import { highlightChordPro, type TokenKind } from "@/lib/chordpro/highlight";
import styles from "./ChordProSource.module.css";

const TOKEN_CLASS: Record<TokenKind, string | undefined> = {
  text: undefined,
  bar: undefined,
  chord: styles.chord,
  directive: styles.directive,
  title: styles.title,
  meta: styles.meta,
  heading: styles.heading,
  comment: styles.comment,
  commentItalic: styles.commentItalic,
  commentBox: styles.commentBox,
  note: styles.note,
};

interface ChordProSourceProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  readOnly?: boolean;
}

/** Text field for ChordPro source, coloured like the chord sheet while typing. */
export default function ChordProSource({ value, onChange, label, readOnly }: ChordProSourceProps) {
  const lines = useMemo(() => highlightChordPro(value), [value]);
  return (
    <div className={styles.source}>
      <div className={styles.copy} aria-hidden>
        {lines.map((line, i) => (
          <div key={i} className={line.chorus ? `${styles.line} ${styles.chorus}` : styles.line}>
            {line.tokens.map((token, k) => <span key={k} className={TOKEN_CLASS[token.kind]}>{token.text}</span>)}
          </div>
        ))}
      </div>
      <textarea
        className={styles.input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        readOnly={readOnly}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
      />
    </div>
  );
}
