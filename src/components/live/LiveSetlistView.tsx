"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Collapse from "@mui/material/Collapse";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Toolbar from "@mui/material/Toolbar";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import SettingsIcon from "@mui/icons-material/Settings";
import TuneIcon from "@mui/icons-material/Tune";
import { format } from "date-fns";
import ChordSheet from "@/components/live/ChordSheet";
import FootswitchTest from "@/components/live/FootswitchTest";
import KeyPicker from "@/components/live/KeyPicker";
import SongSettings, { songTempo } from "@/components/live/SongSettings";
import { fetchLiveSetlist, NetworkError } from "@/lib/client/api";
import { chordEditorHref } from "@/lib/client/chordProApi";
import { deletePref, getPref, keyPrefKey, loadSavedSetlist, saveSetlist, setPref } from "@/lib/client/liveStore";
import { keyName } from "@/lib/chordpro/music";
import { prepareSong, resolveKeys, type KeySettings, type PreparedSong } from "@/lib/chordpro/sheet";
import type { LiveSetlist, LiveSong, LiveSyncMove, LiveSyncPeer, LiveSyncPosition, LiveSyncView } from "@/lib/liveTypes";
import {
  expectedRange, fromWire, groupStep, lineAtTop, placeKey, placeTop, rangeAt, songLines, STOP_MARGIN, toWire, viewBounds, type SongPlace,
} from "@/lib/client/syncPages";
import { useLiveSync } from "@/lib/client/useLiveSync";
import { colors } from "@/theme";
import { useI18n } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
import { FitColumns } from "./FitColumns";
import { ViewBounds } from "./ViewBounds";

const TEXT_SIZES = [14, 16, 18, 20, 22, 25, 28, 32];
const DEFAULT_TEXT_SIZE = 18;
const posKey = (eventId: number) => `live-pos:${eventId}`;
/** Keys that move on / back (scroll a screen, or go to the next song). Bluetooth page turners send one of these pairs, depending on their mode. */
// Safari on iPad has reported the arrow and page keys as "UIKeyInput…" names; keyCode covers older browsers.
const NEXT_KEYS = new Set([
  "ArrowRight", "ArrowDown", "PageDown", " ", "Spacebar", "MediaTrackNext",
  "UIKeyInputRightArrow", "UIKeyInputDownArrow", "UIKeyInputPageDown",
]);
const PREV_KEYS = new Set([
  "ArrowLeft", "ArrowUp", "PageUp", "MediaTrackPrevious",
  "UIKeyInputLeftArrow", "UIKeyInputUpArrow", "UIKeyInputPageUp",
]);
const NEXT_KEY_CODES = new Set([32, 34, 39, 40]);
const PREV_KEY_CODES = new Set([33, 37, 38]);

/** Which way a key turns: 1 on, -1 back, 0 not a turning key. */
function keyDirection(e: KeyboardEvent): 1 | -1 | 0 {
  const space = e.key === " " || e.key === "Spacebar" || (!e.key && e.keyCode === 32);
  if (space) return e.shiftKey ? -1 : 1;
  if (NEXT_KEYS.has(e.key)) return 1;
  if (PREV_KEYS.has(e.key)) return -1;
  // only when the browser gives no usable key name
  if (!e.key || e.key === "Unidentified") {
    if (NEXT_KEY_CODES.has(e.keyCode)) return 1;
    if (PREV_KEY_CODES.has(e.keyCode)) return -1;
  }
  return 0;
}

type Loaded =
  | { state: "loading" }
  | { state: "ready"; setlist: LiveSetlist; offline: boolean }
  /** `message` missing: offline, and the event is not saved on the device. */
  | { state: "error"; message?: string };

/**
 * Where a song scrolls on with one footswitch step (see step() in LiveSetlistView), or null at its end (start).
 */
function nextScrollTop(slot: HTMLElement, dir: 1 | -1): number | null {
  const top = slot.scrollTop;
  const height = slot.clientHeight;
  const max = slot.scrollHeight - height;
  if (dir > 0 ? top >= max - 2 : top <= 2) return null;

  const base = slot.getBoundingClientRect().top - top;
  const pos = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { top: r.top - base, bottom: r.bottom - base };
  };
  const blocks = [...slot.querySelectorAll("[data-block]")];
  const stops = (els: Element[]) => els.map(pos);

  if (dir > 0) {
    const bottom = top + height;
    // the first block cut off at the bottom; if it already starts at the top (taller than the screen), its first
    // line that is cut off
    const cut = (items: { top: number; bottom: number }[]) =>
      items.find((b) => b.bottom > bottom + 1 && b.top > top + STOP_MARGIN + 1);
    const blockStops = stops(blocks);
    let stop = cut(blockStops);
    if (!stop) {
      const open = blocks.find((_, k) => blockStops[k].top <= top + STOP_MARGIN + 1 && blockStops[k].bottom > bottom + 1);
      if (open) stop = cut(stops([...open.children]));
    }
    const target = stop ? stop.top - STOP_MARGIN : top + height * 0.85;
    return Math.min(max, Math.max(target, top + 1));
  }

  // backward: the earliest stop from which the screen still reaches down to the current top
  const earliest = top - height + STOP_MARGIN;
  const fits = (items: { top: number }[]) => items.map((b) => b.top - STOP_MARGIN).filter((t) => t >= earliest && t < top - 1);
  const blockFits = fits(stops(blocks));
  let target = blockFits.length ? Math.min(...blockFits) : null;
  if (target === null) {
    const lineFits = fits(stops(blocks.flatMap((b) => [...b.children])));
    target = lineFits.length ? Math.min(...lineFits) : top - height * 0.85;
  }
  return Math.max(0, target);
}

