import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { LiveSong } from '@/lib/liveTypes';
import type { StreamedCue } from '@/lib/pageCue';
import { forwardCue } from '@/lib/server/hub/freeshow/forward';
import { importEvents } from '@/lib/server/hub/freeshow/importSongs';
import { matchOf, sheetOf } from '@/lib/server/hub/freeshow/matchCache';
import { readSlides } from '@/lib/server/hub/freeshow/show';
import { freeShowStatus } from '@/lib/server/hub/freeshow/status';
import { showTextOf } from '@/lib/server/hub/freeshow/showText';
import type { Snapshot } from '@/lib/server/hub/snapshots';
import { SHEET } from './sheet';
import { EARLIER, NOTES, REPEATS } from './songs';

process.env.HUB_MODE = 'offline';
process.env.HUB_FREESHOW_URL = 'http://localhost:5506';

const VERSE = ['Wer ist dem Herrn gleich', 'Keiner ist so wie er', 'Seine Gnade reicht weit', 'Ewig bleibt sein Wort',
  'Darum singen wir laut', 'Ehre sei unserem Gott'];
const CHORUS = ['Halleluja', 'Preist den Herrn'];
const sheet = (title: string) =>
  `{title: ${title}}\n{comment: Intro}\n[G]\n\n{comment: Vers 1}\n${VERSE.join('\n')}\n\n{comment: Refrain}\n${CHORUS.join('\n')}`
  + '\n\n{comment: Vers 2}\nGott ist gut\n\n{chorus}';

// FreeShow's own shape of a show (1.6.8), as far as the import makes use of it
interface Item { type: string; style: string; lines: { align: string; text: { value: string; style: string }[] }[] }
const item = (...rows: string[]): Item => ({
  type: 'text', style: 'top:88px;', lines: rows.map((value) => ({ align: '', text: [{ value, style: 'font-size: 100px;' }] })),
});
const parent = (group: string, color: string | null, items: Item[], children?: string[]) =>
  ({ group, color, settings: {}, notes: '', items, globalGroup: group.toLowerCase(), ...(children && { children }) });

/** A show as an earlier import has made it: six rows on a slide, and the repeated chorus only once. */
const oldShow = (name: string) => ({
  name,
  private: false,
  category: 'song',
  settings: { activeLayout: 'l', template: 'default' },
  timestamps: { created: 1, modified: 2, used: 3 },
  quickAccess: { metadata: { CCLI: '1' } },
  meta: { title: name, CCLI: '1' },
  slides: {
    i: { group: 'intro', color: null, settings: {}, notes: '', items: [] },
    v: parent('Verse', '#5825f5', [item(...VERSE)]),
    c: parent('Chorus', '#f525d2', [item(CHORUS[0])], ['d']),
    d: { group: null, color: null, settings: {}, notes: '', items: [item(CHORUS[1])] },
    w: parent('Verse', '#5825f5', [item('Gott ist gut')]),
  } as Record<string, object>,
  layouts: { l: { name: 'Default', notes: '', slides: ['i', 'v', 'c', 'w', 'c'].map((id) => ({ id })) } } as
    Record<string, object>,
  media: {},
});
type Show = ReturnType<typeof oldShow>;

let shows: Record<string, Show> = {};
let projects: Record<string, { name: string; shows: { id: string }[] }> = {};
let onScreen: string | null = null;
let deaf = false;
let told: string[] = [];

const EMPTY = () => new Response(null, { status: 204 });
globalThis.fetch = async (_url, init) => {
  const { action, id, value } = JSON.parse(String(init?.body)) as Record<string, string>;
  switch (action) {
    case 'get_shows': return Response.json({ data: shows });
    case 'get_show': return Response.json({ data: shows[id] });
    case 'get_projects': return Response.json({ data: projects });
    case 'get_output': return Response.json({ data: { slide: onScreen && { id: onScreen, index: 0 } } });
    case 'id_select_project': return EMPTY();
    case 'set_show':
      told.push(id);
      if (!deaf) shows[id] = JSON.parse(value) as Show;
      return EMPTY();
    default: throw new Error(`not allowed: ${action}`);
  }
};

