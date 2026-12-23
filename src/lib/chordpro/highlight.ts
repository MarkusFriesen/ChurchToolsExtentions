// Colours for the ChordPro source in the chord sheet editor. It splits the text into tokens without changing a
// character (the tokens of a line joined give the line again) and follows the same rules as parseChordPro, so
// what looks like a chord, heading or comment in the editor becomes one on the chord sheet.

import { BAR_MARK, HEADING, kindOfHeading, parseDirective, type SectionKind } from './parse';

export type TokenKind =
  | 'text'
  | 'chord'
  /** Bar lines in chord brackets: [|]. */
  | 'bar'
  /** The braces and name of a directive. */
  | 'directive'
  /** Value of {title} and {subtitle}. */
  | 'title'
  /** Value of the other directives (key, artist, …). */
  | 'meta'
  /** Section headings, as a plain line, a comment or the label of a section. */
  | 'heading'
  | 'comment'
  | 'commentItalic'
  | 'commentBox'
  /** "# …": a note in the file that the chord sheet does not show. */
  | 'note';

export interface SourceToken {
  kind: TokenKind;
  text: string;
}

export interface SourceLine {
  tokens: SourceToken[];
  /** The line belongs to a chorus (marked with a bar at the left, as on the chord sheet). */
  chorus: boolean;
}

function lyricsTokens(line: string): SourceToken[] {
  return line.split(/(\[[^\]]*\])/).filter(Boolean).map((text): SourceToken => {
    if (!/^\[[^\]]*\]$/.test(text)) return { kind: 'text', text };
    return { kind: BAR_MARK.test(text.slice(1, -1)) ? 'bar' : 'chord', text };
  });
}

function directiveTokens(line: string, value: string, kind: TokenKind): SourceToken[] {
  if (!value) return [{ kind: 'directive', text: line }];
  const at = line.lastIndexOf(value);
  return [
    { kind: 'directive', text: line.slice(0, at) },
    { kind, text: value },
    { kind: 'directive', text: line.slice(at + value.length) },
  ];
}

export function highlightChordPro(source: string): SourceLine[] {
  let section: SectionKind | null = null;
  /** Inside start_of_* … end_of_*: ends with end_of_*, otherwise at the next empty line. */
  let explicit = false;
  let hasLines = false;

  const open = (kind: SectionKind, isExplicit: boolean) => { section = kind; explicit = isExplicit; hasLines = false; };
  const close = () => { section = null; explicit = false; hasLines = false; };

  return source.split('\n').map((line): SourceLine => {
    const trimmed = line.trim();
    const current = section as SectionKind | null;
    const inTab = current === 'tab' || current === 'grid';
    /** A line inside the current section. */
    const inside = (tokens: SourceToken[]): SourceLine => ({ tokens, chorus: section === 'chorus' });

    if (trimmed.startsWith('#') && !inTab) return inside([{ kind: 'note', text: line }]);

    const directive = trimmed.startsWith('{') && trimmed.endsWith('}') ? parseDirective(trimmed) : null;
    if (directive) {
      const { name, value } = directive;
      const as = (kind: TokenKind) => directiveTokens(line, value, kind);
      if (name === 'title' || name === 'subtitle') return inside(as('title'));
      if (name === 'comment' || name === 'comment_italic' || name === 'comment_box') {
        if (value && !explicit && HEADING.test(value)) {
          open(kindOfHeading(value), false);
          return inside(as('heading'));
        }
        if (value) hasLines = true;
        return inside(as(name === 'comment' ? 'comment' : name === 'comment_italic' ? 'commentItalic' : 'commentBox'));
      }
      if (name === 'chorus') {
        close();
        return { tokens: as('heading'), chorus: true };
      }
      const start = /^start_of_(\w+)$/.exec(name);
      if (start) {
        const k = start[1];
        open(k === 'chorus' || k === 'verse' || k === 'bridge' || k === 'tab' || k === 'grid' ? k : 'other', true);
        return inside(as('heading'));
      }
      if (/^end_of_\w+$/.test(name)) {
        const last = inside(as('meta'));
        close();
        return last;
      }
      return inside(as('meta'));
    }
    // not readable as a directive: the chord sheet leaves the line out
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) return inside([{ kind: 'directive', text: line }]);

    if (inTab) return inside([{ kind: 'text', text: line }]);

    if (!trimmed) {
      if (!explicit && hasLines) close();
      return inside(line ? [{ kind: 'text', text: line }] : []);
    }

    if (!explicit && !trimmed.includes('[') && HEADING.test(trimmed)) {
      open(kindOfHeading(trimmed), false);
      return inside([{ kind: 'heading', text: line }]);
    }

    hasLines = true;
    return inside(lyricsTokens(line));
  });
}
