// ChordPro files of the mock songs. The lyrics are placeholders (no real song texts); the chords follow the usual
// I-V-vi-IV progressions in the arrangement's key, so transposing and the capo can be tried out.
const NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/** The chords of a song's arrangement by their function in the key. */
function chordsOf(song, local) {
  const keyRoot = [7, 2, 9][local - 1]; // G, D, A as in makeSong
  const german = song.id === 6; // one song in German chord names (H instead of B)
  const n = (deg, q = '') => {
    let name = NOTES[(keyRoot + deg) % 12];
    if (german) name = name === 'B' ? 'H' : name === 'Bb' ? 'B' : name;
    return name + q;
  };
  const I = n(0),
    IV = n(5),
    V = n(7),
    vi = n(9, 'm'),
    ii = n(2, 'm'),
    V7 = n(7, '7'),
    IVmaj = n(5, 'maj7');
  const Vsl = `${n(7)}/${n(11)}`;
  return { I, IV, V, vi, ii, V7, IVmaj, Vsl, key: n(0) };
}

/** Many more verses, choruses, a bridge, a tab and a pre-chorus: a song that needs many pages. */
function longPart({ I, IV, V, vi, ii, V7, Vsl }) {
  return [
    '{start_of_bridge: Pre-Chorus}',
    `[${IV}]Ein Pre-Chorus mit [${V}]steigender Spannung, [${vi}]Zeile für Zei[${V}]le`,
    `[${IV}]bis zum nächsten [${V}]Refrain [${V7}]`,
    '{end_of_bridge}',
    '',
    ...Array.from({ length: 10 }, (_, v) => [
      `{start_of_verse: Verse ${v + 3}}`,
      `[${I}]Strophe ${v + 3}, erste Zeile mit [${V}]etwas mehr Text als [${vi}]sonst, damit sie [${IV}]umbricht`,
      `die [${I}]zweite Zeile [${Vsl}]geht hier [${vi}]weiter und [${IV}]weiter`,
      `[${ii}]dritte Zeile, [${IV}]kurz`,
      `und die [${IV}]vierte Zeile [${V}]führt zu[${V7}]rück zum [${I}]Anfang`,
      '{end_of_verse}',
      '',
      ...(v % 2 === 1
        ? [
            '{start_of_chorus: Chorus 2}',
            `[${IV}]Ein zweiter Re[${I}]frain, [${V}]länger als der [${vi}]erste`,
            `[${IV}]mit vier [${I}]Zeilen [${V}]Text`,
            `[${IV}]und noch ei[${I}]ner [${V}]Zeile`,
            `[${ii}]bis zum [${V}]Schluss[${I}]akkord`,
            '{end_of_chorus}',
            '',
          ]
        : ['{chorus}', '']),
    ]).flat(),
    '{start_of_tab: Riff}',
    'e|-----------------|-----------------|',
    'B|-----3-----3-----|-----3-----3-----|',
    'G|---0---0-----0---|---0---0-----0---|',
    'D|-----------------|-----------------|',
    'A|-----------------|-----------------|',
    'E|-3---------------|-3---------------|',
    '{end_of_tab}',
    '',
  ];
}

export function chordProText(song, local) {
  const chords = chordsOf(song, local);
  const { I, IV, V, vi, ii, V7, IVmaj, Vsl, key } = chords;
  const capo = song.id === 4 && local === 1 ? 2 : 0;
  // the planned file of "Amazing Grace" states no key, tempo and time: the editor adds them from the arrangement
  const noDetails = song.id === 1 && local === song.planned;
  const lines = [
    `{title: ${song.name}}`,
    '{artist: Mock Autor, Zweiter Autor}',
    ...(noDetails ? [] : [`{key: ${key}}`]),
    ...(capo ? [`{capo: ${capo}}`] : []),
    ...(noDetails ? [] : ['{tempo: 72}', '{time: 4/4}']),
    `{copyright: ${2000 + song.id} Mock Music Publishing}`,
    `{ccli: ${7000000 + song.id}}`,
    '',
    '{comment: Intro}',
    `[${I}] [${V}] [${vi}] [${IV}]`,
    '',
    '{start_of_verse: Verse 1}',
    `[${I}]Hier steht die [${V}]erste Zeile der [${vi}]Strophe [${IV}]`,
    `und [${I}]hier die zweite, sie [${Vsl}]ist ein [${vi}]wenig län[${IV}]ger als die erste`,
    `die [${ii}]dritte Zeile [${IV}]führt zum [${V}]Re[${V7}]frain`,
    '{end_of_verse}',
    '',
    '{start_of_chorus}',
    `[${IV}]Das ist der Re[${I}]frain, er [${V}]wird oft gesun[${vi}]gen`,
    `[${IV}]Platz für [${I}]Text, der [${V}]Melodie ent[${I}]lang`,
    '{end_of_chorus}',
    '',
    'Verse 2',
    `[${I}]Die zweite Strophe [${V}]kommt ohne Ab[${vi}]schnitts-Anweisung [${IV}]aus`,
    `und [${I}]steht unter einer [${V}]Überschrift als [${IV}]Text`,
    '',
    '{chorus}',
    '',
    ...(song.id % 2 === 1
      ? [
          'Bridge',
          `[${IVmaj}]Eine Bridge mit [${I}]anderen [${V}]Akkorden`,
          `[${IVmaj}]und einem [${V}]Halt [N.C.]`,
          '{comment_italic: 2x wiederholen}',
          '',
        ]
      : []),
    // "Heilig, heilig, heilig" is a very long song, to see how the Live view pages through it
    ...(song.id === 8 ? longPart(chords) : []),
    '{comment_box: Schluss: langsamer werden}',
    `[${IV}] [${V}] [${I}]`,
  ];
  return lines.join('\n') + '\n';
}