const song = (title: string, text = sheet(title)) =>
  ({ title, chordPro: { text }, chordProStatus: 'ok' }) as LiveSong;
let count = 0;

/** The show that FreeShow makes of an import with these slides, section by section. */
function showWith(name: string, sections: string[][][]): Show {
  const slides: Record<string, object> = {};
  const order = sections.map((rows, i) => {
    const [first, ...others] = rows.map((lines) => (lines.length ? [item(...lines)] : []));
    const children = others.map((items, j) => {
      slides[`${i}-${j}`] = { group: null, color: null, settings: {}, notes: '', items };
      return `${i}-${j}`;
    });
    slides[i] = parent('Verse', null, first, children.length ? children : undefined);
    return { id: String(i) };
  });
  return { ...oldShow(name), slides, layouts: { l: { name: 'Default', notes: '', slides: order } } };
}

/** An event with one song, whose show has these slides. */
function setUpSong(text: string, sections: string[][][]) {
  const id = `u${++count}`;
  shows[id] = showWith(`Lied ${id}`, sections);
  projects = { 'eventsong-1': { name: 'Umbenannt', shows: [{ id }] } };
  const event = { id: 1, name: 'Event', startDate: '2027-01-03T10:00:00' };
  const events = [{ savedAt: '', setlist: { event, songs: [song(`Lied ${id}`, text)] } } as unknown as Snapshot];
  return { id, events, services: async () => (await freeShowStatus(events)).services };
}

/** An event whose songs FreeShow has in its project; the ids are others each time, as the client keeps shows. */
function setUp(...change: ((show: Show) => void)[]) {
  const ids = change.map(() => `u${++count}`);
  for (const [i, id] of ids.entries()) {
    shows[id] = oldShow(`Lied ${id}`);
    change[i](shows[id]);
  }
  projects = { 'eventsong-1': { name: 'Umbenannt', shows: ids.map((id) => ({ id })) } };
  const event = { id: 1, name: 'Event', startDate: '2027-01-03T10:00:00' };
  const events = [{ savedAt: '', setlist: { event, songs: ids.map((id) => song(`Lied ${id}`)) } } as unknown as Snapshot];
  return { ids, events, services: async () => (await freeShowStatus(events)).services };
}
const asItWas = () => undefined;

beforeEach(() => {
  shows = {};
  onScreen = null;
  deaf = false;
  told = [];
});

test('update: a show of an earlier import gets new slides in its place, once', async () => {
  const { ids: [id], events, services } = setUp(asItWas);
  const before = structuredClone(shows[id]);
  const projectsBefore = structuredClone(projects);
  assert.equal(await services(), 'outdated');
  const nothing = { imported: [], updated: [], projects: [], failed: [] };
  assert.deepEqual(await importEvents(events), { ...nothing, updated: [`Lied ${id}`] });

  const after = shows[id];
  assert.deepEqual(readSlides(after), [
    [], VERSE.slice(0, 3), VERSE.slice(3), CHORUS, ['Gott ist gut'], CHORUS,
  ]);
  assert.deepEqual(
    { ...after, slides: 0, layouts: 0, timestamps: { ...after.timestamps, modified: 2 } },
    { ...before, slides: 0, layouts: 0 },
  );
  assert.ok(after.timestamps.modified > 2);
  assert.deepEqual(after.layouts, before.layouts);
  assert.deepEqual(after.slides.c, parent('Chorus', '#f525d2', [item(...CHORUS)]));
  assert.equal(Object.keys(after.slides).length, 5);
  assert.deepEqual(projects, projectsBefore);
  const { sections } = sheetOf(sheet('x'));
  const match = matchOf(sections, readSlides(after));
  const cues = [{ kind: 'intro' }, { kind: 'verse', n: 1 }, { kind: 'chorus' }, { kind: 'verse', n: 2 }] as const;
  assert.deepEqual(cues.map((cue, index) => match.pathsFor({ ...cue, index }).paths[0]?.slides[0]), [0, 1, 3, 4]);

  assert.equal(await services(), 'complete');
  assert.deepEqual(await importEvents(events), nothing);
  assert.deepEqual(told, [id]);
});

