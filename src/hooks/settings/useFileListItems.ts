"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { GROUP_HEIGHT } from "@/components/settings/files/GroupHeader";
import { GROUP_ORDER } from "@/components/settings/format";
import type { FileStatus, StatusCounts } from "@/lib/syncTypes";
import { GROUP_PAGE_SIZE } from "./useGroupedSongFiles";

/** Initial size estimates; the real heights are measured (rows wrap on narrow screens). */
export const ROW_ESTIMATE = { wide: 64, narrow: 88, narrowConflict: 108 };

export interface ListItem {
  kind: "group" | "row";
  status: FileStatus;
  /** Group: number of files; row: index inside the group. */
  value: number;
}

function buildItems(counts: StatusCounts, openKey: string): ListItem[] {
  const list: ListItem[] = [];
  GROUP_ORDER.forEach((status, i) => {
    const count = counts[status];
    if (!count) return;
    list.push({ kind: "group", status, value: count });
    if (openKey[i] !== "1") return;
    for (let index = 0; index < count; index++) list.push({ kind: "row", status, value: index });
  });
  return list;
}

/** Distance of the list from the top of the page (the window scrolls, not the list). */
function useScrollMargin() {
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    // fires once on observe() and whenever the layout above the list changes
    const observer = new ResizeObserver(() => setScrollMargin(list.getBoundingClientRect().top + window.scrollY));
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);
  return { listRef, scrollMargin };
}

/** The group headings and the files of the open groups as one virtual list. `wide`: one line per file. */
export function useFileListItems(counts: StatusCounts, isOpen: (status: FileStatus) => boolean, wide: boolean) {
  const openKey = GROUP_ORDER.map((s) => (isOpen(s) ? "1" : "0")).join("");
  const items = useMemo(() => buildItems(counts, openKey), [counts, openKey]);
  const { listRef, scrollMargin } = useScrollMargin();

  const layout = wide ? "wide" : "narrow";
  const getItemKey = useCallback(
    (i: number) => {
      const item = items[i];
      return item.kind === "group" ? `g:${item.status}` : `r:${item.status}:${item.value}:${layout}`;
    },
    [items, layout],
  );

  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: (i) => {
      const item = items[i];
      if (!item || item.kind === "group") return GROUP_HEIGHT;
      if (wide) return ROW_ESTIMATE.wide;
      return item.status === "conflict" ? ROW_ESTIMATE.narrowConflict : ROW_ESTIMATE.narrow;
    },
    getItemKey,
    overscan: 10,
    scrollMargin,
  });

  const pages = virtualizer.getVirtualItems()
    .map((v) => items[v.index])
    .filter((item): item is ListItem => item?.kind === "row")
    .map((item) => `${item.status}:${Math.floor(item.value / GROUP_PAGE_SIZE)}`);

  return {
    listRef,
    items,
    virtualizer,
    /** Pages of the files on screen, for useGroupedSongFiles. */
    neededKey: [...new Set(pages)].sort().join(","),
  };
}
