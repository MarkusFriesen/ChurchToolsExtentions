// A ChordPro reader (https://www.chordpro.org/chordpro/): turns the text of a .cho/.chordpro file into a song
// that the Live view can lay out like a chord sheet. It covers what song files from ChurchTools, SongSelect and
// most editors use: meta directives, sections (start_of_*/end_of_* and their short forms, plus plain section
// headings such as "Verse 1" or "Chorus:"), comments, chorus recalls, tabs/grids and chords in [brackets].
// Unknown directives are ignored, as the ChordPro reference does.

export interface ChordSegment {
  /** The chord as written, e.g. "G", "D/F#", "Em7"; null when the text has no chord above it. */
  chord: string | null;
  text: string;
}

export type SongLine =
  | { type: 'lyrics'; segments: ChordSegment[] }
  | { type: 'comment'; text: string; style: 'normal' | 'italic' | 'box' }
  | { type: 'tab'; text: string }
  | { type: 'empty' };

export type SectionKind = 'verse' | 'chorus' | 'bridge' | 'tab' | 'grid' | 'other';

export interface SongSection {
  kind: SectionKind;
  /** Heading shown above the section, e.g. "Verse 1", or '' for none. */
  label: string;
  lines: SongLine[];
  /** A recalled chorus ({chorus}): shows only its heading, like the ChordPro reference. */
  recall?: boolean;
}

export interface SongMeta {
  title: string;
  subtitles: string[];
  artists: string[];
  composers: string[];
  lyricists: string[];
  copyright: string;
  ccli: string;
  key: string;
  capo: number;
  tempo: string;
  time: string;
  album: string;
  year: string;
}

export interface ParsedSong {
  meta: SongMeta;
  sections: SongSection[];
}

const emptyMeta = (): SongMeta => ({
  title: '', subtitles: [], artists: [], composers: [], lyricists: [], copyright: '', ccli: '',
  key: '', capo: 0, tempo: '', time: '', album: '', year: '',
});

/** Short and long names of the directives this reader knows. */
const ALIASES: Record<string, string> = {
  t: 'title', st: 'subtitle', c: 'comment', ci: 'comment_italic', cb: 'comment_box', highlight: 'comment',
  soc: 'start_of_chorus', eoc: 'end_of_chorus', sov: 'start_of_verse', eov: 'end_of_verse',
  sob: 'start_of_bridge', eob: 'end_of_bridge', sot: 'start_of_tab', eot: 'end_of_tab',
  sog: 'start_of_grid', eog: 'end_of_grid', np: 'new_page', npp: 'new_physical_page',
  colb: 'column_break', ns: 'new_song', author: 'artist',
};

const SECTION_LABELS: Record<SectionKind, string> = {
  verse: '', chorus: 'Chorus', bridge: 'Bridge', tab: 'Tab', grid: '', other: '',
};

/**
 * A line that is only a section heading, e.g. "Verse 1", "Chorus:", "Strophe 2", "[Refrain]", "Pre-Chorus 2x".
 * Matched case-insensitively against the whole (trimmed) line.
 */
export const HEADING = new RegExp(
  '^\\(?(?:verse|vers|strophe|chorus|refrain|pre-?chorus|pre-?refrain|bridge|br[üu]cke|intro|outro|ending|ende|tag|'
  + 'interlude|zwischenspiel|instrumental|coda|vamp|turnaround|misc|post-?chorus|solo|schluss|vorspiel|nachspiel)'
  + '(?:\\s*[0-9]+[a-z]?)?(?:\\s*\\(?[0-9]+x\\)?|\\s*x[0-9]+)?\\)?\\s*:?$',
  'i',
);

export const kindOfHeading = (label: string): SectionKind => {
  const l = label.toLowerCase();
  if (/chorus|refrain/.test(l) && !/pre/.test(l)) return 'chorus';
  if (/bridge|brücke|brucke/.test(l)) return 'bridge';
  if (/verse|vers|strophe/.test(l)) return 'verse';
  return 'other';
};

/** Bar lines and repeat signs written in chord brackets ([|], [||], [|:], [:|], [%], [/]): notation, not a chord. */
export const BAR_MARK = /^[|:.%/\s]+$/;

/** Splits "[G]Amazing [D/F#]grace" into chord/text segments. "[*text]" is an annotation and kept as a chord. */
export function parseLyricsLine(line: string): ChordSegment[] {
  const segments: ChordSegment[] = [];
  const re = /\[([^\]]*)\]/g;
  let last = 0;
  let chord: string | null = null;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    const text = line.slice(last, m.index);
    if (text || chord !== null) segments.push({ chord, text });
    chord = m[1].trim().replace(/^\*/, '') || null;
    last = m.index + m[0].length;
  }
  const rest = line.slice(last);
  if (rest || chord !== null) segments.push({ chord, text: rest });
  return segments;
}

/** "{key: G}", "{c:Verse 1}", "{start_of_verse label="Verse 1"}" -> name and value. */
export function parseDirective(line: string): { name: string; value: string } | null {
  const m = /^\{\s*([a-zA-Z_][\w-]*?)(?:-[a-z]{2,})?\s*(?:[:\s]\s*(.*?))?\s*\}$/.exec(line.trim());
  if (!m) return null;
  const raw = m[1].toLowerCase();
  return { name: ALIASES[raw] ?? raw, value: (m[2] ?? '').trim() };
}

