"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import DownloadIcon from "@mui/icons-material/Download";
import FolderZipOutlined from "@mui/icons-material/FolderZipOutlined";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { useDayAgendas, type DayAgenda } from "@/hooks/useDayAgendas";
import { exportSongBeamer, saveFile } from "@/lib/client/api";
import { eventStart } from "@/lib/client/dates";
import { colors } from "@/theme";
import type { CtEvent } from "@/lib/types";

interface SongBeamerExportProps {
  day: Date;
  /** Events of the selected day, sorted by start time. */
  events: CtEvent[];
  selectedEventId: number | null;
}

/** Key of the running download: an event id or "day" for the combined ZIP. */
type Busy = number | "day" | null;

function songLabel(count: number): string {
  return count === 1 ? "1 Lied" : `${count} Lieder`;
}

function AgendaInfo({ item }: { item: DayAgenda }) {
  if (item.agenda === undefined) return <Skeleton width={160} />;
  if (item.error) {
    return (
      <Typography variant="body2" color="error">
        {item.error}
      </Typography>
    );
  }
  if (item.agenda === null) {
    return (
      <Typography variant="body2" color="text.secondary">
        Kein Ablaufplan
      </Typography>
    );
  }
  return (
    <Typography variant="body2" color="text.secondary">
      {item.agenda.name} · {songLabel(item.songCount)}
    </Typography>
  );
}

export default function SongBeamerExport({ day, events, selectedEventId }: SongBeamerExportProps) {
  const { items } = useDayAgendas(events);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  const exportable = items.filter((item) => item.agenda);
  const dayLabel = format(day, "EEEE, d. MMMM", { locale: de });

  async function download(target: Exclude<Busy, null>) {
    if (busy !== null) return;
    setBusy(target);
    setError(null);
    try {
      if (target === "day") {
        const fileName = `SongBeamer ${format(day, "yyyy-MM-dd")}.zip`;
        const blob = await exportSongBeamer({
          eventIds: exportable.map((item) => item.event.id),
          fileName,
        });
        saveFile(blob, fileName);
      } else {
        const item = items.find((i) => i.event.id === target);
        const fileName = `${item?.agenda?.name ?? "songbeamer"}.zip`;
        const blob = await exportSongBeamer({ eventIds: [target], fileName });
        saveFile(blob, fileName);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Paper
      component="section"
      aria-labelledby="songbeamer-export-title"
      sx={{ mt: 3, border: "1px solid", borderColor: colors.outlineVariant, overflow: "hidden" }}
    >
      <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start", p: 2, pb: 1.5 }}>
        <FolderZipOutlined sx={{ color: colors.primary, mt: 0.25 }} />
        <Box sx={{ minWidth: 0 }}>
          <Typography id="songbeamer-export-title" variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            SongBeamer-Export
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Ablaufplan (Schedule.col) mit allen Liedern als .sng-Dateien in einer ZIP-Datei – direkt
            in SongBeamer öffnen.
          </Typography>
        </Box>
      </Box>

      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
        {items.map((item) => {
          const start = eventStart(item.event);
          const selected = item.event.id === selectedEventId;
          const running = busy === item.event.id;
          return (
            <Box
              component="li"
              key={item.event.id}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 2,
                px: 2,
                py: 1.25,
                borderTop: "1px solid",
                borderColor: colors.surfaceContainer,
                bgcolor: selected ? colors.accentLow : "transparent",
              }}
            >
              <Typography
                variant="body2"
                sx={{ width: 48, flexShrink: 0, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}
              >
                {format(start, "HH:mm")}
              </Typography>
              <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                <Typography sx={{ fontWeight: 600 }} noWrap>
                  {item.event.name}
                </Typography>
                <AgendaInfo item={item} />
              </Box>
              <Button
                variant="outlined"
                size="small"
                startIcon={<DownloadIcon />}
                loading={running}
                loadingPosition="start"
                disabled={!item.agenda || (busy !== null && !running)}
                onClick={() => download(item.event.id)}
                aria-label={`SongBeamer-ZIP für ${item.event.name} um ${format(start, "HH:mm")} Uhr herunterladen`}
                sx={{ flexShrink: 0 }}
              >
                ZIP
              </Button>
            </Box>
          );
        })}
      </Box>

      {error && (
        <Alert severity="error" sx={{ mx: 2, mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {exportable.length > 1 && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            flexWrap: "wrap",
            px: 2,
            py: 1.5,
            borderTop: "1px solid",
            borderColor: colors.surfaceContainer,
            bgcolor: colors.surfaceLow,
          }}
        >
          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            loading={busy === "day"}
            loadingPosition="start"
            disabled={busy !== null && busy !== "day"}
            onClick={() => download("day")}
          >
            Alle {exportable.length} Events als ZIP
          </Button>
          <Typography variant="body2" color="text.secondary">
            {dayLabel}: ein Ordner pro Ablaufplan
          </Typography>
        </Box>
      )}

      <Box role="status" aria-live="polite">
        {busy !== null && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ px: 2, py: 1.25, borderTop: "1px solid", borderColor: colors.surfaceContainer }}
          >
            Export wird in ChurchTools erstellt und geladen …
          </Typography>
        )}
      </Box>
    </Paper>
  );
}
