"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ClearIcon from "@mui/icons-material/Clear";
import CloudDownloadOutlinedIcon from "@mui/icons-material/CloudDownloadOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import RefreshIcon from "@mui/icons-material/Refresh";
import SearchIcon from "@mui/icons-material/Search";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { FILE_STATUSES, type FileStatus, type SongFileRow, type SyncOverview, type UploadResult } from "@/lib/syncTypes";
import { saveFile } from "@/lib/client/api";
import { downloadStoredFile, FileExistsError, pullSongFile, pushSongFile, startSyncJob, uploadToStore } from "@/lib/client/syncApi";
import { useSongFilePages } from "@/hooks/useSongFilePages";
import { useSyncOverview } from "@/hooks/useSyncOverview";
import { formatBytes, formatDate, formatDateTime, formatNumber, PHASE_LABEL, STATUS_META } from "./format";

const ROW_HEIGHT = 68;
const GRID_COLUMNS = { xs: "minmax(0,1fr) auto", md: "minmax(0,1fr) 170px 200px 126px" };

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

interface Confirmation {
  title: string;
  text: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

type Toast = { severity: "success" | "error"; text: string };

// --- row -----------------------------------------------------------------------------

interface RowActions {
  onPull: (row: SongFileRow) => void;
  onPush: (row: SongFileRow) => void;
  onDownload: (row: SongFileRow) => void;
}

function ActionButton({ title, disabled, onClick, children }: { title: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip title={title}>
      {/* span: tooltips need an element that receives events even when the button is disabled */}
      <span>
        <IconButton size="small" aria-label={title} disabled={disabled} onClick={onClick}>
          {children}
        </IconButton>
      </span>
    </Tooltip>
  );
}

function FileRowView({ row, busy, locked, actions }: { row: SongFileRow; busy: boolean; locked: boolean; actions: RowActions }) {
  const meta = STATUS_META[row.status];
  const song = [row.songName, row.arrangementName, row.category].filter(Boolean).join(" · ");
  const disabled = busy || locked;
  return (
    <>
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 600 }} title={row.name}>
            {row.name}
          </Typography>
          {row.remoteCount > 1 && (
            <Tooltip title={`${row.remoteCount} Dateien mit diesem Namen in ChurchTools – nur die erste wird synchronisiert`}>
              <WarningAmberIcon color="warning" sx={{ fontSize: 18, flexShrink: 0 }} aria-label="Doppelter Dateiname" />
            </Tooltip>
          )}
        </Stack>
        <Typography variant="body2" color="text.secondary" noWrap title={song}>
          <Box component="span" sx={{ display: { md: "none" }, color: `${meta.color === "default" ? "text.secondary" : `${meta.color}.main`}`, fontWeight: 600 }}>
            {meta.label}
            {song && " · "}
          </Box>
          {song || "Keinem Lied zugeordnet"}
        </Typography>
      </Box>
      <Box sx={{ display: { xs: "none", md: "block" } }}>
        <Tooltip title={meta.description}>
          <Chip size="small" label={meta.label} color={meta.color} variant={row.status === "in-sync" ? "outlined" : "filled"} />
        </Tooltip>
      </Box>
      <Box sx={{ display: { xs: "none", md: "block" }, minWidth: 0 }}>
        <Typography variant="body2" noWrap>
          <Box component="span" sx={{ color: "text.secondary" }}>
            ChurchTools:{" "}
          </Box>
          {row.remote ? formatDate(row.remote.modifiedDate) : "–"}
        </Typography>
        <Typography variant="body2" noWrap>
          <Box component="span" sx={{ color: "text.secondary" }}>
            Lokal:{" "}
          </Box>
          {row.local ? `${formatDate(row.local.modifiedAt)} · ${formatBytes(row.local.size)}` : "–"}
        </Typography>
      </Box>
      <Stack direction="row" sx={{ justifyContent: "flex-end", alignItems: "center" }}>
        {busy ? (
          <CircularProgress size={22} sx={{ mx: 4.5 }} aria-label="Wird ausgeführt" />
        ) : (
          <>
            <ActionButton title="Aus ChurchTools in den Speicher laden" disabled={disabled || !row.remote} onClick={() => actions.onPull(row)}>
              <CloudDownloadOutlinedIcon fontSize="small" />
            </ActionButton>
            <ActionButton title="Nach ChurchTools hochladen" disabled={disabled || !row.canPush} onClick={() => actions.onPush(row)}>
              <CloudUploadOutlinedIcon fontSize="small" />
            </ActionButton>
            <ActionButton title="Datei herunterladen" disabled={busy || !row.local} onClick={() => actions.onDownload(row)}>
              <FileDownloadOutlinedIcon fontSize="small" />
            </ActionButton>
          </>
        )}
      </Stack>
    </>
  );
}

