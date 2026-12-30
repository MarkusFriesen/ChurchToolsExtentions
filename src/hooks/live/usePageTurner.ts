"use client";

import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { keyDirection } from "@/lib/client/pageTurner";
import { isTourOpen } from "@/lib/client/tour";

interface Options {
  /** The songs are shown. */
  ready: boolean;
  /** A menu or dialog is open: it gets the keys. */
  paused: boolean;
  onTurn: (dir: 1 | -1) => void;
}

/**
 * Footswitch / page turner: they send arrow keys, page up/down or space, depending on their mode.
 *
 * `keySinkRef` is for a hidden text field that holds the focus in the song view (KeySink). Since iPadOS 18, page
 * turners like the Lekato (CubeTurner chip) deliver their keys only while a text field has the focus; anywhere else
 * they arrive nowhere.
 */
export function usePageTurner({ ready, paused, onTurn }: Options) {
  const keySinkRef = useRef<HTMLInputElement>(null);
  const focusKeys = useCallback(() => { keySinkRef.current?.focus({ preventScroll: true }); }, []);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (paused || isTourOpen() || e.altKey || e.ctrlKey || e.metaKey) return;
    const target = e.target as HTMLElement | null;
    const editable = target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
    if (editable && target !== keySinkRef.current) return;
    const dir = keyDirection(e);
    if (!dir) return;
    e.preventDefault();
    onTurn(dir);
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  // the page needs the focus to receive the keys of a page turner. iPadOS only lets a tap move the focus into a
  // text field, so this may not take there; every tap in the song view (onRootClick) sets it again.
  useEffect(() => {
    if (!ready) return;
    if (!document.activeElement || document.activeElement === document.body) focusKeys();
  }, [ready, focusKeys]);

  // after a tap anywhere in the song view (also on its buttons): the focus back to the hidden text field, still
  // within the tap, as iPadOS requires; not while a menu or dialog is open or when a real input was tapped
  const onRootClick = (e: React.MouseEvent) => {
    if (paused) return;
    if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable=true]")) return;
    focusKeys();
  };

  return { keySinkRef, focusKeys, onRootClick };
}
