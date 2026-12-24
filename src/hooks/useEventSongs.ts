"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchAgenda, fetchSongs } from "@/lib/client/api";
import type { Agenda, ArrangementFile, Song } from "@/lib/types";
import { errorMessage } from "@/lib/errorMessage";

/** One row in the song list; `file` is null when the planned song has no PDF. */
export interface SongRow {
  key: string;
  /** Running index of the planned song; all rows of one song share it (used for zebra striping). */
  group: number;
  songName: string;
  file: ArrangementFile | null;
}

interface Loaded {
  eventId: number;
  agenda: Agenda | null;
  songs: Song[];
  error: string | null;
}

const NO_SONGS: Song[] = [];

function isPdf(file: ArrangementFile): boolean {
  return file.name.toLowerCase().endsWith(".pdf");
}

/** Builds the list of rows in agenda order. */
export function buildSongRows(
  eventId: number,
  agenda: Agenda | null,
  songs: Song[],
): SongRow[] {
  if (!agenda) return [];
  const rows: SongRow[] = [];
  let group = -1;

  agenda.items.forEach((item, index) => {
    if (item.type !== "song" || !item.song) return;
    group++;
    const { songId, arrangementId } = item.song;
    const song = songs.find((s) => s.id === songId);
    const arrangement = song?.arrangements?.find((a) => a.id === arrangementId);
    const songName = song?.name ?? item.song.title ?? item.title;
    const pdfs = (arrangement?.files ?? []).filter(isPdf);

    if (pdfs.length === 0) {
      rows.push({ key: `${eventId}-${index}-none`, group, songName, file: null });
      return;
    }
    pdfs.forEach((file, fileIndex) => {
      rows.push({
        key: `${eventId}-${index}-${fileIndex}-${file.filename}`,
        group,
        songName,
        file,
      });
    });
  });

  return rows;
}

/** Loads agenda and songs of an event in parallel and derives the song rows. */
export function useEventSongs(eventId: number | null) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (eventId === null) return;
    const controller = new AbortController();

    Promise.all([
      fetchAgenda(eventId, controller.signal),
      fetchSongs(eventId, controller.signal),
    ])
      .then(([agenda, songs]) => setLoaded({ eventId, agenda, songs, error: null }))
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setLoaded({
          eventId,
          agenda: null,
          songs: NO_SONGS,
          error: errorMessage(err),
        });
      });

    return () => controller.abort();
  }, [eventId]);

  const current = eventId !== null && loaded?.eventId === eventId ? loaded : null;
  const agenda = current?.agenda ?? null;
  const songs = current?.songs ?? NO_SONGS;
  const rows = useMemo(
    () => (eventId === null ? [] : buildSongRows(eventId, agenda, songs)),
    [eventId, agenda, songs],
  );

  return {
    agenda,
    rows,
    error: current?.error ?? null,
    loading: eventId !== null && current === null,
  };
}
