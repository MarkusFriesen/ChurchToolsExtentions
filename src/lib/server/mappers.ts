import type { Agenda, AgendaItem, Arrangement, ArrangementFile, CtEvent, Song } from '@/lib/types';

type Raw = Record<string, unknown>;

const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const asArray = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) : []);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const optStr = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function toCtEvent(raw: Raw): CtEvent {
  return {
    id: num(raw.id),
    name: str(raw.name),
    description: optStr(raw.description),
    startDate: str(raw.startDate),
    endDate: str(raw.endDate),
  };
}

function toAgendaItem(raw: Raw): AgendaItem {
  const item: AgendaItem = {
    id: num(raw.id),
    position: num(raw.position),
    type: str(raw.type),
    title: str(raw.title),
    note: optStr(raw.note),
    song: null,
  };
  if (isObject(raw.song) && num(raw.song.songId) > 0) {
    item.song = {
      songId: num(raw.song.songId),
      arrangementId: num(raw.song.arrangementId),
      title: str(raw.song.title),
      arrangement: str(raw.song.arrangement),
    };
  }
  return item;
}

export function toAgenda(raw: unknown): Agenda {
  const agenda = isObject(raw) ? raw : {};
  return {
    id: num(agenda.id),
    name: str(agenda.name),
    series: optStr(agenda.series),
    items: asArray(agenda.items)
      .map(toAgendaItem)
      .sort((a, b) => a.position - b.position),
  };
}

function toFile(raw: Raw): ArrangementFile {
  return { name: str(raw.name), filename: str(raw.filename), fileUrl: str(raw.fileUrl) };
}

function toArrangement(raw: Raw): Arrangement {
  return { id: num(raw.id), name: str(raw.name), files: asArray(raw.files).map(toFile) };
}

export function toSongs(raw: unknown): Song[] {
  return asArray(raw).map((song) => ({
    id: num(song.id),
    name: str(song.name),
    arrangements: asArray(song.arrangements).map(toArrangement),
  }));
}
