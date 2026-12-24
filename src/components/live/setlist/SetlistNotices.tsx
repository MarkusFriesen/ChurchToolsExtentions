"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import { format } from "date-fns";
import type { LoadedSetlist } from "@/hooks/live/useLiveSetlist";
import { useI18n } from "@/i18n/client";

/** What there is to say about loading the setlist: in progress, failed, the saved copy, or no songs in it. */
export default function SetlistNotices({ loaded }: { loaded: LoadedSetlist }) {
  const { t: { live: { setlist: t, dateFormats } }, dateLocale } = useI18n();

  if (loaded.state === "loading") return <LinearProgress />;
  if (loaded.state === "error") {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error">{loaded.message ?? t.offlineNotSaved}</Alert>
      </Box>
    );
  }
  const { setlist, offline } = loaded;
  return (
    <>
      {offline && (
        <Alert severity="info" sx={{ borderRadius: 0, py: 0 }}>
          {t.offlineSaved(format(new Date(setlist.fetchedAt), dateFormats.savedAt, { locale: dateLocale }))}
        </Alert>
      )}
      {setlist.songs.length === 0 && (
        <Box sx={{ p: 2 }}>
          <Alert severity="info">{t.noSongs}</Alert>
        </Box>
      )}
    </>
  );
}
