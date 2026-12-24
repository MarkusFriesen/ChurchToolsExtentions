"use client";

import { useFormat } from "../format";

/** A date as "2 hours ago", in full on hover. */
export default function When({ iso }: { iso: string | null | undefined }) {
  const { formatFull, formatRelative } = useFormat();
  return (
    <time dateTime={iso ?? undefined} title={formatFull(iso)}>
      {formatRelative(iso)}
    </time>
  );
}
