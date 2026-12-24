// Events: Sunday services, youth services and worship nights.

import { DAY, RANGE_END, RANGE_START, dmy, isoSeconds, pad } from './dates.mjs';

// id = YYYYMMDD * 10 + kind  (1 = Sunday service, 2 = Wednesday worship night)
function makeEvent(day, kind) {
  const id = Number(`${day.getUTCFullYear()}${pad(day.getUTCMonth() + 1)}${pad(day.getUTCDate())}`) * 10 + kind;
  const sunday = kind === 1;
  const start = new Date(day.getTime() + (sunday ? 8 * 3600000 : 17.5 * 3600000));
  const end = new Date(start.getTime() + (sunday ? 90 : 120) * 60000);
  return {
    id,
    name: sunday ? 'Gottesdienst' : 'Lobpreisabend',
    description: sunday ? `Sonntagsgottesdienst vom ${dmy(day)}` : 'Gemeinsamer Lobpreis',
    startDate: isoSeconds(start),
    endDate: isoSeconds(end),
    // noise fields the app must ignore
    calendar: {
      id: sunday ? 1 : 2,
      name: sunday ? 'Gottesdienste' : 'Abende',
      nameTranslated: sunday ? 'Gottesdienste' : 'Abende',
      color: sunday ? '#2196f3' : '#e91e63',
    },
    eventServices: [{ id: id * 10 + 1, serviceId: 1, name: 'Leitung', personId: 1 }],
    isCanceled: false,
    chatStatus: 'none',
  };
}

/** Sunday evening event (kind 3) with its own, shorter agenda. */
function makeYouthEvent(day) {
  const base = makeEvent(day, 1);
  const start = new Date(day.getTime() + 17 * 3600000);
  return {
    ...base,
    id: base.id + 2,
    name: 'Jugendgottesdienst',
    description: 'Jugend-Lobpreis am Abend',
    startDate: isoSeconds(start),
    endDate: isoSeconds(new Date(start.getTime() + 90 * 60000)),
    eventServices: [{ id: (base.id + 2) * 10 + 1, serviceId: 1, name: 'Leitung', personId: 1 }],
  };
}
export const isYouthEvent = (event) => event.id % 10 === 3;
export const hasAgenda = (event) => event.id % 10 !== 2;

export const ALL_EVENTS = [];
for (let t = RANGE_START.getTime(); t <= RANGE_END.getTime(); t += DAY) {
  const day = new Date(t);
  if (day.getUTCDay() === 0) ALL_EVENTS.push(makeEvent(day, 1), makeYouthEvent(day));
  else if (day.getUTCDay() === 3) ALL_EVENTS.push(makeEvent(day, 2));
}
export const EVENTS_BY_ID = new Map(ALL_EVENTS.map((e) => [e.id, e]));
