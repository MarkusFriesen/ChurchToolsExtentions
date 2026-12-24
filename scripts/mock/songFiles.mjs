// Contents of the agenda songs' files.

import { buildPdf } from './pdf.mjs';
import { ARR_NAMES } from './songs.mjs';

export function songPdf(song, local) {
  const arrName = ARR_NAMES[local - 1];
  const pages = [];
  for (let p = 1; p <= song.pages; p++) {
    pages.push([
      { font: 'F2', size: 28, x: 72, y: 740, text: song.name },
      { font: 'F1', size: 16, x: 72, y: 705, text: `Arrangement: ${arrName}` },
      { font: 'F1', size: 12, x: 72, y: 680, text: `Kategorie: ${song.cat} - Seite ${p} von ${song.pages}` },
      { font: 'F1', size: 14, x: 72, y: 620, text: '[G]Lorem ipsum dolor sit amet, [D]consetetur sadipscing elitr,' },
      { font: 'F1', size: 14, x: 72, y: 598, text: '[Em]sed diam nonumy eirmod [C]tempor invidunt ut labore.' },
      { font: 'F1', size: 14, x: 72, y: 576, text: '[G]At vero eos et accusam [D]et justo duo dolores.' },
    ]);
  }
  return buildPdf(pages);
}

export function sngFile(song) {
  const arr = ARR_NAMES[song.planned - 1];
  return [
    '#LangCount=1',
    `#Title=${song.name}`,
    `#Arrangement=${arr}`,
    '#Editor=Mock ChurchTools',
    '---',
    'Strophe 1',
    'Lorem ipsum dolor sit amet,',
    'consetetur sadipscing elitr,',
    'sed diam nonumy eirmod tempor.',
    '---',
    'Refrain',
    'At vero eos et accusam',
    'et justo duo dolores et ea rebum.',
    '',
  ].join('\r\n');
}

/** Text of a planned song's .sng file as it is served on its own. */
export const shortSngFile = (song, local) =>
  `#LangCount=1\r\n#Title=${song.name}\r\n#Arrangement=${ARR_NAMES[local - 1]}\r\n---\r\nMock song file\r\n`;
