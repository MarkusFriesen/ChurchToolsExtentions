"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Divider from "@mui/material/Divider";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import DownloadIcon from "@mui/icons-material/Download";
import FolderZipOutlined from "@mui/icons-material/FolderZipOutlined";
import type { SongRow } from "@/hooks/useEventSongs";
import { exportSongBeamer, mergeSongs, saveFile } from "@/lib/client/api";
import { colors } from "@/theme";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";
import { errorMessage } from "@/lib/errorMessage";

interface SongSelectorProps {
  eventId: number;
  agendaName: string;
  rows: SongRow[];
}

/** The songs of an event, all ticked at first, and what to download: one PDF of the ticked ones, or for SongBeamer. */
export default function SongSelector({ eventId, agendaName, rows }: SongSelectorProps) {
  const { download: { songs: t } } = useT();
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [working, setWorking] = useState<"pdf" | "songbeamer" | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const withFile = rows.flatMap(({ key, songName, file }) => (file ? [{ key, songName, file }] : []));
  const ticked = withFile.filter((row) => !unticked.has(row.key));
  const allTicked = withFile.length > 0 && ticked.length === withFile.length;

  const toggleAll = () => setUnticked(new Set(allTicked ? withFile.map((row) => row.key) : []));

  function toggleRow(key: string) {
    const next = new Set(unticked);
    if (!next.delete(key)) next.add(key);
    setUnticked(next);
  }

  async function download(kind: "pdf" | "songbeamer", fileName: string, load: () => Promise<Blob>) {
    setWorking(kind);
    setDownloadError(null);
    try {
      saveFile(await load(), fileName);
    } catch (err) {
      setDownloadError(errorMessage(err));
    } finally {
      setWorking(null);
    }
  }

  function downloadPdf() {
    const fileName = `${agendaName}.pdf`;
    void download("pdf", fileName, () => mergeSongs({
      fileUrls: ticked.map((row) => row.file.fileUrl),
      fileNames: ticked.map((row) => `${row.songName} – ${row.file.name}`),
      fileName,
    }));
  }

  /** The agenda as a SongBeamer ZIP: schedule (Schedule.col) and the .sng files of all planned songs. */
  function downloadSongBeamer() {
    const fileName = `${agendaName}.zip`;
    void download("songbeamer", fileName, () => exportSongBeamer({ eventIds: [eventId], fileName }));
  }

  return (
    <Box {...tourMark("songs")}>
      {/* stays below the app header (64px) while a long list scrolls */}
      <Box sx={{ position: "sticky", top: 64, zIndex: 1, bgcolor: "background.paper", px: 2, py: 1.5 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
          <Button
            {...tourMark("pdf")}
            variant="contained"
            startIcon={<DownloadIcon />}
            loading={working === "pdf"}
            loadingPosition="start"
            disabled={working !== null || ticked.length === 0}
            onClick={downloadPdf}
          >
            {t.pdf(ticked.length)}
          </Button>
          <Button
            {...tourMark("songbeamer")}
            variant="outlined"
            startIcon={<FolderZipOutlined />}
            loading={working === "songbeamer"}
            loadingPosition="start"
            disabled={working !== null}
            onClick={downloadSongBeamer}
          >
            {t.songBeamer}
          </Button>
        </Box>
        {downloadError && (
          <Alert severity="error" sx={{ mt: 1 }} onClose={() => setDownloadError(null)}>
            {downloadError}
          </Alert>
        )}
      </Box>
      <Divider />

      <List sx={{ pt: 0 }}>
        <ListItem disablePadding {...tourMark("select")}>
          <ListItemButton onClick={toggleAll} disabled={withFile.length === 0 || working === "pdf"} dense>
            <ListItemIcon>
              <Checkbox
                edge="start"
                checked={allTicked}
                indeterminate={ticked.length > 0 && !allTicked}
                tabIndex={-1}
                disableRipple
                slotProps={{ input: { "aria-labelledby": "select-all-label" } }}
              />
            </ListItemIcon>
            <ListItemText
              id="select-all-label"
              primary={t.selectAll}
              slotProps={{ primary: { sx: { fontWeight: 500 } } }}
            />
          </ListItemButton>
        </ListItem>
        <Divider component="li" />

        {rows.map(({ key, group, songName, file }) => {
          const labelId = `song-row-${key}`;
          return (
            <ListItem
              key={key}
              disablePadding
              // zebra per song: all PDFs of one planned song share the same background
              sx={{ bgcolor: group % 2 === 1 ? colors.accentLow : "transparent" }}
            >
              <ListItemButton onClick={() => toggleRow(key)} disabled={!file || working === "pdf"} dense>
                <ListItemIcon>
                  <Checkbox
                    edge="start"
                    checked={!!file && !unticked.has(key)}
                    disabled={!file || working === "pdf"}
                    tabIndex={-1}
                    disableRipple
                    slotProps={{ input: { "aria-labelledby": labelId } }}
                  />
                </ListItemIcon>
                <ListItemText id={labelId} primary={file?.name ?? songName} secondary={file ? songName : t.noPdf} />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>
    </Box>
  );
}