test('update: shows of earlier versions get their repeats written out, and lose marks and notes, once', async () => {
  const chorus = [['Darum rufen wir laut', 'König der Könige']];
  const verses = [
    [['Alles will ich Jesus weihen,', 'Herr: nichts mehr', 'will ich nennen mein']],
    [['Alles will ich Jesus weihen,', 'all mein Herze zu ihm sich', 'geneigt - ja, Hosi-anna']],
  ];
  const whole = [[[]], verses[0], chorus, verses[1], chorus, [['Halleluja dem Herrn – ja']]];
  // the first shows had a group for each block, with a heading or without
  const blocks = 'Vers 1\nHier unten im Tal\n(WIEDERHOLEN)\n\nDort oben am Berg\n\nRefrain\nHalleluja';
  const divided = [[['Hier unten im Tal']], [['Dort oben am Berg']], [['Halleluja']]];
  for (const [text, earlier] of [
    [REPEATS, EARLIER.REPEATS], [NOTES, EARLIER.NOTES], [SHEET, whole], [blocks, divided],
  ] as [string, string[][][]][]) {
    const today = showTextOf('Lied', text);
    const { id, events, services } = setUpSong(text, earlier);
    assert.deepEqual((await importEvents(events)).updated, [`Lied ${id}`]);
    assert.deepEqual(readSlides(shows[id]), today?.slides);
    // one group for each section: a repeat is no further verse
    const groups = Object.values(shows[id].slides).filter((slide) => 'group' in slide && slide.group !== null);
    assert.equal(groups.length, today?.sections.length);
    assert.equal(await services(), 'complete');
    assert.deepEqual((await importEvents(events)).updated, []);
  }
});

test('update: version 1.0 shows that somebody has changed, and today\'s without a repeat, stay', async () => {
  const [first, second] = EARLIER.REPEATS;
  const today = showTextOf('Lied', REPEATS)?.sections ?? [];
  for (const sections of [
    // another word; the marks are gone by hand, and a line, too; a section more
    [first, [[...second[0].slice(1), 'Als der Sommer kam ins Lande'], ...second.slice(1)]],
    [first, second.slice(0, 2)],
    [first, second, second],
    // written out, but A only once
    [today[0].slice(1), today[1]],
  ]) {
    const { id, events } = setUpSong(REPEATS, sections);
    const before = structuredClone(shows[id]);
    assert.deepEqual((await importEvents(events)).updated, []);
    assert.deepEqual(shows[id], before);
  }
});

test('update: a repeat that somebody has deleted does not come back', async () => {
  const [a, b] = ['Oben im Tal am Wasser\nSingen alle Leute mit', 'Drüben steht ein Baum\nVor dem alten Haus'];
  const text = `Vers 1\n|: ${a} :|\n${b}\n\nRefrain\nHalleluja singen wir`;
  const rows = (lines: string) => lines.split('\n');
  const refrain = [['Halleluja singen wir']];
  const edited = setUpSong(text, [[rows(a), rows(b)], refrain]);
  assert.deepEqual((await importEvents(edited.events)).updated, []);
  assert.equal(await edited.services(), 'complete');
  // version 1.0 had the marks
  const earlier = setUpSong(text, [[[...rows(`|: ${a} :|`), ...rows(b)]], refrain]);
  assert.deepEqual((await importEvents(earlier.events)).updated, [`Lied ${earlier.id}`]);
  assert.deepEqual(readSlides(shows[earlier.id]), showTextOf('Lied', text)?.slides);
});

test('update: a row without letters does not make a new show an old one', async () => {
  const { events } = setUpSong('Vers 1\nOben am Berg\n–\nUnten im Tal\n- - -', [[['Oben am Berg', '–', 'Unten im Tal', '- - -']]]);
  assert.deepEqual((await importEvents(events)).updated, []);
});

test('update: slides that FreeShow itself has left over do not count', async () => {
  const { id, events } = setUpSong(REPEATS, EARLIER.REPEATS);
  shows[id].slides.left = { group: null, color: null, settings: {}, notes: '', items: [item('Leuchten hell auf')] };
  assert.deepEqual((await importEvents(events)).updated, [`Lied ${id}`]);
  assert.equal(shows[id].slides.left, undefined);
});

