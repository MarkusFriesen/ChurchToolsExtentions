"use client";

import { useState, type FormEvent } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { SyncOverview } from "@/lib/syncTypes";
import { saveSyncSettings } from "@/lib/client/syncApi";
import { useT } from "@/i18n/client";
import { useFormat } from "./format";

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box component="section" sx={{ py: 2.5 }}>
      <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700, mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function ExtensionsEditor({ overview, onSaved }: { overview: SyncOverview; onSaved: (extensions: string[]) => void }) {
  const t = useT();
  const saved = overview.settings.extensions;
  const editable = overview.permissions.canUpload && overview.job?.status !== "running";
  const [draft, setDraft] = useState<string[] | null>(null);
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const extensions = draft ?? saved;
  const dirty = draft !== null && draft.join(",") !== saved.join(",");

  function add(event: FormEvent) {
    event.preventDefault();
    let ext = input.trim().toLowerCase();
    if (!ext) return;
    if (!ext.startsWith(".")) ext = `.${ext}`;
    if (!/^\.[a-z0-9]{1,10}$/.test(ext)) {
      setError(t.settings.options.invalidExtension);
      return;
    }
    setError(null);
    setInput("");
    if (!extensions.includes(ext)) setDraft([...extensions, ext]);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await saveSyncSettings({ extensions });
      setDraft(null);
      onSaved(result.extensions);
    } catch (err) {
      setError(message(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        {t.settings.options.extensionsHint}
      </Typography>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, mb: editable ? 1.5 : 0 }}>
        {extensions.map((ext) => (
          <Chip key={ext} label={ext} onDelete={editable && extensions.length > 1 ? () => setDraft(extensions.filter((e) => e !== ext)) : undefined} />
        ))}
      </Box>
      {editable ? (
        <>
          <Box component="form" onSubmit={add} sx={{ display: "flex", gap: 1 }}>
            <TextField size="small" label={t.settings.options.extensionLabel} placeholder=".pdf" value={input} onChange={(e) => setInput(e.target.value)} sx={{ width: 160 }} />
            <Button type="submit" disabled={!input.trim()}>
              {t.settings.options.add}
            </Button>
            {dirty && (
              <Button variant="contained" onClick={save} disabled={saving} sx={{ ml: "auto" }}>
                {t.common.save}
              </Button>
            )}
          </Box>
          {error && (
            <Alert severity="error" sx={{ mt: 1.5 }}>
              {error}
            </Alert>
          )}
        </>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {overview.permissions.canUpload
            ? t.settings.options.lockedWhileSync
            : t.settings.options.noPermission}
        </Typography>
      )}
    </>
  );
}

interface SyncOptionsDialogProps {
  open: boolean;
  overview: SyncOverview;
  onClose: () => void;
  onSettingsSaved: (extensions: string[]) => void;
  onReloadList: () => void;
}

/** Rarely needed settings, one click away from the status. */
export default function SyncOptionsDialog({ open, overview, onClose, onSettingsSaved, onReloadList }: SyncOptionsDialogProps) {
  const t = useT();
  const o = t.settings.options;
  const { formatBytes, formatFull, formatNumber, formatRelative } = useFormat();
  const running = overview.job?.status === "running";
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pb: 0 }}>{o.title}</DialogTitle>
      <DialogContent>
        <Section title={o.fileTypes}>
          <ExtensionsEditor overview={overview} onSaved={onSettingsSaved} />
        </Section>
        <Divider />
        <Section title={o.storage}>
          <Typography component="code" sx={{ fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace", fontSize: "0.875rem", overflowWrap: "anywhere" }}>
            {overview.store.dir}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {t.settings.status.files(overview.store.fileCount, formatNumber(overview.store.fileCount))} · {formatBytes(overview.store.totalBytes)}
          </Typography>
        </Section>
        <Divider />
        <Section title={o.catalog}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {overview.catalog.fetchedAt ? (
              <>
                {o.catalogLoaded(overview.catalog.fileCount, formatNumber(overview.catalog.fileCount))}{" "}
                <time dateTime={overview.catalog.fetchedAt} title={formatFull(overview.catalog.fetchedAt)}>
                  {formatRelative(overview.catalog.fetchedAt)}
                </time>
                .{" "}
                {o.reloadHint}
              </>
            ) : (
              `${o.catalogNotLoaded} ${o.reloadHint}`
            )}
          </Typography>
          <Button variant="outlined" onClick={onReloadList} disabled={running} sx={{ borderColor: "divider" }}>
            {o.reload}
          </Button>
        </Section>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>{t.common.close}</Button>
      </DialogActions>
    </Dialog>
  );
}
