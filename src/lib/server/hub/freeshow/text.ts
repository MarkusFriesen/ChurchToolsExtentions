// Compares texts of FreeShow with those of the chord sheets. Pure functions. Both come from the same ChordPro files,
// but FreeShow has some letters as U+FFFD (a file in an old encoding), and spaces, hyphens and commas may differ.

export interface Letters {
  /** Small letters and digits only, without accents. */
  plain: string;
  /** The same without any letter that can have been lost: "König" and "K\uFFFDnig" are both "knig". */
  bare: string;
  /** Letters were lost. */
  broken: boolean;
}

const lettersOnly = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, '');

export function lettersOf(text: string): Letters {
  const small = text.normalize('NFC').toLowerCase();
  return {
    plain: lettersOnly(small.replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '')),
    // Latin letters beyond ASCII; other scripts stay, or nothing would be left of them
    bare: lettersOnly(small.replace(/[\u0080-\u024f\ufffd]/g, '')),
    broken: small.includes('\ufffd'),
  };
}

/** The form in which two texts can be compared. */
export const formFor = (a: Letters, b: Letters): 'plain' | 'bare' => (a.broken || b.broken ? 'bare' : 'plain');

export function sameLetters(a: Letters, b: Letters): boolean {
  const form = formFor(a, b);
  return a[form] !== '' && a[form] === b[form];
}

/** How many letters two texts have in common at their start. */
export function commonStart(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}