/** The label of a section start: "Verse 1", label="Verse 1" or label='Verse 1'. */
function sectionLabel(value: string): string {
  const m = /^label\s*=\s*(["'])(.*)\1$/i.exec(value) ?? /^label\s*=\s*(.*)$/i.exec(value);
  return (m ? m[m.length - 1] : value).trim();
}

export function parseChordPro(source: string): ParsedSong {
  const meta = emptyMeta();
  const sections: SongSection[] = [];
  let current: SongSection | null = null;
  /** Inside start_of_* … end_of_*: plain headings do not start a new section there. */
  let explicit = false;
  let lastChorus: SongSection | null = null;

  const open = (kind: SectionKind, label: string, isExplicit: boolean) => {
    close();
    current = { kind, label, lines: [] };
    explicit = isExplicit;
  };
  const close = () => {
    const done = current as SongSection | null;
    if (done) {
      // trailing empty lines belong to the gap between sections, not to the section
      while (done.lines.length && done.lines[done.lines.length - 1].type === 'empty') done.lines.pop();
      if (done.lines.length || done.label) {
        sections.push(done);
        if (done.kind === 'chorus') lastChorus = done;
      }
    }
    current = null;
    explicit = false;
  };
  const push = (line: SongLine) => {
    if (!current) {
      if (line.type === 'empty') return;
      current = { kind: 'other', label: '', lines: [] };
    }
    current.lines.push(line);
  };

  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  for (const rawLine of lines) {
    const line = rawLine.replace(/\s+$/, '');
    const trimmed = line.trim();
    const inTab = (current as SongSection | null)?.kind === 'tab' || (current as SongSection | null)?.kind === 'grid';

    if (trimmed.startsWith('#') && !inTab) continue; // comment line of the file

    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      const d = parseDirective(trimmed);
      if (!d) continue;
      const { name, value } = d;
      switch (name) {
        case 'title': meta.title ||= value; continue;
        case 'subtitle': if (value) meta.subtitles.push(value); continue;
        case 'artist': if (value) meta.artists.push(value); continue;
        case 'composer': if (value) meta.composers.push(value); continue;
        case 'lyricist': if (value) meta.lyricists.push(value); continue;
        case 'copyright': meta.copyright ||= value; continue;
        case 'ccli': case 'ccli_song_number': case 'ccli_number': meta.ccli ||= value; continue;
        case 'key': meta.key ||= value; continue;
        case 'capo': meta.capo = Math.max(0, Math.min(11, parseInt(value, 10) || 0)); continue;
        case 'tempo': meta.tempo ||= value; continue;
        case 'time': meta.time ||= value; continue;
        case 'album': meta.album ||= value; continue;
        case 'year': meta.year ||= value; continue;
        case 'meta': {
          const m = /^(\S+)\s+(.*)$/.exec(value);
          if (!m) continue;
          const key = m[1].toLowerCase();
          const v = m[2].trim();
          if (key === 'title') meta.title ||= v;
          else if (key === 'subtitle') meta.subtitles.push(v);
          else if (key === 'artist' || key === 'author') meta.artists.push(v);
          else if (key === 'composer') meta.composers.push(v);
          else if (key === 'lyricist') meta.lyricists.push(v);
          else if (key === 'copyright') meta.copyright ||= v;
          else if (key === 'ccli') meta.ccli ||= v;
          else if (key === 'key') meta.key ||= v;
          else if (key === 'capo') meta.capo = Math.max(0, Math.min(11, parseInt(v, 10) || 0));
          else if (key === 'tempo') meta.tempo ||= v;
          else if (key === 'time') meta.time ||= v;
          continue;
        }
        case 'comment': case 'comment_italic': case 'comment_box': {
          if (!value) continue;
          // SongSelect and many editors write section headings as comments: start a section instead
          if (!explicit && HEADING.test(value)) { open(kindOfHeading(value), value.replace(/:\s*$/, ''), false); continue; }
          push({ type: 'comment', text: value, style: name === 'comment' ? 'normal' : name === 'comment_italic' ? 'italic' : 'box' });
          continue;
        }
        case 'chorus': {
          close();
          const chorus = lastChorus as SongSection | null;
          sections.push({ kind: 'chorus', label: value || chorus?.label || 'Chorus', lines: [], recall: true });
          continue;
        }
        default: {
          const start = /^start_of_(\w+)$/.exec(name);
          if (start) {
            const k = start[1];
            const kind: SectionKind = k === 'chorus' || k === 'verse' || k === 'bridge' || k === 'tab' || k === 'grid' ? k : 'other';
            open(kind, sectionLabel(value) || SECTION_LABELS[kind], true);
            continue;
          }
          if (/^end_of_\w+$/.test(name)) { close(); continue; }
          continue; // new_page, column_break, chord definitions, fonts, …: not needed on screen
        }
      }
    }

    if (inTab) { push(trimmed ? { type: 'tab', text: line } : { type: 'empty' }); continue; }

    if (!trimmed) {
      // an empty line ends a section that was started by a plain heading
      if (!explicit && current && (current as SongSection).lines.some((l) => l.type !== 'empty')) close();
      else if (current) push({ type: 'empty' });
      continue;
    }

    const plain = trimmed.replace(/\[[^\]]*\]/g, '').trim();
    if (!explicit && !/\[/.test(trimmed) && HEADING.test(plain.replace(/^\[|\]$/g, ''))) {
      open(kindOfHeading(plain), plain.replace(/:\s*$/, '').replace(/^\((.*)\)$/, '$1'), false);
      continue;
    }

    push({ type: 'lyrics', segments: parseLyricsLine(line) });
  }
  close();

  // number the plain verses ("Verse 1", "Verse 2") when the file gave them no labels
  const unlabeledVerses = sections.filter((s) => s.kind === 'verse' && !s.label);
  if (unlabeledVerses.length > 1) unlabeledVerses.forEach((s, i) => { s.label = `Verse ${i + 1}`; });
  else if (unlabeledVerses.length === 1) unlabeledVerses[0].label = 'Verse';

  return { meta, sections };
}
