"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import ListAltIcon from "@mui/icons-material/ListAlt";
import StopCircleOutlinedIcon from "@mui/icons-material/StopCircleOutlined";
import SyncIcon from "@mui/icons-material/Sync";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import type { SyncJobKind, SyncJobState, SyncOverview } from "@/lib/syncTypes";
import { cancelSyncJob, saveSyncSettings, startSyncJob } from "@/lib/client/syncApi";
import { useSyncOverview } from "@/hooks/useSyncOverview";
import { formatBytes, formatDateTime, formatDuration, formatNumber, PHASE_LABEL } from "./format";

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Paper sx={{ p: { xs: 2, sm: 3 }, height: "100%" }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 2, gap: 1 }}>
        <Typography variant="h6" component="h3">
          {title}
        </Typography>
        {action}
      </Stack>
      {children}
    </Paper>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Box sx={{ py: 0.75 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography component="div" sx={{ fontWeight: 500, overflowWrap: "anywhere" }}>
        {children}
      </Typography>
    </Box>
  );
}

function Counter({ label, value, tone }: { label: string; value: number; tone?: "warning" | "error" }) {
  return (
    <Box>
      <Typography variant="h5" component="div" sx={{ color: value > 0 && tone ? `${tone}.main` : "text.primary" }}>
        {formatNumber(value)}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
    </Box>
  );
}

function JobCounters({ job }: { job: SyncJobState }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 2, rowGap: 1.5, my: 2 }}>
      <Counter label="Lieder" value={job.songs} />
      <Counter label="Dateien in ChurchTools" value={job.filesMatched} />
      {job.kind === "sync" && (
        <>
          <Counter label="Neu" value={job.added} />
          <Counter label="Aktualisiert" value={job.updated} />
          <Counter label="Unverändert" value={job.unchanged} />
          <Counter label="Lokal geändert, übersprungen" value={job.skippedLocalChanges} tone="warning" />
          <Counter label="Fehler" value={job.failed} tone="error" />
        </>
      )}
    </Box>
  );
}

function RunningJob({ job, onCancel, cancelling }: { job: SyncJobState; onCancel: () => void; cancelling: boolean }) {
  let progress: number | null = null;
  let detail = "";
  if (job.phase === "listing") {
    progress = job.pagesTotal ? (job.pagesDone / job.pagesTotal) * 100 : null;
    detail = job.pagesTotal
      ? `Seite ${formatNumber(job.pagesDone)} von ${formatNumber(job.pagesTotal)} · ${formatNumber(job.songs)} Lieder`
      : `${formatNumber(job.songs)} Lieder`;
  } else if (job.phase === "downloading" || job.phase === "retrying") {
    progress = job.toDownload ? (job.processed / job.toDownload) * 100 : 100;
    detail = `Datei ${formatNumber(job.processed)} von ${formatNumber(job.toDownload)}`;
  }
  return (
    <Box aria-live="polite">
      <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Typography sx={{ fontWeight: 600 }}>
          {job.kind === "catalog" ? "ChurchTools-Liste wird geladen" : PHASE_LABEL[job.phase]} …
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {detail}
        </Typography>
      </Stack>
      <LinearProgress
        variant={progress === null ? "indeterminate" : "determinate"}
        value={progress ?? undefined}
        sx={{ my: 1.5, height: 8, borderRadius: 4 }}
      />
      <Typography variant="body2" color="text.secondary">
        Gestartet {formatDateTime(job.startedAt)} von {job.startedBy}. Du kannst die Seite verlassen, die Synchronisierung läuft auf dem
        Server weiter.
      </Typography>
      <JobCounters job={job} />
      <Button variant="outlined" color="inherit" startIcon={<StopCircleOutlinedIcon />} onClick={onCancel} disabled={cancelling}>
        Abbrechen
      </Button>
    </Box>
  );
}

function LastJob({ job }: { job: SyncJobState }) {
  const what = job.kind === "catalog" ? "ChurchTools-Liste geladen" : "Synchronisiert";
  const status =
    job.status === "success"
      ? { icon: <CheckCircleOutlineIcon color="success" />, text: `${what} am ${formatDateTime(job.finishedAt)}` }
      : job.status === "cancelled"
        ? { icon: <StopCircleOutlinedIcon color="action" />, text: `Abgebrochen am ${formatDateTime(job.finishedAt)}` }
        : { icon: <ErrorOutlineIcon color="error" />, text: `Fehlgeschlagen am ${formatDateTime(job.finishedAt)}` };
  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
        {status.icon}
        <Typography sx={{ fontWeight: 600 }}>{status.text}</Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        Gestartet von {job.startedBy}
        {formatDuration(job) && ` · Dauer ${formatDuration(job)}`}
      </Typography>
      {job.error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {job.error}
        </Alert>
      )}
      <JobCounters job={job} />
      {job.warningCount > 0 && (
        <Accordion disableGutters variant="outlined" sx={{ borderRadius: 2, "&::before": { display: "none" } }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
              <WarningAmberIcon color="warning" fontSize="small" />
              <Typography>
                {formatNumber(job.warningCount)} {job.warningCount === 1 ? "Warnung" : "Warnungen"}
              </Typography>
            </Stack>
          </AccordionSummary>
          <AccordionDetails sx={{ pt: 0 }}>
            <Box component="ul" sx={{ m: 0, pl: 2.5, maxHeight: 280, overflow: "auto" }}>
              {job.warnings.map((warning, i) => (
                <Typography component="li" variant="body2" key={i} sx={{ py: 0.25 }}>
                  {warning}
                </Typography>
              ))}
            </Box>
            {job.warningCount > job.warnings.length && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                … und {formatNumber(job.warningCount - job.warnings.length)} weitere (siehe Server-Log).
              </Typography>
            )}
          </AccordionDetails>
        </Accordion>
      )}
    </Box>
  );
}

