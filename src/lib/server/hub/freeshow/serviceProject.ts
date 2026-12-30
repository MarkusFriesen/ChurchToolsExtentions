// The project of a service in FreeShow: all its songs in their order, so that the operator sees what comes. Pure
// functions; importSongs.ts makes it.

import { format } from 'date-fns';
import type { LiveSetlist } from '@/lib/liveTypes';
import type { Snapshot } from '../snapshots';
import type { Project } from './show';

type Event = LiveSetlist['event'];

/** FreeShow takes the id it is given: the project is found again even if somebody renames it. */
export const projectIdOf = ({ id }: Pick<Event, 'id'>): string => `eventsong-${id}`;

/** "2027-01-03 Gottesdienst"; with the time if another event would have the same name. In the time zone of the hub. */
export function projectNameOf(event: Event, events: readonly Snapshot[]): string {
  const nameOf = ({ startDate, name }: Event) => `${format(new Date(startDate), 'yyyy-MM-dd')} ${name}`.trim();
  const name = nameOf(event);
  const alike = events.some(({ setlist: { event: e } }) => e.id !== event.id && nameOf(e) === name);
  return alike ? `${format(new Date(event.startDate), 'yyyy-MM-dd HH.mm')} ${event.name}`.trim() : name;
}

/** The project of an event: the one made for it, or one of the same name. */
export const findProject = (projects: readonly Project[], event: Event, name: string): Project | undefined =>
  projects.find(({ id }) => id === projectIdOf(event)) ?? projects.find((p) => p.name === name);
