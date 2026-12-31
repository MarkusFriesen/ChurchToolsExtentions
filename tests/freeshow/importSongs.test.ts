import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { LiveSong } from '@/lib/liveTypes';
import { importEvents } from '@/lib/server/hub/freeshow/importSongs';
import { projectNameOf } from '@/lib/server/hub/freeshow/serviceProject';
import { freeShowStatus } from '@/lib/server/hub/freeshow/status';
import type { Snapshot } from '@/lib/server/hub/snapshots';
import { SHEET } from './sheet';

process.env.HUB_MODE = 'offline';
process.env.HUB_FREESHOW_URL = 'http://localhost:5506';

/** FreeShow: its shows with their slides, its projects, and what it was told to make. */
let shows: { name: string; slides: string[][] }[] = [];
/** What the client keeps of a show must not get into the next test: other ids each time. */
let firstId = 0;
const idOf = (at: number) => `s${firstId + at}`;
const showOf = (id: string) => shows[Number(id.slice(1)) - firstId];
let projects: Record<string, { name: string; shows: { id: string }[]; deleted?: true }> = {};
let openProject: string | null = null;
let openShow: string | null = null;
let created: string[] = [];
let mode: 'ok' | 'deaf' | 'noProjects' | 'down' = 'ok';

/** The titles in a project. */
const titlesIn = (id: string) => projects[id].shows.map((item) => showOf(item.id)?.name ?? item.id);

function createShow(name: string, text: string) {
  created.push(name);
  // as FreeShow does: the first block is about the song, a line in brackets is the group
  const slides = text.split('\n\n').slice(1).map((block) => block.split('\n').filter((line) => !line.startsWith('[')));
  if (mode === 'deaf') return;
  const id = idOf(shows.push({ name, slides }) - 1);
  if (!openProject) return;
  const items = projects[openProject].shows;
  const at = items.findIndex((item) => item.id === openShow);
  items.splice(at < 0 ? items.length : at + 1, 0, { id });
  openShow = id;
}

globalThis.fetch = async (_url, init) => {
  const { action, id, name, text, projectId } = JSON.parse(String(init?.body)) as Record<string, string>;
  if (mode === 'down') throw new TypeError('fetch failed');
  switch (action) {
    case 'get_shows': return Response.json({ data: Object.fromEntries(shows.map((s, i) => [idOf(i), s])) });
    case 'get_projects': return Response.json({ data: projects });
    case 'get_output': return Response.json({ data: { slide: null } });
    case 'get_show': break;
    case 'create_show': createShow(name, text); return new Response(null, { status: 204 });
    case 'create_project':
      if (mode === 'noProjects') return new Response(null, { status: 204 });
      projects[id] = { name, shows: [] };
      openProject = id;
      return new Response(null, { status: 204 });
    case 'add_to_project':
      openProject = projectId;
      projects[projectId].shows.push({ id });
      return new Response(null, { status: 204 });
    case 'id_select_project': openProject = id; return new Response(null, { status: 204 });
    case 'id_select_show':
      if (showOf(id)) openShow = id;
      return new Response(null, { status: 204 });
    default: throw new Error(`not allowed: ${action}`);
  }
  const { slides } = showOf(id);
  return Response.json({ data: {
    settings: { activeLayout: 'l' },
    layouts: { l: { slides: slides.map((_, i) => ({ id: String(i) })) } },
    slides: Object.fromEntries(slides.map((lines, i) => [
      i, { items: [{ lines: lines.map((value) => ({ text: [{ value }] })) }] },
    ])),
  } });
};

const song = (title: string, text: string | null) =>
  ({ title, chordPro: text === null ? null : { text }, chordProStatus: text === null ? 'missing' : 'ok' }) as LiveSong;
const service = (id: number, name: string, startDate: string, ...songs: LiveSong[]) =>
  ({ savedAt: '', setlist: { event: { id, name, startDate }, songs } }) as unknown as Snapshot;
let events = 0;
const event = (...songs: LiveSong[]) => service(++events, `Event ${events}`, '2027-01-03T10:00:00', ...songs);

beforeEach(() => {
  shows = [];
  firstId += 100;
  projects = { mine: { name: 'Mein Projekt', shows: [{ id: 'x' }] } };
  openProject = 'mine';
  openShow = null;
  events = 0;
  created = [];
  mode = 'ok';
});

test('import: only what is missing, and nothing the second time', async () => {
  shows = [{ name: 'LIED A', slides: [['Alles will ich Jesus weihen']] }, { name: 'Lied B', slides: [['Etwas ganz anderes']] }];
  const before = structuredClone(shows);
  const events = [
    event(song('Lied A', SHEET), song('Lied B', SHEET.replace('Lied', 'Lied B')), song('Lied C', SHEET), song('PDF', null)),
    event(song('Lied C', SHEET), song('PDF', null), song('Klavier', '{title: Klavier}\n[G] [D]')),
  ];
  const failed = [
    { title: 'Lied B', problem: 'nameTaken' }, { title: 'PDF', problem: 'noSheet' }, { title: 'Klavier', problem: 'noWords' },
  ];
  assert.deepEqual(await importEvents(events), {
    imported: ['Lied C'], updated: [], projects: ['2027-01-03 Event 1', '2027-01-03 Event 2'], failed,
  });
  assert.deepEqual(await importEvents(events), { imported: [], updated: [], projects: [], failed });
  assert.deepEqual(created, ['Lied C']);
  assert.deepEqual(shows.slice(0, 2), before);
  assert.deepEqual(titlesIn('eventsong-1'), ['LIED A', 'Lied C']);
  assert.deepEqual(titlesIn('eventsong-2'), ['Lied C']);
  assert.deepEqual(projects.mine.shows, [{ id: 'x' }]);
  // the first event is the next one
  assert.equal(openProject, 'eventsong-1');
});

