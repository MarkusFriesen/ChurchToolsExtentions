"use client";

import { useState, type FormEvent } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { saveSyncSettings } from "@/lib/client/syncApi";
import { errorMessage } from "@/lib/errorMessage";
import type { SyncOverview } from "@/lib/syncTypes";
import { useT } from "@/i18n/client";

interface ExtensionsEditorProps {
  overview: SyncOverview;
  onSaved: (extensions: string[]) => void;
}

/** The file types that are synchronized. */
export default function ExtensionsEditor({ overview, onSaved }: ExtensionsEditorProps) {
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

  const removable = editable && extensions.length > 1;
  const remove = (ext: string) => setDraft(extensions.filter((e) => e !== ext));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await saveSyncSettings({ extensions });
      setDraft(null);
      onSaved(result.extensions);
    } catch (err) {
      setError(errorMessage(err));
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
          <Chip key={ext} label={ext} onDelete={removable ? () => remove(ext) : undefined} />
        ))}
      </Box>
      {editable ? (
        <>
          <Box component="form" onSubmit={add} sx={{ display: "flex", gap: 1 }}>
            <TextField
              size="small"
              label={t.settings.options.extensionLabel}
              placeholder=".pdf"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              sx={{ width: 160 }}
            />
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
