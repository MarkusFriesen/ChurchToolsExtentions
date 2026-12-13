"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Snackbar from "@mui/material/Snackbar";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ClearIcon from "@mui/icons-material/Clear";
import SearchIcon from "@mui/icons-material/Search";
import TuneIcon from "@mui/icons-material/Tune";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import type { SongFileRow, SyncJobKind, SyncOverview, UploadResult } from "@/lib/syncTypes";
import { saveFile } from "@/lib/client/api";
import {
  cancelSyncJob,
  downloadStoredFile,
  FileExistsError,
  pullSongFile,
  pushSongFile,
  startSyncJob,
  uploadToStore,
} from "@/lib/client/syncApi";
import { useGroupedSongFiles } from "@/hooks/useGroupedSongFiles";
import { useSyncOverview } from "@/hooks/useSyncOverview";
import FileGroups, { type RowAction } from "./FileGroups";
import SyncOptionsDialog from "./SyncOptionsDialog";
import SyncStatus from "./SyncStatus";

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

interface Confirmation {
  title: string;
  text: string;
  confirmLabel: string;
  run: () => Promise<void>;
}

type Toast = { severity: "success" | "error"; text: string };

function Page({ overview, setOverview, refresh }: { overview: SyncOverview; setOverview: (o: SyncOverview) => void; refresh: () => void }) {
  const job = overview.job;
  const running = job?.status === "running";
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyName, setBusyName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirmation | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  // the list reloads after actions, when a job starts/ends and when the file types change
  const reloadKey = `${version}|${job ? `${job.id}:${job.status}` : "none"}|${overview.settings.extensions.join(",")}`;
  const files = useGroupedSongFiles(q, reloadKey);

  function reload() {
    setVersion((v) => v + 1);
    refresh();
  }

  async function start(kind: SyncJobKind) {
    setBusy(true);
    setActionError(null);
    try {
      setOverview(await startSyncJob(kind));
    } catch (err) {
      setActionError(message(err));
      refresh();
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      setOverview(await cancelSyncJob());
    } catch (err) {
      setActionError(message(err));
    } finally {
      setBusy(false);
    }
  }

  async function runRowAction(row: SongFileRow, work: () => Promise<void>) {
    setBusyName(row.name);
    try {
      await work();
    } catch (err) {
      setToast({ severity: "error", text: message(err) });
    } finally {
      setBusyName(null);
    }
  }

  function changed(updated: SongFileRow | null, text: string) {
    if (updated) files.replaceRow(updated);
    reload();
    setToast({ severity: "success", text });
  }

  function onAction(row: SongFileRow, action: RowAction) {
    if (action === "download") {
      void runRowAction(row, async () => saveFile(await downloadStoredFile(row.name), row.name));
      return;
    }
    if (action === "pull") {
      const run = () => runRowAction(row, async () => changed(await pullSongFile(row.name), `„${row.name}“ aus ChurchTools geladen.`));
      if (row.status === "local-changed" || row.status === "conflict") {
        setConfirm({
          title: "Lokale Änderungen überschreiben?",
          text: `„${row.name}“ wurde im Speicher geändert. Wenn du die ChurchTools-Version lädst, gehen diese Änderungen verloren.`,
          confirmLabel: "ChurchTools-Version laden",
          run,
        });
      } else {
        void run();
      }
      return;
    }
    const target = [row.songName && `„${row.songName}“`, row.arrangementName && `Arrangement „${row.arrangementName}“`].filter(Boolean).join(", ");
    setConfirm({
      title: "Nach ChurchTools hochladen?",
      text:
        row.status === "local-only"
          ? `„${row.name}“ wird in ChurchTools neu angelegt (${target}).`
          : `„${row.name}“ ersetzt in ChurchTools die Datei von ${target}.` +
            (row.status === "conflict" ? " Die neuere Version in ChurchTools geht dabei verloren." : ""),
      confirmLabel: "Hochladen",
      run: () => runRowAction(row, async () => changed(await pushSongFile(row.name), `„${row.name}“ nach ChurchTools hochgeladen.`)),
    });
  }

  function uploaded(result: UploadResult) {
    setToast({ severity: "success", text: `„${result.name}“ ${result.replaced ? "im Speicher ersetzt" : "in den Speicher hochgeladen"}.` });
    setSearch(result.name);
    setQ(result.name);
    window.scrollTo({ top: 0 });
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

  const counts = files.counts;
  const hasFiles = (counts?.all ?? 0) > 0;

  return (
    <>
      <Button component={Link} href="/" startIcon={<ArrowBackIcon />} size="small" sx={{ ml: -1, mb: 1 }}>
        Zur Liederauswahl
      </Button>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, mb: 2 }}>
        <Typography variant="h5" component="h2" sx={{ fontSize: { xs: "1.3rem", sm: "1.5rem" }, minWidth: 0 }}>
          Liedersynchronisierung
        </Typography>
        <Button startIcon={<TuneIcon />} onClick={() => setOptionsOpen(true)} sx={{ display: { xs: "none", sm: "inline-flex" } }}>
          Optionen
        </Button>
        <IconButton aria-label="Optionen" onClick={() => setOptionsOpen(true)} sx={{ display: { sm: "none" }, color: "primary.main", mr: -1 }}>
          <TuneIcon />
        </IconButton>
      </Box>

      <SyncStatus overview={overview} busy={busy} error={actionError} onSync={() => start("sync")} onCancel={cancel} />

      {(hasFiles || q) && (
        <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", mt: 3, mb: 1.5, flexWrap: { xs: "wrap", sm: "nowrap" } }}>
          <TextField
            size="small"
            placeholder="Datei, Lied oder Kategorie suchen"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              window.scrollTo({ top: 0 });
            }}
            sx={{ flex: 1, minWidth: 220 }}
            slotProps={{
              htmlInput: { "aria-label": "Dateien durchsuchen" },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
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
          {overview.permissions.canUpload && (
            <>
              <Button
                startIcon={uploading ? <CircularProgress size={16} color="inherit" /> : <UploadFileIcon />}
                onClick={() => inputRef.current?.click()}
                disabled={uploading || running}
                sx={{ flex: "none" }}
              >
                Datei hochladen
              </Button>
              <input ref={inputRef} type="file" hidden accept={overview.settings.extensions.join(",")} onChange={onFileChosen} />
            </>
          )}
        </Box>
      )}

      {files.error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {files.error}
        </Alert>
      )}
      {counts === null && overview.catalog.fetchedAt && <LinearProgress sx={{ mt: 3 }} />}
      {/* a new search keeps the current list until its results arrive */}
      <Box sx={{ height: 2, mb: 0.5 }}>{files.searching && <LinearProgress sx={{ height: 2 }} aria-label="Suche läuft" />}</Box>
      {counts && counts.all > 0 && (
        <FileGroups q={files.shownQ} counts={counts} getRow={files.getRow} setNeeded={files.setNeeded} busyName={busyName} locked={running} onAction={onAction} />
      )}
      {counts && counts.all === 0 && files.shownQ && (
        <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
          Keine Dateien zu „{files.shownQ}“.
        </Typography>
      )}

      <SyncOptionsDialog
        open={optionsOpen}
        overview={overview}
        onClose={() => setOptionsOpen(false)}
        onSettingsSaved={(extensions) => {
          setOverview({ ...overview, settings: { extensions } });
          reload();
        }}
        onReloadList={() => {
          setOptionsOpen(false);
          void start("catalog");
        }}
      />

      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{confirm?.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{confirm?.text}</DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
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

      <Snackbar
        open={toast !== null}
        autoHideDuration={toast?.severity === "error" ? 8000 : 4000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)} sx={{ maxWidth: 560 }}>
            {toast.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}

/** /settings: the song synchronization (status, exceptions grouped by status, options). */
export default function SyncPage() {
  const { overview, setOverview, error, refresh } = useSyncOverview();
  if (!overview) return error ? <Alert severity="error">{error}</Alert> : <LinearProgress />;
  return <Page overview={overview} setOverview={setOverview} refresh={refresh} />;
}
