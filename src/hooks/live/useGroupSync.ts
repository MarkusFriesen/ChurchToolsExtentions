"use client";

// "Sync pages" in the song view.
//
// With it on, a place this person moved to (footswitch, swipe, scroll, song list) goes to the others: at once where it
// is known in advance (footswitch, buttons, song list), else once the scrolling settled. The others' places are taken
// over. A place is a song and the line at the top of the screen, so devices with other screen or text sizes land at
// the same spot. Places that came from the others are not sent back (their scrolling has no own move), so devices
// never bounce each other around.
//
// Every device also reports which lines it sees. A page turn goes only as far as the smallest screen can follow, a
// larger one stays at its end meanwhile, and the next song comes once everybody has seen the end of this one. Where
// others see less, the sheet is marked (ViewBounds). The song list, dots and arrow buttons still jump at once.

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { LiveSong, LiveSyncMove, LiveSyncView } from "@/lib/liveTypes";
import {
  expectedRange, fromWire, groupStep, lineAtTop, placeKey, placeTop, rangeAt, songLines, viewBounds, type SongPlace,
} from "@/lib/client/liveSync/pages";
import { findSong, isViewOf, peersAt, positionOf } from "@/lib/client/liveSync/positions";
import { scrollBehavior } from "@/lib/client/scrollStep";
import { useLiveSync } from "./useLiveSync";
import type { SongStrip } from "./useSongStrip";

/** How long after a tap, swipe or key a settled scroll still counts as this person's own page turn. */
const OWN_MOVE_WINDOW_MS = 2500;
/**
 * A scroll has settled when nothing moved for this long; scrolling to a place of the group may take a moment to start.
 */
const SETTLE_MS = 120;
const SETTLE_TARGET_MS = 250;
const LAYOUT_SETTLE_MS = 150;

const sizeOf = (slot: HTMLElement) => `${slot.clientHeight}:${slot.scrollHeight}`;

interface Options {
  eventId: number;
  /** "Sync pages" is switched on. */
  on: boolean;
  songs: LiveSong[];
  strip: SongStrip;
  /** Changes when the setlist is loaded. */
  ready: string;
}

export type GroupSync = ReturnType<typeof useGroupSync>;