function SkeletonRow() {
  return (
    <>
      <Box>
        <Skeleton width="45%" />
        <Skeleton width="70%" />
      </Box>
      <Skeleton sx={{ display: { xs: "none", md: "block" } }} width={110} height={30} />
      <Skeleton sx={{ display: { xs: "none", md: "block" } }} width="80%" />
      <Skeleton width={96} />
    </>
  );
}

// --- list ----------------------------------------------------------------------------

function FileList({
  overview,
  setOverview,
  refreshOverview,
}: {
  overview: SyncOverview;
  setOverview: (overview: SyncOverview) => void;
  refreshOverview: () => void;
}) {
  const job = overview.job;
  const running = job?.status === "running";
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<FileStatus | "all">("all");
  const [version, setVersion] = useState(0);
  const [busyName, setBusyName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /** Document offset of the list (the window is the scroll container). */
  const [scrollMargin, setScrollMargin] = useState(0);

  // the list reloads when a job starts/ends and when the extensions change
  const reloadKey = `${version}|${job ? `${job.id}:${job.status}` : "none"}|${overview.settings.extensions.join(",")}`;
  const files = useSongFilePages(q, status, reloadKey);
  const { setRange, replaceRow } = files;

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    // fires once on observe() and whenever the layout above the list changes (alerts, wrapping)
    const observer = new ResizeObserver(() => setScrollMargin(list.getBoundingClientRect().top + window.scrollY));
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

  const virtualizer = useWindowVirtualizer({
    count: files.total ?? 0,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
    scrollMargin,
  });
  const virtualItems = virtualizer.getVirtualItems();
  const first = virtualItems[0]?.index ?? 0;
  const last = virtualItems[virtualItems.length - 1]?.index ?? 0;
  useEffect(() => setRange(first, last), [first, last, setRange]);

  function scrollTop() {
    window.scrollTo({ top: 0 });
  }

  function reload() {
    setVersion((v) => v + 1);
    refreshOverview();
  }

  async function runAction(name: string, action: () => Promise<void>) {
    setBusyName(name);
    try {
      await action();
    } catch (err) {
      setToast({ severity: "error", text: message(err) });
    } finally {
      setBusyName(null);
    }
  }

  function afterRowChange(updated: SongFileRow | null, text: string) {
    if (updated) replaceRow(updated);
    reload();
    setToast({ severity: "success", text });
  }

  const actions: RowActions = {
    onPull(row) {
      const run = () =>
        runAction(row.name, async () => afterRowChange(await pullSongFile(row.name), `„${row.name}“ wurde aus ChurchTools in den Speicher geladen.`));
      if (row.status === "local-changed" || row.status === "conflict") {
        setConfirm({
          title: "Lokale Änderungen überschreiben?",
          text: `Die Datei „${row.name}“ im Speicher wurde geändert. Wenn du sie aus ChurchTools lädst, gehen die lokalen Änderungen verloren.`,
          confirmLabel: "Aus ChurchTools laden",
          run,
        });
      } else {
        void run();
      }
    },
    onPush(row) {
      const target = [row.songName && `„${row.songName}“`, row.arrangementName && `Arrangement „${row.arrangementName}“`].filter(Boolean).join(", ");
      const text =
        row.status === "local-only"
          ? `„${row.name}“ wird in ChurchTools neu angelegt (${target}).`
          : `„${row.name}“ wird in ChurchTools (${target}) durch die Datei aus dem Speicher ersetzt.` +
            (row.status === "conflict" ? " Achtung: Die neuere Version in ChurchTools geht dabei verloren." : "");
      setConfirm({
        title: "Nach ChurchTools hochladen?",
        text,
        confirmLabel: "Hochladen",
        run: () => runAction(row.name, async () => afterRowChange(await pushSongFile(row.name), `„${row.name}“ wurde nach ChurchTools hochgeladen.`)),
      });
    },
    onDownload(row) {
      void runAction(row.name, async () => saveFile(await downloadStoredFile(row.name), row.name));
    },
  };

  function uploaded(result: UploadResult) {
    setToast({ severity: "success", text: `„${result.name}“ wurde ${result.replaced ? "im Speicher ersetzt" : "in den Speicher hochgeladen"}.` });
    setSearch(result.name);
    setQ(result.name);
    setStatus("all");
    scrollTop();
    reload();
  }

  async function onFileChosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      uploaded(await uploadToStore(file, false));
    } catch (err) {
      if (err instanceof FileExistsError) {
        setConfirm({
          title: "Datei ersetzen?",
          text: `${err.message}. Soll sie durch „${file.name}“ ersetzt werden?`,
          confirmLabel: "Ersetzen",
          run: async () => {
            try {
              uploaded(await uploadToStore(file, true));
            } catch (inner) {
              setToast({ severity: "error", text: message(inner) });
            }
          },
        });
      } else {
        setToast({ severity: "error", text: message(err) });
      }
    } finally {
      setUploading(false);
    }
  }

  async function loadCatalog() {
    try {
      setOverview(await startSyncJob("catalog"));
    } catch (err) {
      setToast({ severity: "error", text: message(err) });
    }
  }

  const counts = files.counts;
  const filters: (FileStatus | "all")[] = ["all", ...FILE_STATUSES];

  return (
    <>
      {/* on wide screens search, filters and the column header stay visible below the app bar */}
      <Box sx={{ position: { md: "sticky" }, top: { md: 64 }, zIndex: 3, bgcolor: "background.default", pt: { md: 1 } }}>
        {running && job && (
          <Alert severity="info" sx={{ mb: 2, "& .MuiAlert-message": { flexGrow: 1 } }}>
            {job.kind === "catalog" ? "ChurchTools-Liste wird geladen" : PHASE_LABEL[job.phase]} … Änderungen an Dateien sind solange gesperrt.
            <LinearProgress
              sx={{ mt: 1 }}
              variant={(job.phase === "downloading" || job.phase === "retrying") && job.toDownload ? "determinate" : "indeterminate"}
              value={job.toDownload ? (job.processed / job.toDownload) * 100 : undefined}
            />
          </Alert>
        )}
        {!overview.catalog.fetchedAt && !running && (
          <Alert
            severity="info"
            sx={{ mb: 2 }}
            action={
              <Button color="inherit" size="small" onClick={loadCatalog}>
                Liste laden
              </Button>
            }
          >
            Die Dateiliste aus ChurchTools wurde noch nicht geladen. Es werden nur die Dateien im Speicher angezeigt.
          </Alert>
        )}

        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, md: 1.5 } }}>
          <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1.5, alignItems: { md: "center" } }}>
            <TextField
              size="small"
              placeholder="Datei, Lied, Arrangement oder Kategorie suchen"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                scrollTop();
              }}
              sx={{ flexGrow: 1 }}
              slotProps={{
                htmlInput: { "aria-label": "Dateien durchsuchen" },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                  endAdornment: search ? (
                    <InputAdornment position="end">
                      <IconButton size="small" aria-label="Suche leeren" onClick={() => setSearch("")}>
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : undefined,
                },
              }}
            />
            <Stack direction="row" sx={{ gap: 1 }}>
              <Button variant="contained" startIcon={uploading ? <CircularProgress size={18} color="inherit" /> : <UploadFileIcon />} onClick={() => inputRef.current?.click()} disabled={uploading || running}>
                Datei hochladen
              </Button>
              <input ref={inputRef} type="file" hidden accept={overview.settings.extensions.join(",")} onChange={onFileChosen} />
              <Tooltip title="Liste neu laden">
                <IconButton onClick={reload} aria-label="Liste neu laden">
                  <RefreshIcon />
                </IconButton>
              </Tooltip>
            </Stack>
          </Stack>
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", mt: 1.5 }} role="group" aria-label="Nach Status filtern">
            {filters.map((value) => {
              const label = value === "all" ? "Alle" : STATUS_META[value].label;
              const count = counts ? ` ${formatNumber(counts[value])}` : "";
              const color = value === "all" ? "primary" : STATUS_META[value].color;
              return (
                <Chip
                  key={value}
                  label={`${label}${count}`}
                  color={color}
                  variant={status === value ? "filled" : "outlined"}
                  onClick={() => {
                    setStatus(value);
                    scrollTop();
                  }}
                  aria-pressed={status === value}
                />
              );
            })}
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
            {files.total !== null && `${formatNumber(files.total)} ${files.total === 1 ? "Datei" : "Dateien"} · `}
            {overview.catalog.fetchedAt ? `ChurchTools-Liste vom ${formatDateTime(overview.catalog.fetchedAt)}` : "ChurchTools-Liste noch nicht geladen"}
            {!running && (
              <Button size="small" onClick={loadCatalog} sx={{ ml: 1, verticalAlign: "baseline" }}>
                Neu laden
              </Button>
            )}
          </Typography>
        </Paper>

        {files.error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {files.error}
          </Alert>
        )}
        <Box
          sx={{
            display: { xs: "none", md: "grid" },
            gridTemplateColumns: GRID_COLUMNS,
            gap: 2,
            px: 2,
            py: 1.25,
            borderBottom: 1,
            borderColor: "divider",
            bgcolor: "background.paper",
            borderTopLeftRadius: 12,
            borderTopRightRadius: 12,
          }}
        >
          {["Datei / Lied", "Status", "Geändert", "Aktionen"].map((title, i) => (
            <Typography key={title} variant="body2" sx={{ fontWeight: 700, textAlign: i === 3 ? "right" : "left" }}>
              {title}
            </Typography>
          ))}
        </Box>
      </Box>

      <Paper sx={{ overflow: "hidden", borderTopLeftRadius: { md: 0 }, borderTopRightRadius: { md: 0 } }}>
        {files.loading && <LinearProgress />}
        <Box ref={listRef} role="list" aria-label="Liederdateien">

          {files.total === 0 ? (
            <Typography color="text.secondary" sx={{ p: 3, textAlign: "center" }}>
              {q || status !== "all" ? "Keine Dateien gefunden." : "Noch keine Dateien vorhanden. Starte eine Synchronisierung oder lade die ChurchTools-Liste."}
            </Typography>
          ) : (
            <Box sx={{ height: virtualizer.getTotalSize(), position: "relative" }}>
              {virtualItems.map((item) => {
                const row = files.getRow(item.index);
                return (
                  <Box
                    key={item.key}
                    role="listitem"
                    aria-setsize={files.total ?? undefined}
                    aria-posinset={item.index + 1}
                    sx={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: ROW_HEIGHT,
                      transform: `translateY(${item.start - virtualizer.options.scrollMargin}px)`,
                      display: "grid",
                      gridTemplateColumns: GRID_COLUMNS,
                      alignItems: "center",
                      gap: 2,
                      px: 2,
                      borderBottom: 1,
                      borderColor: "divider",
                      "&:hover": { bgcolor: "action.hover" },
                    }}
                  >
                    {row ? (
                      <FileRowView row={row} busy={busyName === row.name} locked={running || (busyName !== null && busyName !== row.name)} actions={actions} />
                    ) : (
                      <SkeletonRow />
                    )}
                  </Box>
                );
              })}
            </Box>
          )}
        </Box>
      </Paper>

      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{confirm?.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{confirm?.text}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)}>Abbrechen</Button>
          <Button
            variant="contained"
            onClick={() => {
              const run = confirm?.run;
              setConfirm(null);
              void run?.();
            }}
          >
            {confirm?.confirmLabel}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast !== null} autoHideDuration={toast?.severity === "error" ? 8000 : 4000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)} sx={{ maxWidth: 560 }}>
            {toast.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}

export default function SongFileBrowser() {
  const { overview, setOverview, error, refresh } = useSyncOverview();
  if (!overview) return error ? <Alert severity="error">{error}</Alert> : <LinearProgress />;
  return <FileList overview={overview} setOverview={setOverview} refreshOverview={refresh} />;
}
