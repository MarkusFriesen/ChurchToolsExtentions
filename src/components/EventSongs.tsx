"use client";

import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";
import LinearProgress from "@mui/material/LinearProgress";
import SongSelector from "@/components/SongSelector";
import { useEventSongs } from "@/hooks/useEventSongs";
import { useT } from "@/i18n/client";

interface EventSongsProps {
  eventId: number;
  /** The songs are there and have slid open. */
  onOpened: () => void;
}

/** Loads the songs of an event, then slides them open. */
export default function EventSongs({ eventId, onOpened }: EventSongsProps) {
  const { download: { songs: t } } = useT();
  const { agenda, rows, loading, error } = useEventSongs(eventId);

  if (loading) return <LinearProgress />;
  return (
    <Collapse
      in
      appear
      timeout={220}
      onEntered={onOpened}
      sx={{ "@media (prefers-reduced-motion: reduce)": { transition: "none !important" } }}
    >
      {agenda && rows.length > 0 ? (
        <SongSelector eventId={eventId} agendaName={agenda.name} rows={rows} />
      ) : (
        <Alert severity={error ? "error" : "info"} sx={{ m: 2 }}>
          {error ?? (agenda ? t.noSongs(agenda.name) : t.noAgenda)}
        </Alert>
      )}
    </Collapse>
  );
}