export function useGroupSync({ eventId, on, songs, strip, ready }: Options) {
  const {
    swiperRef, slotRefs, touchRef, songIndexRef, songIndex, setSongIndex, songAt, scrollToSong, applyHold, setHold,
    setSliding,
  } = strip;

  const stateRef = useRef({
    ownMoveAt: 0,
    /** Place of the group: the last one sent or followed to. */
    lastKey: "",
    timer: null as ReturnType<typeof setTimeout> | null,
    /** Where a scroll that is still running will end. */
    target: null as { song: number; top: number } | null,
    /** The screen after the last scroll: a place is new only if the line at the top changed, not the size. */
    rest: null as { song: number; line: number; size: string } | null,
    /** What the others were last told this device sees. */
    sentView: "",
  });
  /** What this device sees, as told to the others. */
  const [ownView, setOwnView] = useState<LiveSyncView | null>(null);

  const sync = useLiveSync({
    eventId,
    enabled: on && songs.length > 0 && strip.viewport.w > 0,
    onMove: followMove,
    isCurrent: (view) => view.place === stateRef.current.lastKey,
  });
  const live = on && sync.status === "live";

  /** This person touches, scrolls or presses a key: what scrolls now is their page turn. */
  function markOwnMove() { stateRef.current.ownMoveAt = Date.now(); }

  /** This person's swipe decides, wherever the strip was on its way to. */
  function dropTarget() { stateRef.current.target = null; }

  /** What this device sees of a song, at `top` or where it is (going to be) scrolled to. */
  function viewOf(i: number, top?: number): LiveSyncView | null {
    const song = songs[i];
    const slot = slotRefs.current[i];
    if (!song || !slot) return null;
    const { target, lastKey } = stateRef.current;
    const at = top ?? (target?.song === i ? target.top : slot.scrollTop);
    const range = rangeAt(slot, songLines(slot), at);
    return { position: song.position, songId: song.songId, ...range, place: lastKey };
  }

  /** Remembers what this device sees; true if the others do not know it yet. */
  function noteView(view: LiveSyncView): boolean {
    const key = JSON.stringify(view);
    const changed = key !== stateRef.current.sentView;
    stateRef.current.sentView = key;
    if (changed) setOwnView(view);
    return changed;
  }

  function reportView() {
    const view = live ? viewOf(songIndexRef.current) : null;
    if (view && noteView(view)) sync.sendView(view);
  }

  /** The others follow to a place: until they report what they see there, assume it. */
  function expectPeers(i: number, place: SongPlace, except?: string) {
    const song = songs[i];
    const slot = slotRefs.current[i];
    if (!song || !slot) return;
    const count = songLines(slot).els.length;
    const { position, songId } = song;
    sync.updatePeers((peers) => peers.map((p) => {
      if (!p.view || p.id === except) return p;
      const range = expectedRange(p.view, count, place);
      return { ...p, view: { position, songId, ...range, place: stateRef.current.lastKey } };
    }));
  }

  /**
   * Shows a place of a song (`key`: placeKey) on this device. Returns what it sees there, before the scrolling is done.
   */
  function showPlace(i: number, place: SongPlace, key: string, smooth = true): LiveSyncView | null {
    const slot = slotRefs.current[i];
    if (!slot) return null;
    const state = stateRef.current;
    const top = placeTop(slot, songLines(slot), place);
    state.ownMoveAt = 0;
    state.lastKey = key;
    const view = viewOf(i, top);
    state.target = { song: i, top };
    if (i !== songIndexRef.current) {
      songIndexRef.current = i;
      scrollToSong(i, smooth, top);
    } else {
      slot.scrollTo({ top, behavior: scrollBehavior() });
    }
    scheduleSync();
    return view;
  }

  /** Takes everybody to a place. The others hear of it at once, not only when this device has scrolled there. */
  function leadTo(i: number, place: SongPlace, smooth = true) {
    const song = songs[i];
    const slot = slotRefs.current[i];
    if (!song || !slot) return;
    const pos = positionOf(song, i, songLines(slot), place);
    const view = showPlace(i, place, placeKey(pos), smooth);
    if (!view) return;
    noteView(view);
    expectPeers(i, place);
    sync.sendMove(pos, view);
  }

  /** Jumps to the start of a song (arrow buttons, dots, song list), with everybody in sync. */
  function jumpTo(i: number, smooth = true) {
    if (on) leadTo(i, { line: 0 }, smooth);
    else scrollToSong(i, smooth, "top");
  }

  /** Tells the others where this person has moved to. */
  function sendPlace(i: number, line: number) {
    const song = songs[i];
    const slot = slotRefs.current[i];
    if (!song || !slot) return;
    const pos = positionOf(song, i, songLines(slot), { line });
    stateRef.current.lastKey = placeKey(pos);
    const view = viewOf(i);
    if (!view) return;
    noteView(view);
    expectPeers(i, { line });
    sync.sendMove(pos, view);
  }

  /**
   * A swipe has gone past the middle of the next song and the finger is off: the others follow now, not when it has
   * settled.
   */
  function leadSwipe(i: number) {
    const { ownMoveAt, target } = stateRef.current;
    const slot = slotRefs.current[i];
    // `target`: this device is scrolling to a place of the group, past other songs
    if (!on || target || !slot || Date.now() - ownMoveAt > OWN_MOVE_WINDOW_MS) return;
    sendPlace(i, lineAtTop(slot, songLines(slot)));
  }

  /** Another device turned the page (or, `initial`, this one just joined the group). */
  function followMove({ pos, from }: LiveSyncMove, initial: boolean) {
    const i = findSong(songs, pos);
    const slot = slotRefs.current[i];
    if (!slot) return;
    const place = fromWire(songLines(slot), pos);
    const view = showPlace(i, place, placeKey(pos));
    if (!initial) expectPeers(i, place, from);
    if (!view) return;
    // always, even if unchanged: the others only assume it
    noteView(view);
    sync.sendView(view);
  }

  /** One page turn for the whole group. False if nobody else is in sync. */
  function stepTogether(dir: 1 | -1): boolean {
    const i = songIndexRef.current;
    const slot = slotRefs.current[i];
    if (!live || !slot || !sync.peersRef.current.length) return false;
    const own = viewOf(i);
    if (!own) return false;
    const others = peersAt(sync.peersRef.current, songs[i]);
    const line = groupStep([own, ...others.map((o) => o.view)], songLines(slot), dir);
    if (line !== null) leadTo(i, { line });
    else if (songs[i + dir]) leadTo(i + dir, dir > 0 ? { line: 0 } : "end");
    return true;
  }

  /** After scrolling settled: sends the place if this person moved there, else only what is on the screen now. */
  function scheduleSync() {
    const state = stateRef.current;
    if (state.timer) clearTimeout(state.timer);
    if (!on) return;
    state.timer = setTimeout(onSettled, state.target ? SETTLE_TARGET_MS : SETTLE_MS);
  }

  function onSettled() {
    const state = stateRef.current;
    state.timer = null;
    const el = swiperRef.current;
    if (!el || !el.clientWidth) return;
    const i = state.target?.song ?? songAt(el);
    const between = Math.abs(el.scrollLeft - i * el.clientWidth) > 1;
    // a finger holds the strip between two songs: goes on when it lets go
    if (between && touchRef.current && (!touchRef.current.panning || "onscrollend" in window)) return;
    state.target = null;
    // whatever stopped the strip on its way, it never stays between two songs
    if (between) el.scrollTo({ left: i * el.clientWidth, behavior: "instant" });
    setSliding(false);
    applyHold();
    if (i !== songIndex) setSongIndex(i);
    songIndexRef.current = i;
    const song = songs[i];
    const slot = slotRefs.current[i];
    if (!song || !slot) return;
    const lines = songLines(slot);
    const before = state.rest;
    const rest = { song: i, line: lineAtTop(slot, lines), size: sizeOf(slot) };
    state.rest = rest;
    const moved = !before || before.song !== i || (before.size === rest.size && before.line !== rest.line);
    const key = placeKey(positionOf(song, i, lines, { line: rest.line }));
    if (!moved || key === state.lastKey || Date.now() - state.ownMoveAt > OWN_MOVE_WINDOW_MS) reportView();
    else sendPlace(i, rest.line);
  }

  // what this device sees also changes without scrolling: rotation, text size, key, full screen, another song. A new
  // connection tells the others in any case.
  const onLayout = useEffectEvent(() => {
    const i = songIndexRef.current;
    const slot = slotRefs.current[i];
    const state = stateRef.current;
    if (slot && state.rest?.song === i) {
      state.rest = { song: i, line: lineAtTop(slot, songLines(slot)), size: sizeOf(slot) };
    }
    reportView();
  });
  useEffect(() => {
    const slot = slotRefs.current[songIndex];
    if (!live || !slot) return;
    stateRef.current.sentView = "";
    let settle: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      clearTimeout(settle);
      settle = setTimeout(onLayout, LAYOUT_SETTLE_MS);
    });
    observer.observe(slot);
    if (slot.firstElementChild) observer.observe(slot.firstElementChild);
    return () => { observer.disconnect(); clearTimeout(settle); };
  }, [live, sync.connection, songIndex, songs, slotRefs]);

  const others = live ? peersAt(sync.peers, songs[songIndex]) : [];
  const own = ownView && isViewOf(ownView, songs[songIndex]) ? ownView : null;
  const together = !!own && others.length > 0;
  /** Somebody has not seen the end of the song yet: a swipe to the next song turns the page for the group instead. */
  const held = together && [own, ...others.map((o) => o.view)].some((view) => !view.atEnd);

  useLayoutEffect(() => { setHold(held); }, [held, setHold, ready]);

  return {
    status: sync.status,
    direct: sync.direct,
    peers: sync.peers,
    /** Where others see less of the song on screen. */
    bounds: together ? viewBounds(own, others) : null,
    held,
    markOwnMove, dropTarget, jumpTo, stepTogether, leadSwipe, scheduleSync,
  };
}
