"use client";

import { useEffect, useMemo, useState } from "react";
import { prepareSong, resolveKeys, type KeySettings, type PreparedSong, type ResolvedKeys } from "@/lib/chordpro/sheet";
import { deletePref, getPref, keyPrefKey, setPref } from "@/lib/client/liveStore";
import type { LiveSong } from "@/lib/liveTypes";

const prefKeyOf = (song: LiveSong) => keyPrefKey(song.songId, song.arrangementId);

/** A song as its sheet shows it. */
export interface SongSheet {
  /** Null when the song has no ChordPro file. */
  prepared: PreparedSong | null;
  keys: ResolvedKeys | null;
  /** The key chosen on this device; null: none, the default is shown. */
  chosen: KeySettings | null;
}

/** The parsed songs, each in the key chosen for it on this device. */
export function useSongKeys(songs: LiveSong[]) {
  const [keyPrefs, setKeyPrefs] = useState<Record<string, KeySettings>>({});

  const prepared = useMemo(
    () => songs.map((s) => (s.chordPro ? prepareSong(s.chordPro.text, s.key) : null)),
    [songs],
  );

  // the device's key choices of these songs
  useEffect(() => {
    let current = true;
    const read = songs.map(async (s) => [prefKeyOf(s), await getPref<KeySettings | null>(prefKeyOf(s), null)] as const);
    void Promise.all(read).then((entries) => {
      if (!current) return;
      const next: Record<string, KeySettings> = {};
      for (const [k, v] of entries) if (v) next[k] = v;
      setKeyPrefs(next);
    });
    return () => { current = false; };
  }, [songs]);

  const changeKey = (song: LiveSong, settings: KeySettings) => {
    setKeyPrefs((p) => ({ ...p, [prefKeyOf(song)]: settings }));
    void setPref(prefKeyOf(song), settings);
  };
  const resetKey = (song: LiveSong) => {
    setKeyPrefs((p) => { const n = { ...p }; delete n[prefKeyOf(song)]; return n; });
    void deletePref(prefKeyOf(song));
  };

  // kept as the same objects between renders: the sheets (memo) then draw again only when their song or key changes,
  // not on every tap, scroll or full-screen switch
  const sheets = useMemo<SongSheet[]>(
    () => songs.map((song, i) => {
      const p = prepared[i];
      const chosen = keyPrefs[prefKeyOf(song)] ?? null;
      return { prepared: p, keys: p ? resolveKeys(p, chosen) : null, chosen };
    }),
    [songs, prepared, keyPrefs],
  );

  return { sheets, changeKey, resetKey };
}
