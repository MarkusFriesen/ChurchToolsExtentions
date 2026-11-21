"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FileStatus, SongFileRow, StatusCounts } from "@/lib/syncTypes";
import { fetchSongFiles } from "@/lib/client/syncApi";

export const GROUP_PAGE_SIZE = 100;

/** `${status}:${page}` */
type PageId = string;

interface GroupState {
  /** Search the shown counts and pages belong to (lags behind while a new search loads). */
  q: string;
  counts: StatusCounts | null;
  pages: Record<PageId, SongFileRow[]>;
  /** `${q}|${reloadKey}` each page was loaded with; older pages stay visible until refetched. */
  pageKeys: Record<PageId, string>;
  error: string | null;
}

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/**
 * The file list grouped by status: per-status counts for the search, and server-side pages
 * per status, fetched only for the rows the virtual list shows (`setNeeded`). A new search keeps
 * the current list on screen until its counts arrive, then swaps in one step.
 */
export function useGroupedSongFiles(q: string, reloadKey: string) {
  const [state, setState] = useState<GroupState>({ q, counts: null, pages: {}, pageKeys: {}, error: null });
  const [needed, setNeeded] = useState("");
  const inflight = useRef(new Map<string, AbortController>());

  // counts per status for the current search (and the switch to a new search)
  useEffect(() => {
    const controller = new AbortController();
    fetchSongFiles({ q, status: "all" }, 0, 1, controller.signal)
      .then((page) =>
        setState((prev) =>
          prev.q === q
            ? { ...prev, counts: page.counts, error: null }
            : { q, counts: page.counts, pages: {}, pageKeys: {}, error: null },
        ),
      )
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setState((prev) => ({ ...prev, error: message(err) }));
      });
    return () => controller.abort();
  }, [q, reloadKey]);

  // abort page requests of a search that is no longer shown
  const shownQ = state.q;
  useEffect(() => {
    const requests = inflight.current;
    return () => {
      for (const controller of requests.values()) controller.abort();
      requests.clear();
    };
  }, [shownQ]);

  const { pageKeys } = state;
  useEffect(() => {
    if (shownQ !== q) return; // wait until the new search's counts are shown
    const fresh = `${q}|${reloadKey}`;
    for (const id of needed.split(",").filter(Boolean)) {
      if (pageKeys[id] === fresh) continue;
      const requestKey = `${fresh}|${id}`;
      if (inflight.current.has(requestKey)) continue;
      const [status, pageText] = id.split(":");
      const page = Number(pageText);
      const controller = new AbortController();
      inflight.current.set(requestKey, controller);
      fetchSongFiles({ q, status: status as FileStatus }, page * GROUP_PAGE_SIZE, GROUP_PAGE_SIZE, controller.signal)
        .then((result) => {
          setState((prev) =>
            prev.q !== q
              ? prev
              : {
                  ...prev,
                  counts: result.counts,
                  pages: { ...prev.pages, [id]: result.items },
                  pageKeys: { ...prev.pageKeys, [id]: fresh },
                  error: null,
                },
          );
        })
        .catch((err: unknown) => {
          if (!controller.signal.aborted) setState((prev) => ({ ...prev, error: message(err) }));
        })
        .finally(() => {
          if (inflight.current.get(requestKey) === controller) inflight.current.delete(requestKey);
        });
    }
  }, [needed, q, shownQ, reloadKey, pageKeys]);

  /** Replaces a row in the loaded pages (immediate feedback after an action). */
  const replaceRow = useCallback((row: SongFileRow) => {
    setState((prev) => {
      const pages: Record<PageId, SongFileRow[]> = {};
      for (const [id, rows] of Object.entries(prev.pages)) {
        pages[id] = rows.map((r) => (r.name.toLowerCase() === row.name.toLowerCase() ? row : r));
      }
      return { ...prev, pages };
    });
  }, []);

  const getRow = (status: FileStatus, index: number): SongFileRow | undefined =>
    state.pages[`${status}:${Math.floor(index / GROUP_PAGE_SIZE)}`]?.[index % GROUP_PAGE_SIZE];

  return {
    /** The search the shown list belongs to. */
    shownQ,
    /** A new search is loading. */
    searching: shownQ !== q,
    counts: state.counts,
    error: state.error,
    getRow,
    setNeeded,
    replaceRow,
  };
}