test('import: two clicks at once import once', async () => {
  const events = [event(song('Lied D', SHEET.replace('Lied', 'Lied D')))];
  const [first, second] = await Promise.all([importEvents(events), importEvents(events)]);
  assert.equal(first, second);
  assert.deepEqual(created, ['Lied D']);
});

test('import: a FreeShow that makes no show, or does not answer', async () => {
  const events = [event(song('Lied E', SHEET.replace('Lied', 'Lied E')), song('Lied F', SHEET.replace('Lied', 'Lied F')))];
  mode = 'deaf';
  assert.deepEqual(await importEvents(events), {
    imported: [], updated: [], projects: ['2027-01-03 Event 1'], failed: [{ title: 'Lied E', problem: 'notCreated' }],
  });
  assert.deepEqual(created, ['Lied E']);
  mode = 'down';
  await assert.rejects(importEvents(events));
});

const sheetOf = (title: string) => SHEET.replace('title: Lied', `title: ${title}`);
const songs = (...titles: string[]) => titles.map((title) => song(title, sheetOf(title)));

test('project: name', () => {
  const morning = service(1, 'Gottesdienst Lebensquelle', '2027-01-03T10:00:00');
  const evening = service(2, 'Gottesdienst Lebensquelle', '2027-01-03T18:30:00');
  const nameOf = (all: Snapshot[]) => projectNameOf(evening.setlist.event, all);
  assert.equal(nameOf([evening]), '2027-01-03 Gottesdienst Lebensquelle');
  assert.equal(nameOf([morning, evening]), '2027-01-03 18.30 Gottesdienst Lebensquelle');
});

test('project: the songs in the order of the setlist, new ones and those that FreeShow had', async () => {
  shows = [{ name: 'P3', slides: [['Alles will ich Jesus weihen']] }, { name: 'P1', slides: [['Alles will ich Jesus weihen']] }];
  openShow = idOf(0);
  await importEvents([event(...songs('P0', 'P1', 'P2', 'P3', 'P4', 'P1'))]);
  assert.deepEqual(titlesIn('eventsong-1'), ['P0', 'P1', 'P2', 'P3', 'P4', 'P1']);
  assert.deepEqual(created, ['P0', 'P2', 'P4']);
});

test('project: one that is there gets only what is missing, whatever was changed by hand', async () => {
  const all = [event(...songs('Q0', 'Q1', 'Q2'))];
  await importEvents(all);
  const project = projects['eventsong-1'];
  project.name = 'Umbenannt';
  const [first, second, third] = project.shows;
  project.shows = [third, { id: 'image' }, first];
  assert.deepEqual((await importEvents(all)).projects, ['Umbenannt']);
  assert.deepEqual(project.shows, [third, { id: 'image' }, first, second]);
  assert.deepEqual(await importEvents(all), { imported: [], updated: [], projects: [], failed: [] });
  assert.deepEqual(Object.keys(projects), ['mine', 'eventsong-1']);
  assert.equal(created.length, 3);
});

test('project: one of the same name made by hand is used', async () => {
  projects.hand = { name: '2027-01-03 Event 1', shows: [] };
  await importEvents([event(...songs('R0'))]);
  assert.deepEqual(titlesIn('hand'), ['R0']);
  assert.deepEqual(Object.keys(projects), ['mine', 'hand']);
});

test('project: a song without a sheet is in it if FreeShow has one show of its title', async () => {
  shows = [{ name: 'Nur PDF', slides: [['irgendetwas']] }];
  const result = await importEvents([event(song('Nur PDF', null))]);
  assert.deepEqual([result.failed, titlesIn('eventsong-1')], [[], ['Nur PDF']]);
});

test('project: no songs get into another one if it cannot be made', async () => {
  mode = 'noProjects';
  const failed = [{ title: '2027-01-03 Event 1', problem: 'noProject' }];
  assert.deepEqual(await importEvents([event(...songs('S0'))]), { imported: [], updated: [], projects: [], failed });
  assert.deepEqual([created, projects.mine.shows], [[], [{ id: 'x' }]]);
});

test('status: a song that is planned twice is named once', async () => {
  const { unmatched } = await freeShowStatus([event(...songs('U0', 'U1', 'U0'))]);
  assert.deepEqual(unmatched, [{ event: 1, songs: ['U0', 'U1'] }]);
});

test('status: incomplete until each event has its project with all songs', async () => {
  const servicesOf = async (all: Snapshot[]) => (await freeShowStatus(all)).services;
  const all = [event(...songs('T0', 'T1')), event()];
  assert.equal(await servicesOf([]), 'none');
  assert.equal(await servicesOf([event()]), 'none');
  assert.equal(await servicesOf(all), 'incomplete');
  await importEvents(all);
  assert.equal(await servicesOf(all), 'complete');
  assert.deepEqual(Object.keys(projects), ['mine', 'eventsong-1']);
  // all songs are there, but the project is not
  projects['eventsong-1'].deleted = true;
  assert.equal(await servicesOf(all), 'incomplete');
  mode = 'down';
  assert.equal(await servicesOf(all), 'none');
});
