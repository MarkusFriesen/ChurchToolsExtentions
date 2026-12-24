"use client";

import { useState } from "react";
import type { FileStatus } from "@/lib/syncTypes";

/** Problem groups are open, the in-sync majority is folded. */
const INITIAL: Record<FileStatus, boolean> = {
  conflict: true,
  "local-changed": true,
  "remote-newer": true,
  "remote-only": true,
  "local-only": true,
  "in-sync": false,
};

/** Which status groups are open. While searching every group is, until it is closed for this search. */
export function useOpenGroups(q: string) {
  const [open, setOpen] = useState(INITIAL);
  const [searchClosed, setSearchClosed] = useState<{ q: string; closed: FileStatus[] }>({ q, closed: [] });
  if (searchClosed.q !== q) setSearchClosed({ q, closed: [] });

  const isOpen = (status: FileStatus) => (q ? !searchClosed.closed.includes(status) : open[status]);

  function toggle(status: FileStatus) {
    if (!q) {
      setOpen((prev) => ({ ...prev, [status]: !prev[status] }));
      return;
    }
    setSearchClosed(({ closed }) => ({
      q,
      closed: closed.includes(status) ? closed.filter((s) => s !== status) : [...closed, status],
    }));
  }

  return { isOpen, toggle };
}
