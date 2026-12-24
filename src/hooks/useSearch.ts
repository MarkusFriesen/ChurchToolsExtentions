"use client";

import { useCallback, useEffect, useState } from "react";

const SEARCH_DELAY_MS = 250;

/** A search field: `search` is its text, `q` what to search for (follows shortly after the last key). */
export function useSearch() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  /** Fills in the field and searches at once. */
  const searchNow = useCallback((text: string) => {
    setSearch(text);
    setQ(text);
  }, []);

  return { search, setSearch, q, searchNow };
}
