"use client";

import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { SongFileRow } from "@/lib/syncTypes";
import { useT } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
import When from "./When";

type Texts = Messages["settings"]["files"]["dates"];

/** What happened (and when), then the other side - only where they differ. */
function describe(row: SongFileRow, t: Texts, stacked: boolean): { first: ReactNode; others: ReactNode[] } {
  const remote = row.remote?.modifiedDate;
  const local = row.local?.modifiedAt;
  switch (row.status) {
    case "conflict": {
      const inChurchTools = <>{t.churchTools} <When iso={remote} /></>;
      const here = <>{t.local} <When iso={local} /></>;
      return { first: t.bothChanged, others: stacked ? [inChurchTools, here] : [<>{inChurchTools} · {here}</>] };
    }
    case "local-changed":
      return {
        first: <>{t.changedLocally} <When iso={local} /></>,
        others: remote ? [<>{t.churchToolsVersion} <When iso={remote} /></>] : [],
      };
    case "remote-newer":
      return {
        first: <>{t.newInChurchTools} <When iso={remote} /></>,
        others: row.syncedVersion ? [<>{t.hereVersion} <When iso={row.syncedVersion} /></>] : [],
      };
    case "remote-only":
      return { first: t.notLoaded, others: [<>{t.churchToolsVersion} <When iso={remote} /></>] };
    case "local-only":
      return { first: t.notInChurchTools, others: [<>{t.localSince} <When iso={local} /></>] };
    default:
      return { first: <>{t.version} <When iso={remote} /></>, others: [] };
  }
}

/**
 * The dates of a file. `stacked` (narrow screens): lines wrap instead of being cut, and a conflict lists both sides on
 * separate lines.
 */
export default function DateLines({ row, stacked }: { row: SongFileRow; stacked: boolean }) {
  const { settings: { files: { dates } } } = useT();
  const { first, others } = describe(row, dates, stacked);

  return (
    <Box sx={{ minWidth: 0, fontVariantNumeric: "tabular-nums" }}>
      <Typography variant="body2" noWrap={!stacked}>{first}</Typography>
      {others.map((line, i) => (
        <Typography key={i} variant="caption" component="p" color="text.secondary" noWrap={!stacked}>
          {line}
        </Typography>
      ))}
    </Box>
  );
}
