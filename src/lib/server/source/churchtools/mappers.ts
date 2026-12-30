import type { Agenda, AgendaItem } from '@/lib/types';
import { asArray, isObject, str, type Raw } from '../../raw';
import { categoryIdOf, toArrangementDetails } from '../../songs/catalog';
import type { Service, ServiceArrangement, ServiceFile, ServiceSong } from '../types';

/** ChurchTools' answers about events -> the types of the source. */

const optStr = (v: unknown): string | null => (typeof v === 'string' ? v : null);
export const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

export function toService(raw: Raw): Service {
  return { id: num(raw.id), name: str(raw.name), startDate: str(raw.startDate), endDate: str(raw.endDate) };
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

/** Changes whenever the file does; empty if ChurchTools sent no date. */
export function fileVersion(rawFile: Raw): string {
  const meta = isObject(rawFile.meta) ? rawFile.meta : {};
  return [meta.modifiedDate, meta.createdDate].find((d): d is string => typeof d === 'string' && d !== '') ?? '';
}

const toFile = (raw: Raw): ServiceFile => ({
  name: str(raw.name),
  filename: str(raw.filename),
  fileUrl: str(raw.fileUrl),
  version: fileVersion(raw),
});

const toArrangement = (raw: Raw): ServiceArrangement => ({
  id: num(raw.id),
  name: str(raw.name),
  isDefault: raw.isDefault === true,
  ...toArrangementDetails(raw),
  files: asArray(raw.files).map(toFile),
});

export const toSongs = (raw: unknown): ServiceSong[] =>
  asArray(raw).map((song) => ({
    id: num(song.id),
    name: str(song.name),
    categoryId: isObject(song.category) ? categoryIdOf(song.category.id) : null,
    arrangements: asArray(song.arrangements).map(toArrangement),
  }));
