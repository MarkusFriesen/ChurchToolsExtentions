// Chord sheets divide words for the singers, "Son - nen- schein", also where a chord falls, "Herrlich - [B]keit". On a
// slide they are whole again. Pure functions. There is no dictionary: a hyphen before a small letter divides a word,
// unless one of the rules below says that two words meet there. When in doubt it stays.

/** Stands for a chord in a text. */
export const CHORD = '\0';

/** Two words, also with a chord between them: "uns - [D]den". But "uns - re" is one. */
const WHOLE = /^(uns|mich|dich|euch|ihn|ihm|alle)$/i;
const ARTICLE = /^d(er|ie|as|en|em)$/i;
/** What comes after the hyphen is a word of its own: "Lob- und Danklied", "Sag-ich", "neigt - ja", "never-ending". */
const OWN_WORD = /^(und|oder|bis|ich|ja|nein|sonst|wem|wen|oh|one|[a-z]{2,}ing)$/i;
/** Sung sounds: "Oh - oh", "la-la". */
const SOUND = /^((o+h*)+|a+h*|na|la|hey)$/i;
/** It ends like "ja", but is one word. */
const HALLELUJAH = /^hall?elu[jy]ah?$/i;
/** With a space on both sides it can be a dash: "Freude - unermesslich". Syllables are shorter. */
const LONG = { before: 5, after: 9 };
/** Other scripts have hyphens within a word, like "кто-то". */
const LATIN = /^\p{Script=Latin}+$/u;

const DIVIDED = /\p{L}+(?:\0?\s*-\s*\p{Ll}\p{L}*)+/gu;

/** `gap`: the hyphen and what is around it. */
function isOneWord(before: string, gap: string, after: string): boolean {
  if (WHOLE.test(before) && ARTICLE.test(after)) return false;
  if (gap.includes(CHORD) || HALLELUJAH.test(before + after)) return true;
  if (!LATIN.test(before + after) || OWN_WORD.test(after)) return false;
  if (SOUND.test(before) && SOUND.test(after)) return false;
  const isDash = /^\s.*\s$/.test(gap) && before.length >= LONG.before && after.length >= LONG.after;
  return !isDash;
}

/** A text with a CHORD where each chord stands: without them, and with its divided words whole again. */
export function joinWords(text: string): string {
  const marked = text.replace(/[\s\0]*-[\s\0]*|\0/g, (found) => {
    const plain = found.replaceAll(CHORD, '');
    return plain && plain !== found ? CHORD + plain : plain;
  });
  return marked.replace(DIVIDED, (chain) => {
    const [first, ...rest] = chain.split(/(\0?\s*-\s*)/);
    let joined = first;
    let word = first;
    for (let i = 0; i < rest.length; i += 2) {
      const [gap, part] = [rest[i], rest[i + 1]];
      const isOne = isOneWord(word, gap, part);
      joined += isOne ? part : gap + part;
      word = isOne ? word + part : part;
    }
    return joined;
  }).replaceAll(CHORD, '');
}
