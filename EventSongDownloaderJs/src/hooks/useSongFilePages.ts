"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FileStatus, SongFileRow, StatusCounts } from "@/lib/syncTypes";
import { fetchSongFiles } from "@/lib/client/syncApi";

export const FILE_PAGE_SIZE = 100;

interface PagesState {
  /** Search + status filter the pages belong to; a new query starts from scratch. */
  queryKey: string;
  /** Pages loaded for an older reload key stay visible until they are refetched. */
  reloadKey: string;
  total: number | null;
  counts: StatusCounts | null;
  catalogFetchedAt: string | null;
  pages: Record<number, SongFileRow[]>;
  /** `${queryKey}|${reloadKey}` each page was loaded with. */
  pageKeys: Record<number, string>;
  error: string | null;
}

const emptyState = (queryKey: string, reloadKey: string): PagesState => ({
  queryKey,
  reloadKey,
  total: null,
  counts: null,
  catalogFetchedAt: null,
  pages: {},
  pageKeys: {},
  error: null,
});

/**
 * Server-side paged file list for a virtualized view: only the pages covering the visible
 * range (`setRange`) are fetched. Changing `reloadKey` refetches the visible pages while the old
 * rows stay on screen.
 */
export function useSongFilePages(q: string, status: FileStatus | "all", reloadKey: string) {
  const queryKey = `${status}\u0000${q}`;
  const [state, setState] = useState<PagesState>(() => emptyState(queryKey, reloadKey));
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const inflight = useRef(new Map<string, AbortController>());

  // adjust state while rendering (see https://react.dev/learn/you-might-not-need-an-effect)
  if (state.queryKey !== queryKey) {
    setState(emptyState(queryKey, reloadKey));
    setRange([0, 0]);
  } else if (state.reloadKey !== reloadKey) {
    setState({ ...state, reloadKey });
  }

  // abort requests of an outdated query
  useEffect(() => {
    const requests = inflight.current;
    return () => {
      for (const controller of requests.values()) controller.abort();
      requests.clear();
    };
  }, [queryKey]);

  const { pageKeys } = state;
  useEffect(() => {
    const fresh = `${queryKey}|${reloadKey}`;
    const firstPage = Math.floor(range[0] / FILE_PAGE_SIZE);
    const lastPage = Math.floor(range[1] / FILE_PAGE_SIZE);
    for (let page = firstPage; page <= lastPage; page++) {
      if (pageKeys[page] === fresh) continue;
      const requestKey = `${fresh}|${page}`;
      if (inflight.current.has(requestKey)) continue;
      const controller = new AbortController();
      inflight.current.set(requestKey, controller);
      fetchSongFiles({ q, status }, page * FILE_PAGE_SIZE, FILE_PAGE_SIZE, controller.signal)
        .then((result) => {
          setState((prev) =>
            prev.queryKey !== queryKey
              ? prev
              : {
                  ...prev,
                  total: result.total,
                  counts: result.counts,
                  catalogFetchedAt: result.catalogFetchedAt,
                  pages: { ...prev.pages, [page]: result.items },
                  pageKeys: { ...prev.pageKeys, [page]: fresh },
                  error: null,
                },
          );
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setState((prev) => (prev.queryKey !== queryKey ? prev : { ...prev, error: err instanceof Error ? err.message : String(err) }));
        })
        .finally(() => {
          if (inflight.current.get(requestKey) === controller) inflight.current.delete(requestKey);
        });
    }
  }, [range, queryKey, reloadKey, pageKeys, q, status]);

  const updateRange = useCallback((first: number, last: number) => {
    setRange((prev) => (prev[0] === first && prev[1] === last ? prev : [first, last]));
  }, []);

  /** Replaces a row in the loaded pages (immediate feedback after an action). */
  const replaceRow = useCallback((row: SongFileRow) => {
    setState((prev) => {
      const pages: Record<number, SongFileRow[]> = {};
      for (const [key, rows] of Object.entries(prev.pages)) {
        pages[Number(key)] = rows.map((r) => (r.name.toLowerCase() === row.name.toLowerCase() ? row : r));
      }
      return { ...prev, pages };
    });
  }, []);

  const getRow = (index: number): SongFileRow | undefined =>
    state.pages[Math.floor(index / FILE_PAGE_SIZE)]?.[index % FILE_PAGE_SIZE];

  const loading = Object.keys(state.pageKeys).length === 0 && state.error === null;

  return {
    total: state.total,
    counts: state.counts,
    catalogFetchedAt: state.catalogFetchedAt,
    error: state.error,
    loading,
    getRow,
    setRange: updateRange,
    replaceRow,
  };
}