/** How long after a tap, swipe or key a settled scroll still counts as this person's own page turn. */
const OWN_MOVE_WINDOW_MS = 2500;
/** A finger that moved this far sideways swiped (only where the browser does not handle swipes itself, see `held`). */
const SWIPE_MIN_PX = 50;

const sizeOf = (slot: HTMLElement) => `${slot.clientHeight}:${slot.scrollHeight}`;

function songNotice(song: LiveSong, t: Messages["live"]["setlist"]) {
  if (song.chordProStatus === "ok") return undefined;
  if (song.chordProStatus === "failed") {
    return <Alert severity="warning">{t.chordProFailed}</Alert>;
  }
  return (
    <Alert severity="info">
      {t.noChordPro(song.arrangement || null)}
    </Alert>
  );
}

/** How the top bar moves into and out of full screen. */
const BAR_MOTION = "320ms cubic-bezier(0.2, 0, 0, 1)";
const BAR_FADE = "200ms ease";

/** A button of the top bar: fades out and gives up its width in full screen. */
function barItem(hidden: boolean) {
  return {
    display: "flex",
    flexShrink: 0,
    overflow: "hidden",
    maxWidth: hidden ? 0 : 320,
    opacity: hidden ? 0 : 1,
    transition: `max-width ${BAR_MOTION}, opacity ${BAR_FADE}`,
  };
}

