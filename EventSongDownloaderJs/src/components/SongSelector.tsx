"use client";

import { useEffect, useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import LinearProgress from "@mui/material/LinearProgress";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import DownloadIcon from "@mui/icons-material/Download";
import FolderZipOutlined from "@mui/icons-material/FolderZipOutlined";
import { useEventSongs } from "@/hooks/useEventSongs";
import { exportSongBeamer, mergeSongs, saveFile } from "@/lib/client/api";
import { colors } from "@/theme";

interface Selection {
  eventId: number;
  keys: Set<string>;
}

interface SongSelectorProps {
  eventId: number | null;
  /** Called once the agenda/songs of the current event have finished loading. */
  onLoaded?: () => void;
}

export default function SongSelector({ eventId, onLoaded }: SongSelectorProps) {
  const { agenda, rows, loading, error } = useEventSongs(eventId);

  useEffect(() => {
    // wait one frame so the list is laid out before the parent measures/scrolls
    if (eventId === null || loading) return;
    const frame = requestAnimationFrame(() => onLoaded?.());
    return () => cancelAnimationFrame(frame);
  }, [eventId, loading, onLoaded]);

  // `null` (or a selection of another event) means "everything selected" – the default.
  const [selection, setSelection] = useState<Selection | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const selectableRows = useMemo(() => rows.filter((row) => row.file !== null), [rows]);

  const selectedKeys = useMemo(
    () =>
      selection && selection.eventId === eventId
        ? selection.keys
        : new Set(selectableRows.map((row) => row.key)),
    [selection, eventId, selectableRows],
  );

  const selectedRows = selectableRows.filter((row) => selectedKeys.has(row.key));
  const allSelected =
    selectableRows.length > 0 && selectedRows.length === selectableRows.length;
  const someSelected = selectedRows.length > 0 && !allSelected;

  function updateSelection(keys: Set<string>) {
    if (eventId === null) return;
    setSelection({ eventId, keys });
  }

  function toggleAll() {
    updateSelection(
      allSelected ? new Set() : new Set(selectableRows.map((row) => row.key)),
    );
  }

  function toggleRow(key: string) {
    const keys = new Set(selectedKeys);
    if (keys.has(key)) keys.delete(key);
    else keys.add(key);
    updateSelection(keys);
  }

  async function download() {
    if (!agenda || selectedRows.length === 0) return;
    setDownloading(true);
    setDownloadError(null);
    try {
      const blob = await mergeSongs({
        fileUrls: selectedRows.map((row) => row.file!.fileUrl),
        fileNames: selectedRows.map((row) => `${row.songName} – ${row.file!.name}`),
        fileName: `${agenda.name}.pdf`,
      });
      saveFile(blob, `${agenda.name}.pdf`);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : String(err));
    } finally {
      setDownloading(false);
    }
  }

  /** The agenda as a SongBeamer ZIP: schedule (Schedule.col) and the .sng files of all planned songs. */
  async function downloadSongBeamer() {
    if (!agenda || eventId === null || exporting) return;
    setExporting(true);
    setDownloadError(null);
    try {
      const fileName = `${agenda.name}.zip`;
      const blob = await exportSongBeamer({ eventIds: [eventId], fileName });
      saveFile(blob, fileName);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  }

  if (eventId === null) {
    return (
      <Typography color="text.secondary" sx={{ py: 2 }}>
        Wähle ein Event aus, um die Lieder des Ablaufplans zu sehen.
      </Typography>
    );
  }
  if (loading) return <LinearProgress sx={{ my: 2 }} />;
  if (error) {
    return (
      <Alert severity="error" sx={{ m: 2 }}>
        {error}
      </Alert>
    );
  }
  if (!agenda) {
    return (
      <Alert severity="info" sx={{ m: 2 }}>
        Für dieses Event gibt es keinen Ablaufplan.
      </Alert>
    );
  }
  if (rows.length === 0) {
    return (
      <Alert severity="info" sx={{ m: 2 }}>
        Im Ablaufplan „{agenda.name}“ sind keine Lieder eingeplant.
      </Alert>
    );
  }

  return (
    <Paper sx={{ overflow: "hidden" }}>
      <List
        subheader={
          <ListSubheader
            component="div"
            disableSticky
            sx={{ display: "flex", alignItems: "center", gap: 2, py: 1, lineHeight: 1.4 }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>{agenda.name}</Box>
            <Button
              variant="outlined"
              size="small"
              startIcon={<FolderZipOutlined />}
              loading={exporting}
              loadingPosition="start"
              disabled={downloading}
              onClick={downloadSongBeamer}
              title="Ablaufplan (Schedule.col) mit allen Liedern als .sng-Dateien, direkt in SongBeamer öffnen"
              aria-label={`SongBeamer-ZIP für „${agenda.name}“ herunterladen`}
              sx={{ flexShrink: 0 }}
            >
              SongBeamer-ZIP
            </Button>
          </ListSubheader>
        }
      >
        <ListItem disablePadding>
          <ListItemButton
            onClick={toggleAll}
            disabled={selectableRows.length === 0 || downloading}
            dense
          >
            <ListItemIcon>
              <Checkbox
                edge="start"
                checked={allSelected}
                indeterminate={someSelected}
                tabIndex={-1}
                disableRipple
                slotProps={{ input: { "aria-labelledby": "select-all-label" } }}
              />
            </ListItemIcon>
            <ListItemText
              id="select-all-label"
              primary="Alle auswählen"
              slotProps={{ primary: { sx: { fontWeight: 500 } } }}
            />
          </ListItemButton>
        </ListItem>
        <Divider component="li" />

        {rows.map((row) => {
          const labelId = `song-row-${row.key}`;
          const missing = row.file === null;
          return (
            <ListItem
              key={row.key}
              disablePadding
              sx={{
                // zebra per song: all PDFs of one planned song share the same background
                bgcolor: row.group % 2 === 1 ? colors.accentLow : "transparent",
              }}
            >
              <ListItemButton
                onClick={() => toggleRow(row.key)}
                disabled={missing || downloading}
                dense
              >
                <ListItemIcon>
                  <Checkbox
                    edge="start"
                    checked={!missing && selectedKeys.has(row.key)}
                    disabled={missing || downloading}
                    tabIndex={-1}
                    disableRipple
                    slotProps={{ input: { "aria-labelledby": labelId } }}
                  />
                </ListItemIcon>
                <ListItemText
                  id={labelId}
                  primary={missing ? row.songName : row.file!.name}
                  secondary={missing ? "Kein PDF vorhanden" : row.songName}
                />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>

      {downloadError && (
        <Alert severity="error" sx={{ m: 1 }} onClose={() => setDownloadError(null)}>
          {downloadError}
        </Alert>
      )}

      <Box sx={{ m: 2, display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
        <Box sx={{ position: "relative", width: "fit-content" }}>
          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            disabled={downloading || loading || selectedRows.length === 0}
            onClick={download}
          >
            Herunterladen ({selectedRows.length})
          </Button>
          {downloading && (
            <CircularProgress
              size={24}
              sx={{
                position: "absolute",
                top: "50%",
                left: "50%",
                marginTop: "-12px",
                marginLeft: "-12px",
              }}
            />
          )}
        </Box>
        {downloading && (
          <Typography variant="body2" color="text.secondary">
            PDFs werden geladen und zusammengeführt …
          </Typography>
        )}
      </Box>
    </Paper>
  );
}