test('update: a slide that had only notes is no verse any more', async () => {
  const { id, events } = setUpSong('Tonart - E | Tempo - 92\n\nVers 1\nOben am Berg', [
    [['Tonart - E | Tempo - 92']], [['Oben am Berg']],
  ]);
  assert.deepEqual((await importEvents(events)).updated, [`Lied ${id}`]);
  // as FreeShow makes it of a new one
  assert.deepEqual(shows[id].slides[0], { group: 'break', color: null, settings: {}, notes: '', items: [] });
  assert.equal((shows[id].slides[1] as { globalGroup?: string }).globalGroup, 'verse');
});

test('update: a show that somebody has changed is left alone', async () => {
  const slide = (show: Show, id: string) => show.slides[id] as ReturnType<typeof parent>;
  const { ids, events, services } = setUp(
    (show) => { slide(show, 'v').items[0].lines[0].text[0].value = 'Wer ist unserem Herrn gleich'; },
    (show) => { show.layouts.l = { ...show.layouts.l, slides: ['i', 'v', 'w', 'c', 'c'].map((id) => ({ id })) }; },
    (show) => { show.layouts.l = { ...show.layouts.l, slides: ['v', 'c', 'w', 'c'].map((id) => ({ id })) }; },
    (show) => { show.media = { m: { path: 'C:/bild.jpg' } }; },
    (show) => {
      const slides = ['i', 'v', 'c', 'w', 'c'].map((id) => ({ id, ...(id === 'v' && { background: 'm' }) }));
      show.layouts.l = { ...show.layouts.l, slides };
    },
    (show) => {
      const slides = ['i', 'v', 'c', 'w', 'c'].map((id) => ({ id, ...(id === 'v' && { actions: { clear: true } }) }));
      show.layouts.l = { ...show.layouts.l, slides };
    },
    (show) => { show.layouts.other = { name: 'Kurz', notes: '', slides: [{ id: 'v' }] }; },
    (show) => { slide(show, 'v').items[0].lines[0].text[0].style = 'color: red;'; },
    (show) => { slide(show, 'c').items.push({ ...item(), type: 'media' }); },
    (show) => { slide(show, 'i').items.push({ ...item(), type: 'media' }); },
    (show) => { slide(show, 'w').notes = 'leise'; },
    (show) => { slide(show, 'w').settings = { color: 'black' }; },
    (show) => { Object.assign(show, { locked: true }); },
  );
  const before = structuredClone(shows);
  assert.deepEqual((await importEvents(events)).updated, []);
  // after the import: the names of the shows are kept for a while
  assert.equal(await services(), 'complete');
  assert.deepEqual([told, shows], [[], before]);
  assert.equal(ids.length, 13);
});

test('update: not what is on the screen, and nothing while the click runs', async () => {
  const { ids: [first, second], events, services } = setUp(asItWas, asItWas);
  const failed = (problem: string, ...ids: string[]) => ids.map((id) => ({ title: `Lied ${id}`, problem }));
  const cue = (more: Partial<StreamedCue>) =>
    forwardCue(1, { songId: 1, arrangementId: 1, position: 1, play: 'a', seq: 1, ...more });
  cue({ start: true });
  assert.deepEqual((await importEvents(events)).failed, failed('clickPlays', first, second));
  assert.deepEqual(told, []);
  cue({ seq: 2, stop: true });
  onScreen = first;
  const result = await importEvents(events);
  assert.deepEqual([result.updated, result.failed], [[`Lied ${second}`], failed('onScreen', first)]);
  assert.deepEqual(told, [second]);
  assert.equal(await services(), 'outdated');
  onScreen = null;
  assert.deepEqual((await importEvents(events)).updated, [`Lied ${first}`]);
});

test('update: stops at the first show that FreeShow does not change', async () => {
  const { ids: [first], events } = setUp(asItWas, asItWas);
  deaf = true;
  const result = await importEvents(events);
  assert.deepEqual([result.updated, result.failed], [[], [{ title: `Lied ${first}`, problem: 'notUpdated' }]]);
  assert.deepEqual(told, [first]);
});
