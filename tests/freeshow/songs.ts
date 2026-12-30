// Songs with made-up words, in the shape of real chord sheets: with repeats, and with notes for the band.

/** Verse 1 is A A B, verse 2 is C D D; each letter has four lines of about two bars. */
export const REPEATS = `{title: Wanderlied}
{comment: Vers 1}
|: Über [G]Berge über [C]Täler
Ziehn wir [G/D]alle froh vor[D7]an
Und der [G]Morgen und der [C]Abend
Leuchten [G/D]hell auf [D7]unsre [G]Bahn :|
Wasser rauschen an den [G/D]Wegen
Wolken [Am7]wandern übers [D]Feld
Wer kann all die Sterne [C]zählen
Oder [G/D]messen [D7]diese [G]Welt

{comment: Vers 2}
Als der [G]Winter kam ins [C]Lande
Deckte [G/D]Schnee die Dächer [D7]zu
Und die [G]Vögel in den [C]Zweigen
Fanden [G/D]unterm [D7]Reisig [G]Ruh
[||:] Doch der Frühling kommt mit [G/D]Liedern
Lockt die [Am7]Blumen aus dem [D]Gras
Und die Kinder auf den [C]Wiesen
Lachen [G/D]ohne [D7]Unter[G]lass [:||]
`;
const A = [['Über Berge über Täler', 'Ziehn wir alle froh voran', 'Und der Morgen und der Abend',
  'Leuchten hell auf unsre Bahn']];
const B = [['Wasser rauschen an den Wegen', 'Wolken wandern übers Feld', 'Wer kann all die Sterne zählen',
  'Oder messen diese Welt']];
const C = [['Als der Winter kam ins Lande', 'Deckte Schnee die Dächer zu', 'Und die Vögel in den Zweigen',
  'Fanden unterm Reisig Ruh']];
const D = [['Doch der Frühling', 'kommt mit Liedern', 'Lockt die Blumen aus dem Gras'],
  ['Und die Kinder auf den Wiesen', 'Lachen ohne Unterlass']];
/** Its slides, part by part; the import writes A A B, C D D. */
export const PARTS = { A, B, C, D };

export const NOTES = `{title: Gartenlied}
{comment: Refrain 1a}
(1x a cappella)
[Bb]Grün ist der Garten im [Eb]Sommerwind
[Bb]Rot sind die Rosen am [F]Tor

{comment: Zwischenspiel}
[Bb](Tor.) [Bb] [Eb] [Eb]

{comment: Vers 1}
Regen [Bb]fällt auf die [Eb]Blätter
Tropft in das trockene [F]Land (Halleluja)
([Bb]Land.)

{comment: Zwischenspiel 2}
[||:] [Bb] [|] [Eb] ([Bb]Komm mit ...[:||])

{comment: Bridge}
Komm mit [Bb]mir in das Tal hin-[F]unter
(WIEDERHOLEN)
Bis zum [Bb]Fluss (Zu Refrain 1a, a cappella)

{comment: Outro}
[Bb](-uss) [Bb] [Eb]
`;

/**
 * What version 1.0 of the import wrote for them, as the slides of each section: marks, notes, and nothing repeated.
 * Slides could hold the end of a repeated part and what follows it.
 */
export const EARLIER = {
  REPEATS: [
    [
      ['|: Über Berge über Täler', 'Ziehn wir alle froh voran', 'Und der Morgen und der Abend'],
      ['Leuchten hell auf', 'unsre Bahn :|', 'Wasser rauschen an den Wegen'],
      ['Wolken wandern übers Feld', 'Wer kann all die Sterne zählen', 'Oder messen diese Welt'],
    ],
    [
      ['Als der Winter kam ins Lande', 'Deckte Schnee die Dächer zu', 'Und die Vögel in den Zweigen'],
      ['Fanden unterm Reisig Ruh', 'Doch der Frühling', 'kommt mit Liedern'],
      ['Lockt die Blumen aus dem Gras', 'Und die Kinder auf den Wiesen', 'Lachen ohne Unterlass'],
    ],
  ],
  NOTES: [
    [['(1x a cappella)', 'Grün ist der Garten', 'im Sommerwind', 'Rot sind die Rosen am Tor']],
    [['(Tor.)']],
    [['Regen fällt auf die Blätter', 'Tropft in das trockene', 'Land (Halleluja)', '(Land.)']],
    [['(Komm mit ...)']],
    [['Komm mit mir in', 'das Tal hinunter', 'Bis zum Fluss']],
    [['(-uss)']],
  ],
};