export default function LiveSetlistView({ eventId }: { eventId: number }) {
  const { t: { live: { setlist: t, dateFormats } }, dateLocale } = useI18n();
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  /** Song on screen. */
  const [songIndex, setSongIndex] = useState(0);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [keyPrefs, setKeyPrefs] = useState<Record<string, KeySettings>>({});
  const [textSize, setTextSize] = useState(DEFAULT_TEXT_SIZE);
  const [keyPicker, setKeyPicker] = useState<{ song: number; anchor: HTMLElement } | null>(null);
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null);
  const [testOpen, setTestOpen] = useState(false);
  /** Full screen: a tap on the sheet slides the top bar up and the bottom bar down, a second tap brings them back. */
  const [fullScreen, setFullScreen] = useState(false);
  const [songMenu, setSongMenu] = useState<HTMLElement | null>(null);
  const swiperRef = useRef<HTMLDivElement>(null);
  /**
   * Hidden text field that holds the focus in the song view. Since iPadOS 18, page turners like the Lekato
   * (CubeTurner chip) deliver their keys only while a text field has the focus; anywhere else they arrive nowhere.
   */
  const keySinkRef = useRef<HTMLInputElement>(null);
  const focusKeys = useCallback(() => { keySinkRef.current?.focus({ preventScroll: true }); }, []);
  const restored = useRef(false);

  // the saved copy first (opens at once, also offline), then the current state from ChurchTools
  useEffect(() => {
    const controller = new AbortController();
    let hasSaved = false;
    void loadSavedSetlist(eventId).then((saved) => {
      if (saved && !controller.signal.aborted) {
        hasSaved = true;
        setLoaded((l) => (l.state === "ready" ? l : { state: "ready", setlist: saved, offline: false }));
      }
    });
    fetchLiveSetlist(eventId, controller.signal)
      .then((setlist) => {
        setLoaded({ state: "ready", setlist, offline: false });
        void saveSetlist(setlist);
      })
      .catch(async (err: unknown) => {
        if (controller.signal.aborted) return;
        const saved = hasSaved ? null : await loadSavedSetlist(eventId);
        if (err instanceof NetworkError) {
          setLoaded((l) =>
            l.state === "ready" ? { ...l, offline: true }
              : saved ? { state: "ready", setlist: saved, offline: true }
              : { state: "error" },
          );
        } else {
          setLoaded((l) => (l.state === "ready" ? l : { state: "error", message: err instanceof Error ? err.message : String(err) }));
        }
      });
    return () => controller.abort();
  }, [eventId]);

  useEffect(() => { void getPref("textSize", DEFAULT_TEXT_SIZE).then(setTextSize); }, []);

  /** "Sync pages": follow the page turns of the others who have this event open, and lead them. */
  const [syncOn, setSyncOn] = useState(false);
  useEffect(() => { void getPref("liveSync", false).then(setSyncOn); }, []);
  const changeSync = (on: boolean) => {
    setSyncOn(on);
    void setPref("liveSync", on);
  };

  const setlist = loaded.state === "ready" ? loaded.setlist : null;
  const songs = useMemo(() => setlist?.songs ?? [], [setlist]);

  const prepared = useMemo<(PreparedSong | null)[]>(
    () => songs.map((s) => (s.chordPro ? prepareSong(s.chordPro.text, s.key) : null)),
    [songs],
  );

  // the device's key choices of these songs
  useEffect(() => {
    let current = true;
    void Promise.all(songs.map(async (s) => {
      const k = keyPrefKey(s.songId, s.arrangementId);
      return [k, await getPref<KeySettings | null>(k, null)] as const;
    })).then((entries) => {
      if (!current) return;
      const next: Record<string, KeySettings> = {};
      for (const [k, v] of entries) if (v) next[k] = v;
      setKeyPrefs(next);
    });
    return () => { current = false; };
  }, [songs]);

  const changeKey = (song: LiveSong, settings: KeySettings) => {
    const k = keyPrefKey(song.songId, song.arrangementId);
    setKeyPrefs((p) => ({ ...p, [k]: settings }));
    void setPref(k, settings);
  };
  const resetKey = (song: LiveSong) => {
    const k = keyPrefKey(song.songId, song.arrangementId);
    setKeyPrefs((p) => { const n = { ...p }; delete n[k]; return n; });
    void deletePref(k);
  };

  const changeTextSize = (step: -1 | 1) => {
    const i = Math.max(0, Math.min(TEXT_SIZES.length - 1, TEXT_SIZES.indexOf(textSize) + step));
    const size = TEXT_SIZES[i === -1 ? 2 : i];
    setTextSize(size);
    void setPref("textSize", size);
  };
  // --- navigation -----------------------------------------------------------------------------------------
  //
  // The songs sit side by side in a horizontal strip, one screen wide each; a song that is longer than the screen
  // scrolls down. The footswitch scrolls the song on screen down by a screen (keeping a few lines for orientation)
  // and, once its end is reached, moves on to the next song; backwards the same way.

  const pad = viewport.w >= 600 ? 32 : 16;

  /** The strip is on its way to a song. */
  const sliding = useRef(false);
  /** Others have not seen the end of the song yet, so a swipe must not go to the next one (`held`, see below). */
  const holdRef = useRef(false);
  /**
   * Blocks sideways swipes while the song is held. Never while the strip is sliding: Safari stops a scroll where it is
   * when the overflow changes, which left the screen stuck between two songs.
   */
  const applyHold = useCallback(() => {
    if (swiperRef.current) swiperRef.current.style.overflowX = holdRef.current && !sliding.current ? "hidden" : "auto";
  }, []);

  const scrollToSong = useCallback((i: number, smooth: boolean, at: "top" | "bottom" | "keep" = "keep") => {
    const el = swiperRef.current;
    if (!el || !el.clientWidth) return;
    if (Math.abs(el.scrollLeft - i * el.clientWidth) > 1) {
      sliding.current = true;
      applyHold();
    }
    const slot = slotRefs.current[i];
    if (slot && at === "top") slot.scrollTop = 0;
    if (slot && at === "bottom") slot.scrollTop = slot.scrollHeight;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: smooth && !reduce ? "smooth" : "auto" });
  }, [applyHold]);

  const songIndexRef = useRef(songIndex);
  useEffect(() => { songIndexRef.current = songIndex; }, [songIndex]);

  // the screen size (and whether the songs can be laid out at all). A new width (rotation, window) applies at once.
  // A new height alone waits until it has settled: the bars change it on every frame while they slide in and out of
  // full screen, and laying out every song again on each of those frames made the animation stutter.
  useLayoutEffect(() => {
    const el = swiperRef.current;
    if (!el) return;
    let settle: ReturnType<typeof setTimeout> | undefined;
    let width = 0;
    const apply = () => {
      width = el.clientWidth;
      setViewport({ w: width, h: el.clientHeight });
    };
    const observer = new ResizeObserver(() => {
      clearTimeout(settle);
      if (width > 0 && el.clientWidth === width) settle = setTimeout(apply, 150);
      else apply();
    });
    observer.observe(el);
    return () => { observer.disconnect(); clearTimeout(settle); };
  }, [loaded.state]);

  // keep the song on screen when the size changes; on first opening, the song that was open last time
  useLayoutEffect(() => {
    if (!viewport.w || !songs.length) return;
    if (!restored.current) {
      restored.current = true;
      const saved = Number(sessionStorage.getItem(posKey(eventId)) ?? 0);
      const song = Math.max(0, Math.min(songs.length - 1, Number.isFinite(saved) ? saved : 0));
      setSongIndex(song);
      songIndexRef.current = song;
    }
    scrollToSong(songIndexRef.current, false);
  }, [songs.length, eventId, scrollToSong, viewport.w]);

  const songAt = (el: HTMLElement) => Math.max(0, Math.min(songs.length - 1, Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));

  const onScroll = () => {
    const el = swiperRef.current;
    if (!el || !el.clientWidth || !songs.length) return;
    const i = songAt(el);
    sliding.current = true;
    scheduleSync();
    if (i === songIndex) return;
    if (!touch.current) leadSwipe(i);
    setSongIndex(i);
    try { sessionStorage.setItem(posKey(eventId), String(i)); } catch { /* private mode */ }
  };

  /**
   * One step of the footswitch: within the song, on to the next screen, else on to the next song (or back).
   *
   * Forward, the first section that does not fit on the screen completely moves to the top, so a verse or chorus is
   * never split across two screens if it fits on one. A section taller than the screen is moved on line by line
   * the same way. Backward, the screen before is shown so that it ends with the section above the current top.
   * With others in sync on this song, the device that sees the least decides how far it goes (stepTogether).
   */
  function step(dir: 1 | -1) {
    if (stepTogether(dir)) return;
    markOwnMove();
    const i = songIndexRef.current;
    const slot = slotRefs.current[i];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (slot) {
      const target = nextScrollTop(slot, dir);
      if (target !== null) {
        slot.scrollTo({ top: target, behavior: reduce ? "auto" : "smooth" });
        return;
      }
    }
    const song = i + dir;
    if (song < 0 || song >= songs.length) return;
    scrollToSong(song, true, dir > 0 ? "top" : "bottom");
  }

  // --- sync -----------------------------------------------------------------------------------------------
  //
  // With "Sync pages" on, a place this person moved to (footswitch, swipe, scroll, song list) goes to the
  // others: at once where it is known in advance (footswitch, buttons, song list), else once the scrolling settled. The
  // others' places are taken over. A place is a song and the line at the top of the screen, so devices with other
  // screen or text sizes land at the same spot. Places that came from the others are not sent back (their scrolling
  // has no own move), so devices never bounce each other around.
  //
  // Every device also reports which lines it sees. A page turn goes only as far as the smallest screen can follow, a
  // larger one stays at its end meanwhile, and the next song comes once everybody has seen the end of this one. Where
  // others see less, the sheet is marked (ViewBounds). The song list, dots and arrow buttons still jump at once.

  const syncState = useRef({
    ownMoveAt: 0,
    /** Place of the group: the last one sent or followed to. */
    lastKey: "",
    timer: null as ReturnType<typeof setTimeout> | null,
    /** Where a scroll that is still running will end. */
    target: null as { song: number; top: number } | null,
    /** The screen after the last scroll: a place is new only if the line at the top changed, not the screen or sheet size. */
    rest: null as { song: number; line: number; size: string } | null,
    /** What the others were last told this device sees. */
    sentView: "",
  });
  /**
   * A finger is on the sheet; the song it started on. Once the browser scrolls with it (`panning`), Chrome reports no more
   * touches, only the end of the scrolling.
   */
  const touch = useRef<{ song: number; x: number; panning?: boolean } | null>(null);
  /** What this device sees, as told to the others. */
  const [ownView, setOwnView] = useState<LiveSyncView | null>(null);
  function markOwnMove() { syncState.current.ownMoveAt = Date.now(); }

  const sync = useLiveSync({
    eventId,
    enabled: syncOn && songs.length > 0 && viewport.w > 0,
    onMove: followMove,
    isCurrent: (view) => view.place === syncState.current.lastKey,
  });
  const syncLive = syncOn && sync.status === "live";

  /** What this device sees of a song, at `top` or where it is (going to be) scrolled to. */
  function viewOf(i: number, top?: number): LiveSyncView | null {
    const song = songs[i];
    const slot = slotRefs.current[i];
    if (!song || !slot) return null;
    const { target } = syncState.current;
    const at = top ?? (target?.song === i ? target.top : slot.scrollTop);
    return { position: song.position, songId: song.songId, ...rangeAt(slot, songLines(slot), at), place: syncState.current.lastKey };
  }

  /** Remembers what this device sees; true if the others do not know it yet. */
  function noteView(view: LiveSyncView): boolean {
    const key = JSON.stringify(view);
    const changed = key !== syncState.current.sentView;
    syncState.current.sentView = key;
    if (changed) setOwnView(view);
    return changed;
  }

  function reportView() {
    const view = syncLive ? viewOf(songIndexRef.current) : null;
    if (view && noteView(view)) sync.sendView(view);
  }

  /** The others follow to a place: until they report what they see there, assume it. */
  function expectPeers(i: number, place: SongPlace, except?: string) {
    const song = songs[i];
    const slot = slotRefs.current[i];
    if (!song || !slot) return;
    const count = songLines(slot).els.length;
    sync.updatePeers((peers) => peers.map((p) => (p.view && p.id !== except
      ? { ...p, view: { position: song.position, songId: song.songId, ...expectedRange(p.view, count, place), place: syncState.current.lastKey } }
      : p)));
  }

  /** Shows a place of a song (`key`: placeKey) on this device. Returns what it sees there, before the scrolling is done. */
  function showPlace(i: number, place: SongPlace, key: string, smooth = true): LiveSyncView | null {
    const slot = slotRefs.current[i];
    if (!slot) return null;
    const state = syncState.current;
    const top = placeTop(slot, songLines(slot), place);
    state.ownMoveAt = 0;
    state.lastKey = key;
    const view = viewOf(i, top);
    state.target = { song: i, top };
    if (i !== songIndexRef.current) {
      songIndexRef.current = i;
      slot.scrollTop = top;
      scrollToSong(i, smooth);
    } else {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      slot.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
    }
    scheduleSync();
    return view;
  }

  /** Takes everybody to a place. The others hear of it at once, not only when this device has scrolled there. */
  function leadTo(i: number, place: SongPlace, smooth = true) {
    const song = songs[i];
    const slot = slotRefs.current[i];
    if (!song || !slot) return;
    const pos: LiveSyncPosition = { position: song.position, songId: song.songId, index: i, ...toWire(songLines(slot), place) };
    const view = showPlace(i, place, placeKey(pos), smooth);
    if (!view) return;
    noteView(view);
    expectPeers(i, place);
    sync.sendMove(pos, view);
  }

  /** Jumps to the start of a song (arrow buttons, dots, song list), with everybody in sync. */
  function jumpTo(i: number, smooth = true) {
    if (syncOn) leadTo(i, { line: 0 }, smooth);
    else scrollToSong(i, smooth, "top");
  }

  /** Tells the others where this person has moved to. */
  function sendPlace(i: number, line: number) {
    const song = songs[i];
    const slot = slotRefs.current[i];
    if (!song || !slot) return;
    const pos: LiveSyncPosition = { position: song.position, songId: song.songId, index: i, ...toWire(songLines(slot), { line }) };
    syncState.current.lastKey = placeKey(pos);
    const view = viewOf(i);
    if (!view) return;
    noteView(view);
    expectPeers(i, { line });
    sync.sendMove(pos, view);
  }

  /** A swipe has gone past the middle of the next song and the finger is off: the others follow now, not when it has settled. */
  function leadSwipe(i: number) {
    const { ownMoveAt, target } = syncState.current;
    const slot = slotRefs.current[i];
    // `target`: this device is scrolling to a place of the group, past other songs
    if (!syncOn || target || !slot || Date.now() - ownMoveAt > OWN_MOVE_WINDOW_MS) return;
    sendPlace(i, lineAtTop(slot, songLines(slot)));
  }

  /** Another device turned the page (or, `initial`, this one just joined the group). */
  function followMove({ pos, from }: LiveSyncMove, initial: boolean) {
    let i = songs.findIndex((s) => s.position === pos.position && s.songId === pos.songId);
    if (i < 0) i = songs.findIndex((s) => s.songId === pos.songId);
    if (i < 0 && pos.index < songs.length) i = pos.index;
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

  /** The other devices that show the given song and report what they see. */
  const peersAt = (peers: LiveSyncPeer[], song: LiveSong | undefined) =>
    peers.flatMap(({ name, view }) => (view && view.position === song?.position && view.songId === song.songId ? [{ name, view }] : []));

  /** One page turn for the whole group. False if nobody else is in sync. */
  function stepTogether(dir: 1 | -1): boolean {
    const i = songIndexRef.current;
    const slot = slotRefs.current[i];
    const others = syncLive ? peersAt(sync.peersRef.current, songs[i]) : [];
    const own = viewOf(i);
    if (!slot || !own || !syncLive || !sync.peersRef.current.length) return false;
    const line = groupStep([own, ...others.map((o) => o.view)], songLines(slot), dir);
    if (line !== null) leadTo(i, { line });
    else if (songs[i + dir]) leadTo(i + dir, dir > 0 ? { line: 0 } : "end");
    return true;
  }

  /** After scrolling settled: sends the place if this person moved there, else only what is on the screen now. */
  function scheduleSync() {
    const state = syncState.current;
    if (state.timer) clearTimeout(state.timer);
    if (!syncOn) return;
    state.timer = setTimeout(() => {
      state.timer = null;
      const el = swiperRef.current;
      if (!el || !el.clientWidth) return;
      const i = state.target?.song ?? songAt(el);
      const between = Math.abs(el.scrollLeft - i * el.clientWidth) > 1;
      // a finger holds the strip between two songs: goes on when it lets go
      if (between && touch.current && (!touch.current.panning || "onscrollend" in window)) return;
      state.target = null;
      // whatever stopped the strip on its way, it never stays between two songs
      if (between) el.scrollTo({ left: i * el.clientWidth, behavior: "instant" });
      sliding.current = false;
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
      const pos: LiveSyncPosition = { position: song.position, songId: song.songId, index: i, ...toWire(lines, { line: rest.line }) };
      const key = placeKey(pos);
      if (!moved || key === state.lastKey || Date.now() - state.ownMoveAt > OWN_MOVE_WINDOW_MS) reportView();
      else sendPlace(i, rest.line);
      // scrolling to a place of the group may take a moment to start
    }, state.target ? 250 : 120);
  }

  // what this device sees also changes without scrolling: rotation, text size, key, full screen, another song. A new
  // connection tells the others in any case.
  const onLayout = useEffectEvent(() => {
    const i = songIndexRef.current;
    const slot = slotRefs.current[i];
    const { rest } = syncState.current;
    if (slot && rest?.song === i) syncState.current.rest = { song: i, line: lineAtTop(slot, songLines(slot)), size: sizeOf(slot) };
    reportView();
  });
  useEffect(() => {
    const slot = slotRefs.current[songIndex];
    if (!syncLive || !slot) return;
    syncState.current.sentView = "";
    let settle: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      clearTimeout(settle);
      settle = setTimeout(onLayout, 150);
    });
    observer.observe(slot);
    if (slot.firstElementChild) observer.observe(slot.firstElementChild);
    return () => { observer.disconnect(); clearTimeout(settle); };
  }, [syncLive, sync.connection, songIndex, songs]);

  const othersHere = syncLive ? peersAt(sync.peers, songs[songIndex]) : [];
  const ownHere = ownView && ownView.position === songs[songIndex]?.position && ownView.songId === songs[songIndex]?.songId ? ownView : null;
  const bounds = ownHere && othersHere.length ? viewBounds(ownHere, othersHere) : null;
  /** Somebody has not seen the end of the song yet: a swipe to the next song turns the page for the group instead. */
  const held = !!ownHere && othersHere.length > 0 && [ownHere, ...othersHere.map((o) => o.view)].some((r) => !r.atEnd);

  useLayoutEffect(() => {
    holdRef.current = held;
    applyHold();
  }, [held, applyHold, loaded.state]);

  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onSwipeStart = (e: React.TouchEvent<HTMLElement>) => {
    if (!touch.current || touch.current.panning) touch.current = { song: songAt(e.currentTarget), x: e.touches[0].clientX };
    const inTab = (e.target as HTMLElement).closest("[data-scroll-x]");
    const { clientX: x, clientY: y } = e.touches[0];
    swipe.current = held && !sliding.current && e.touches.length === 1 && !(inTab && inTab.scrollWidth > inTab.clientWidth) ? { x, y } : null;
  };
  /** The finger is off the sheet. */
  const onLetGo = (el: HTMLElement) => {
    const from = touch.current;
    touch.current = null;
    if (!from) return;
    if (songAt(el) !== from.song) leadSwipe(songAt(el));
    if (sliding.current) scheduleSync();
  };
  const onSwipeEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (e.touches.length) return;
    // this person swiped while the strip was on its way to a place of the group: the swipe decides
    if (touch.current && sliding.current && Math.abs(e.changedTouches[0].clientX - touch.current.x) >= SWIPE_MIN_PX) syncState.current.target = null;
    onLetGo(e.currentTarget);
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < 2 * Math.abs(dy)) return;
    if (dx < 0) step(1);
    else if (songIndex > 0) scrollToSong(songIndex - 1, true); // the others follow as with any other swipe
  };

  // footswitch / page turner: they send arrow keys, page up/down or space, depending on their mode
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (keyPicker || settingsAnchor || songMenu || testOpen) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement | null;
    const editable = target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
    if (editable && target !== keySinkRef.current) return;
    const dir = keyDirection(e);
    if (!dir) return;
    e.preventDefault();
    step(dir);
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  // the page needs the focus to receive the keys of a page turner. iPadOS only lets a tap move the focus into a
  // text field, so this may not take there; every tap in the song view (onRootClick) sets it again.
  useEffect(() => {
    if (loaded.state !== "ready") return;
    if (!document.activeElement || document.activeElement === document.body) focusKeys();
  }, [loaded.state, focusKeys]);

  // after a tap anywhere in the song view (also on its buttons): the focus back to the hidden text field, still
  // within the tap, as iPadOS requires; not while a menu or dialog is open or when a real input was tapped
  const onRootClick = (e: React.MouseEvent) => {
    if (keyPicker || settingsAnchor || songMenu || testOpen) return;
    if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable=true]")) return;
    focusKeys();
  };
  /** Closes a menu or popover and gives the focus back to the hidden text field (within the closing tap). */
  const closeAnd = (close: () => void) => () => { close(); focusKeys(); };

  // a tap on the sheet (not a swipe or scroll: the browser sends no click then) switches full screen
  const onSheetClick = (e: React.MouseEvent) => {
    focusKeys();
    if ((e.target as HTMLElement).closest("a, button, input, [role=button]")) return;
    if (window.getSelection()?.toString()) return;
    setFullScreen((f) => !f);
  };

  // the key of every song, kept as the same objects between renders: the sheets (memo) then draw again only when
  // their song or key changes, not on every tap, scroll or full-screen switch
  const songKeys = useMemo(
    () => songs.map((song, i) => {
      const p = prepared[i];
      return p ? resolveKeys(p, keyPrefs[keyPrefKey(song.songId, song.arrangementId)] ?? null) : null;
    }),
    [songs, prepared, keyPrefs],
  );

  // --- render ---------------------------------------------------------------------------------------------

  const current = songs[songIndex];
  const currentPrepared = prepared[songIndex] ?? null;
  const currentKeys = current && currentPrepared
    ? resolveKeys(currentPrepared, keyPrefs[keyPrefKey(current.songId, current.arrangementId)] ?? null)
    : null;
  const { tempo, time } = current ? songTempo(current, currentPrepared) : { tempo: "", time: "" };
  const capo = currentKeys?.capo ?? 0;
  const eventDate = setlist?.event.startDate ? new Date(setlist.event.startDate) : null;
  const subtitle = [
    songs.length ? t.songOf(songIndex + 1, songs.length) : null,
    !syncOn ? null
      : sync.status === "live" ? (sync.peers.length ? t.inSyncWith(sync.peers.length) : t.inSync)
      : t.syncConnecting,
    tempo ? `${tempo} BPM` : null,
    time ? t.time(time) : null,
    setlist?.event.name,
    eventDate && !Number.isNaN(eventDate.getTime()) ? format(eventDate, dateFormats.event, { locale: dateLocale }) : null,
  ].filter(Boolean).join(" · ");

  // the editor works on the file in ChurchTools, so it needs a connection
  const chordPro = current?.chordPro;
  const editHref = current?.canEdit && chordPro?.arrangementId && loaded.state === "ready" && !loaded.offline
    ? chordEditorHref({ songId: current.songId, arrangementId: chordPro.arrangementId, name: chordPro.file }, `/live?event=${eventId}`)
    : null;

  const dialogSong = keyPicker ? songs[keyPicker.song] : null;
  const dialogPrepared = keyPicker ? prepared[keyPicker.song] : null;
  const dialogPref = dialogSong ? keyPrefs[keyPrefKey(dialogSong.songId, dialogSong.arrangementId)] ?? null : null;
  const dialogKeys = dialogPrepared ? resolveKeys(dialogPrepared, dialogPref) : null;

  return (
    <Box
      onClick={onRootClick}
      onPointerDownCapture={markOwnMove}
      onWheelCapture={markOwnMove}
      onTouchStartCapture={markOwnMove}
      sx={{ height: "100dvh", display: "flex", flexDirection: "column", bgcolor: "#fff" }}>
      {/* the hidden text field for the page turner's keys (keySinkRef); inputMode none: no on-screen keyboard */}
      <input
        ref={keySinkRef}
        aria-hidden
        tabIndex={-1}
        inputMode="none"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        onInput={(e) => { e.currentTarget.value = ""; }}
        style={{ position: "fixed", top: 0, left: 0, width: 1, height: 1, opacity: 0, border: 0, padding: 0, fontSize: 16, pointerEvents: "none" }}
      />
      {/* in full screen the bar fades to transparent and shrinks to the song title: buttons, subtitle and line go */}
      <AppBar
        position="static"
        sx={{
          flexShrink: 0,
          transition: `background-color ${BAR_MOTION}, border-color ${BAR_MOTION}`,
          ...(fullScreen && { backgroundColor: "transparent", borderBottomColor: "transparent", backdropFilter: "none" }),
          "@media (prefers-reduced-motion: reduce)": { transition: "none", "& *": { transition: "none !important" } },
        }}
      >
        <Toolbar
          sx={{
            minHeight: "0 !important",
            height: fullScreen ? 36 : { xs: 56, sm: 64 },
            transition: `height ${BAR_MOTION}`,
            gap: fullScreen ? 0 : 0.5,
            px: { xs: 0.5, sm: 1.5 },
          }}
        >
          <Box sx={barItem(fullScreen)} inert={fullScreen}>
            <Tooltip title={t.backToEvents}>
              <IconButton component={Link} href="/live" aria-label={t.backToEvents}>
                <ArrowBackIcon />
              </IconButton>
            </Tooltip>
          </Box>
          <ButtonBase
            onClick={(e) => setSongMenu(e.currentTarget)}
            disabled={!songs.length}
            aria-haspopup="menu"
            aria-label={t.chooseSong(current ? current.title : "", subtitle)}
            sx={{ flex: 1, minWidth: 0, justifyContent: "flex-start", textAlign: "left", borderRadius: "10px", px: 1, py: fullScreen ? 0 : 0.5, gap: 0.5, transition: `padding ${BAR_MOTION}` }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography component="h1" sx={{ fontWeight: 700, fontSize: { xs: "1rem", sm: "1.1rem" } }} noWrap>
                {current?.title ?? setlist?.event.name ?? "Live"}
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                noWrap
                aria-hidden={fullScreen || undefined}
                sx={{
                  fontSize: "0.8rem",
                  lineHeight: 1.43,
                  maxHeight: fullScreen ? 0 : "1.43em",
                  opacity: fullScreen ? 0 : 1,
                  transition: `max-height ${BAR_MOTION}, opacity ${BAR_FADE}`,
                }}
              >
                {subtitle || "\u00a0"}
              </Typography>
            </Box>
            {songs.length > 0 && (
              <ExpandMoreIcon
                sx={{ color: colors.onSurfaceVariant, flexShrink: 0, opacity: fullScreen ? 0 : 1, transition: `opacity ${BAR_FADE}` }}
              />
            )}
          </ButtonBase>
          {current && currentPrepared && currentKeys && (
            <Box sx={barItem(fullScreen)} inert={fullScreen}>
              <Button
                variant="outlined"
                size="small"
                startIcon={<TuneIcon />}
                onClick={(e) => setKeyPicker({ song: songIndex, anchor: e.currentTarget })}
                aria-haspopup="dialog"
                aria-label={t.changeKey(keyName(currentKeys.key, currentPrepared.german), capo)}
                sx={{ flexShrink: 0, borderRadius: "8px", whiteSpace: "nowrap", minWidth: 0 }}
              >
                <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>{t.keyButton}</Box>
                {keyName(currentKeys.key, currentPrepared.german)}
                {capo > 0 && (
                  // the chords as shown, played with this capo, sound in the song's key
                  <Box component="span" sx={{ fontWeight: 400, ml: 0.75, color: colors.onSurfaceVariant }}>{t.capo(capo)}</Box>
                )}
              </Button>
            </Box>
          )}
          <Box sx={barItem(fullScreen)} inert={fullScreen}>
            <Tooltip title={t.settings}>
              <IconButton
                onClick={(e) => setSettingsAnchor(e.currentTarget)}
                aria-label={t.settingsLabel}
                aria-haspopup="dialog"
              >
                <SettingsIcon />
              </IconButton>
            </Tooltip>
          </Box>
        </Toolbar>
      </AppBar>

      {loaded.state === "loading" && <LinearProgress />}
      {loaded.state === "error" && (
        <Box sx={{ p: 2 }}>
          <Alert severity="error">{loaded.message ?? t.offlineNotSaved}</Alert>
        </Box>
      )}
      {loaded.state === "ready" && loaded.offline && (
        <Alert severity="info" sx={{ borderRadius: 0, py: 0 }}>
          {t.offlineSaved(format(new Date(loaded.setlist.fetchedAt), dateFormats.savedAt, { locale: dateLocale }))}
        </Alert>
      )}
      {loaded.state === "ready" && songs.length === 0 && (
        <Box sx={{ p: 2 }}>
          <Alert severity="info">{t.noSongs}</Alert>
        </Box>
      )}

      <Box
        ref={swiperRef}
        onScroll={onScroll}
        onClick={onSheetClick}
        onTouchStart={onSwipeStart}
        onTouchEnd={onSwipeEnd}
        onTouchCancel={() => { swipe.current = null; if (touch.current) touch.current.panning = true; syncState.current.target = null; }}
        onScrollEnd={(e) => { if (touch.current?.panning) onLetGo(swiperRef.current ?? e.currentTarget); }}
        tabIndex={-1}
        sx={{
          outline: "none",
          flex: 1,
          minHeight: 0,
          display: "flex",
          // overflowX: applyHold
          overflowY: "hidden",
          scrollSnapType: "x mandatory",
          overscrollBehaviorX: "contain",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        }}
      >
        {viewport.w > 0 && songs.map((song, i) => {
          const p = prepared[i];
          const keys = songKeys[i] ?? null;
          return (
            <Box
              key={`${song.position}-${song.songId}`}
              ref={(el: HTMLDivElement | null) => { slotRefs.current[i] = el; }}
              onScroll={scheduleSync}
              role="group"
              aria-roledescription={t.songRole}
              aria-label={t.songSlide(i + 1, songs.length, song.title)}
              aria-hidden={i !== songIndex ? true : undefined}
              sx={{
                flex: "0 0 auto",
                width: viewport.w,
                height: "100%",
                overflowY: "auto",
                overscrollBehaviorY: "contain",
                scrollSnapAlign: "start",
                scrollSnapStop: "always",
                borderRight: i < songs.length - 1 ? `1px solid ${colors.outlineVariant}` : "none",
                boxSizing: "border-box",
                px: `${pad}px`,
              }}
            >
              <Box sx={{ position: "relative", "--sheet-size": `${textSize}px` }}>
                <FitColumns
                  textSize={textSize}
                  width={viewport.w - 2 * pad}
                  height={viewport.h}
                  layoutKey={`${p ? 1 : 0}:${keys?.key ?? ""}`}
                >
                  <ChordSheet prepared={p} keys={keys} notice={songNotice(song, t)} />
                </FitColumns>
                {i === songIndex && bounds && <ViewBounds upper={bounds.upper} lower={bounds.lower} />}
              </Box>
            </Box>
          );
        })}
      </Box>

      {songs.length > 0 && (
        <Collapse in={!fullScreen} sx={{ flexShrink: 0 }}>
          <Box
            component="nav"
            aria-label={t.browseSongs}
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: `1px solid ${colors.outlineVariant}`,
              bgcolor: colors.surfaceLow,
              px: 0.5,
              pb: "env(safe-area-inset-bottom)",
            }}
          >
            <IconButton onClick={() => jumpTo(songIndex - 1)} disabled={songIndex === 0} aria-label={t.previousSong}>
              <ChevronLeftIcon />
            </IconButton>
            <Box sx={{ display: "flex", gap: 0.75, alignItems: "center" }} aria-hidden>
              {songs.map((s, i) => (
                <Box
                  key={i}
                  onClick={() => jumpTo(i)}
                  title={s.title}
                  sx={{
                    width: i === songIndex ? 18 : 8,
                    height: 8,
                    borderRadius: 4,
                    bgcolor: i === songIndex ? colors.accent : colors.outlineVariant,
                    transition: "width 150ms",
                    cursor: "pointer",
                  }}
                />
              ))}
            </Box>
            <IconButton onClick={() => jumpTo(songIndex + 1)} disabled={songIndex >= songs.length - 1} aria-label={t.nextSong}>
              <ChevronRightIcon />
            </IconButton>
          </Box>
        </Collapse>
      )}

      <Menu
        anchorEl={songMenu}
        open={!!songMenu}
        onClose={closeAnd(() => setSongMenu(null))}
        disableRestoreFocus
        disableEnforceFocus
      >
        {songs.map((s, i) => (
          <MenuItem
            key={i}
            selected={i === songIndex}
            onClick={() => { setSongMenu(null); focusKeys(); jumpTo(i, false); }}
          >
            <ListItemText
              primary={`${i + 1}. ${s.title}`}
              secondary={s.chordProStatus === "ok" ? s.arrangement : t.noChords}
            />
          </MenuItem>
        ))}
      </Menu>

      {dialogSong && dialogPrepared && dialogKeys && (
        <KeyPicker
          anchorEl={keyPicker?.anchor ?? null}
          prepared={dialogPrepared}
          keys={dialogKeys}
          customized={dialogPref !== null}
          onChange={(s) => changeKey(dialogSong, s)}
          onReset={() => resetKey(dialogSong)}
          onClose={closeAnd(() => setKeyPicker(null))}
        />
      )}

      <FootswitchTest open={testOpen} onClose={closeAnd(() => setTestOpen(false))} />

      <SongSettings
        anchorEl={settingsAnchor}
        song={current ?? null}
        prepared={currentPrepared}
        keys={currentKeys}
        textSize={textSize}
        canShrink={textSize > TEXT_SIZES[0]}
        canGrow={textSize < TEXT_SIZES[TEXT_SIZES.length - 1]}
        onTextSize={changeTextSize}
        onTestFootswitch={() => { setSettingsAnchor(null); setTestOpen(true); }}
        sync={{ on: syncOn, status: sync.status, others: sync.peers.map((p) => p.name), direct: sync.direct, onChange: changeSync }}
        editHref={editHref}
        onClose={closeAnd(() => setSettingsAnchor(null))}
      />
    </Box>
  );
}