function ExtensionsEditor({ overview, onSaved, disabled }: { overview: SyncOverview; onSaved: (extensions: string[]) => void; disabled: boolean }) {
  const saved = overview.settings.extensions;
  const [draft, setDraft] = useState<string[] | null>(null);
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const extensions = draft ?? saved;
  const dirty = draft !== null && draft.join(",") !== saved.join(",");

  function add(event: FormEvent) {
    event.preventDefault();
    let ext = input.trim().toLowerCase();
    if (!ext) return;
    if (!ext.startsWith(".")) ext = `.${ext}`;
    if (!/^\.[a-z0-9]{1,10}$/.test(ext)) {
      setError("Eine Endung besteht aus Punkt und 1–10 Buchstaben oder Ziffern, z. B. .sng");
      return;
    }
    setError(null);
    setSuccess(false);
    setInput("");
    if (!extensions.includes(ext)) setDraft([...extensions, ext]);
  }

  function remove(ext: string) {
    setSuccess(false);
    setDraft(extensions.filter((e) => e !== ext));
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await saveSyncSettings({ extensions });
      setDraft(null);
      setSuccess(true);
      onSaved(result.extensions);
    } catch (err) {
      setError(message(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Nur Dateien mit diesen Endungen werden synchronisiert und in der Dateiliste angezeigt. Standard ist <code>.sng</code>{" "}
        (SongBeamer).
      </Typography>
      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1, mb: 2 }}>
        {extensions.map((ext) => (
          <Chip key={ext} label={ext} onDelete={extensions.length > 1 && !disabled ? () => remove(ext) : undefined} />
        ))}
      </Stack>
      <Box component="form" onSubmit={add} sx={{ display: "flex", gap: 1, mb: 2 }}>
        <TextField
          size="small"
          label="Endung hinzufügen"
          placeholder=".pdf"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={disabled}
          sx={{ flexGrow: 1, maxWidth: 220 }}
        />
        <Button type="submit" variant="outlined" disabled={disabled || !input.trim()}>
          Hinzufügen
        </Button>
      </Box>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {success && !dirty && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Gespeichert.
        </Alert>
      )}
      <Stack direction="row" sx={{ gap: 1 }}>
        <Button variant="contained" onClick={save} disabled={!dirty || saving || disabled}>
          Speichern
        </Button>
        {dirty && (
          <Button onClick={() => setDraft(null)} disabled={saving}>
            Verwerfen
          </Button>
        )}
      </Stack>
      {disabled && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Während einer Synchronisierung nicht änderbar.
        </Typography>
      )}
    </>
  );
}

export default function SyncSettingsPanel() {
  const { overview, setOverview, error, refresh, running } = useSyncOverview();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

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

  if (!overview) {
    return error ? <Alert severity="error">{error}</Alert> : <LinearProgress />;
  }
  const { job, store, catalog, settings } = overview;

  return (
    <Grid container spacing={{ xs: 2, md: 3 }}>
      <Grid size={12}>
        <Section title="Synchronisierung">
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2, maxWidth: 820 }}>
            Lädt alle Liederdateien mit den Endungen {settings.extensions.join(", ")} aus ChurchTools in den Speicher auf dem Server. Es werden
            nur neue und in ChurchTools geänderte Dateien geladen; lokal geänderte Dateien werden nicht überschrieben. Die Synchronisierung
            nutzt deine ChurchTools-Anmeldung.
          </Typography>
          {(actionError || error) && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {actionError ?? error}
            </Alert>
          )}
          {job?.status === "running" ? (
            <RunningJob job={job} onCancel={cancel} cancelling={busy} />
          ) : (
            <>
              {job ? (
                <LastJob job={job} />
              ) : (
                <Typography sx={{ mb: 2 }}>Es wurde noch nie synchronisiert.</Typography>
              )}
              <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 1.5, mt: 2 }}>
                <Button variant="contained" size="large" startIcon={<SyncIcon />} onClick={() => start("sync")} disabled={busy}>
                  Jetzt synchronisieren
                </Button>
                <Button variant="outlined" size="large" startIcon={<ListAltIcon />} onClick={() => start("catalog")} disabled={busy}>
                  Nur ChurchTools-Liste laden
                </Button>
              </Stack>
            </>
          )}
        </Section>
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <Section
          title="Speicher"
          action={
            <Button component={Link} href="/settings/files" startIcon={<FolderOpenOutlinedIcon />} size="small">
              Dateien anzeigen
            </Button>
          }
        >
          <Fact label="Speicherort auf dem Server">
            <Box component="code" sx={{ fontSize: "0.9rem" }}>
              {store.dir}
            </Box>
          </Fact>
          <Fact label={`Lokale Dateien (${settings.extensions.join(", ")})`}>
            {formatNumber(store.fileCount)} {store.fileCount === 1 ? "Datei" : "Dateien"} · {formatBytes(store.totalBytes)}
          </Fact>
          <Fact label="ChurchTools-Liste">
            {catalog.fetchedAt
              ? `${formatNumber(catalog.fileCount)} Dateien · Stand ${formatDateTime(catalog.fetchedAt)}`
              : "Noch nicht geladen"}
          </Fact>
        </Section>
      </Grid>
      <Grid size={{ xs: 12, md: 6 }}>
        <Section title="Dateitypen">
          <ExtensionsEditor
            overview={overview}
            disabled={running}
            onSaved={(extensions) => {
              setOverview({ ...overview, settings: { extensions } });
              refresh();
            }}
          />
        </Section>
      </Grid>
    </Grid>
  );
}
