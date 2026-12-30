"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import Snackbar from "@mui/material/Snackbar";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import type { ChordProFile, ChordProRef } from "@/lib/chordProTypes";
import { ChangedMeanwhileError, fetchChordProFile, LoginExpiredError, saveChordProFile } from "@/lib/client/chordProApi";
import { tourMark } from "@/lib/client/tourSteps";
import Tour from "@/components/tour/Tour";
import { addMissingDetails, type CompletedText } from "@/lib/chordpro/details";
import { useT } from "@/i18n/client";
import { colors } from "@/theme";
import ChordProSource from "./ChordProSource";
import { errorMessage } from "@/lib/errorMessage";

/** Unsaved text, kept in the tab: it survives leaving the page (header links, browser back, login). */
interface Draft {
  text: string;
  /** Version of the file the text is based on. */
  version: string;
}

const draftKey = (ref: ChordProRef) => `chordpro-draft:${ref.songId}:${ref.arrangementId}:${ref.name}`;

function readDraft(key: string): Draft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) ?? "null") as Partial<Draft> | null;
    return typeof draft?.text === "string" && typeof draft.version === "string" ? (draft as Draft) : null;
  } catch {
    return null;
  }
}

function writeDraft(key: string, draft: Draft | null) {
  try {
    if (draft) sessionStorage.setItem(key, JSON.stringify(draft));
    else sessionStorage.removeItem(key);
  } catch { /* private mode or storage full: the text is only on the page then */ }
}

type Question = "save" | "overwrite" | "leave";
type Problem = { kind: "error"; text: string } | { kind: "warning"; text: string } | { kind: "login" };

/** Edits one ChordPro file of ChurchTools; saving uploads it there. */
export default function ChordProEditor({ songId, arrangementId, name, backHref }: ChordProRef & { backHref: string }) {
  const t = useT();
  const e = t.chordEditor;
  const router = useRouter();
  const key = draftKey({ songId, arrangementId, name });
  const [file, setFile] = useState<ChordProFile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** The text the editor starts with: the file's, completed with the key, tempo and time from ChurchTools. */
  const [start, setStart] = useState<CompletedText | null>(null);
  const [text, setText] = useState("");
  /** Version the text is based on; older than the file's when a restored draft is. */
  const [baseVersion, setBaseVersion] = useState("");
  const [restored, setRestored] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** The text differs from the file: there is something to save. */
  const dirty = file !== null && text !== file.text;
  /** The user changed something: worth keeping as a draft and asking before it is lost. */
  const edited = dirty && text !== start?.text;
  const added = dirty && !restored && start?.added.length ? start.added : null;
  const addedKey = added?.find((a) => a.name === "key")?.value;

  useEffect(() => {
    const controller = new AbortController();
    fetchChordProFile({ songId, arrangementId, name }, controller.signal)
      .then((loaded) => {
        const completed = addMissingDetails(loaded.text, loaded.details);
        const draft = readDraft(key);
        const useDraft = draft !== null && draft.text !== loaded.text && draft.text !== completed.text;
        setFile(loaded);
        setStart(completed);
        setText(useDraft ? draft.text : completed.text);
        setBaseVersion(useDraft ? draft.version : loaded.version);
        setRestored(useDraft);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(err));
      });
    return () => controller.abort();
  }, [songId, arrangementId, name, key]);

  useEffect(() => {
    if (file) writeDraft(key, edited ? { text, version: baseVersion } : null);
  }, [file, key, edited, text, baseVersion]);

  // closing the tab would lose the draft, too
  useEffect(() => {
    if (!edited) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [edited]);

  const change = useCallback((value: string) => { setText(value); setSaved(false); }, []);

  async function save(overwrite: boolean) {
    if (!file) return;
    setQuestion(null);
    setSaving(true);
    setProblem(null);
    try {
      const result = await saveChordProFile({
        songId,
        arrangementId,
        name: file.name,
        text,
        version: baseVersion,
        overwrite,
      });
      setFile({ ...file, text, version: result.version });
      setStart({ text, added: [], otherKey: null });
      setBaseVersion(result.version);
      setRestored(false);
      if (result.warning) setProblem({ kind: "warning", text: result.warning });
      else setSaved(true);
    } catch (err) {
      if (err instanceof ChangedMeanwhileError) setQuestion("overwrite");
      else if (err instanceof LoginExpiredError) setProblem({ kind: "login" });
      else setProblem({ kind: "error", text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    if (!file || !start) return;
    setText(start.text);
    setBaseVersion(file.version);
    setRestored(false);
    setProblem(null);
  }

  function leave() {
    writeDraft(key, null);
    router.push(backHref);
  }

  const dialogs: Record<Question, { title: string; text: string; confirm: string; run: () => void }> = {
    save: { ...e.confirmSave, text: e.confirmSave.text(file?.name ?? name), run: () => void save(false) },
    overwrite: { ...e.confirmOverwrite, text: e.confirmOverwrite.text(file?.name ?? name), run: () => void save(true) },
    leave: { ...e.confirmLeave, run: leave },
  };
  const dialog = question ? dialogs[question] : null;

  return (
    <>
      <Tour name="editor" />
      <Button startIcon={<ArrowBackIcon />} size="small" sx={{ ml: -1, mb: 1 }} onClick={() => (edited ? setQuestion("leave") : leave())}>
        {t.common.back}
      </Button>

      {loadError && <Alert severity="error">{loadError}</Alert>}
      {!file && !loadError && <LinearProgress />}

      {file && (
        <>
          {/* stays below the app header (64px) while a long song scrolls */}
          <Box
            sx={{
              position: "sticky", top: 64, zIndex: 1, bgcolor: colors.surfaceLow, py: 1.5,
              display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h5" component="h2" noWrap sx={{ fontSize: { xs: "1.15rem", sm: "1.5rem" } }}>{file.songName}</Typography>
              <Typography variant="body2" color="text.secondary" noWrap>
                {dirty ? e.unsaved : [file.arrangementName, file.name].filter(Boolean).join(" · ")}
              </Typography>
            </Box>
            <Button
              {...tourMark("save")}
              variant="contained"
              startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <CloudUploadOutlinedIcon />}
              disabled={!dirty || saving || !text.trim()}
              onClick={() => setQuestion("save")}
              sx={{ flexShrink: 0 }}
            >
              {t.common.save}
            </Button>
          </Box>

          {restored && (
            <Alert severity="info" sx={{ mb: 1.5 }} action={<Button size="small" color="inherit" onClick={discard}>{e.discard}</Button>}>
              {e.restored}
            </Alert>
          )}
          {added && (
            <Alert severity={start?.otherKey ? "warning" : "info"} sx={{ mb: 1.5 }}>
              {e.detailsAdded(added.map((a) => `${e.detailNames[a.name]} ${a.value}`).join(", "))}
              {addedKey && start?.otherKey && <> {e.checkKey(addedKey, start.otherKey)}</>}
            </Alert>
          )}
          {problem && (
            <Alert severity={problem.kind === "warning" ? "warning" : "error"} sx={{ mb: 1.5 }}>
              {problem.kind === "login" ? (
                <>{e.loginExpired} <Link href="/login" target="_blank" rel="noopener">{e.openLogin}</Link></>
              ) : problem.text}
            </Alert>
          )}

          <ChordProSource value={text} onChange={change} label={e.sourceLabel(file.name)} readOnly={saving} />
        </>
      )}

      <Dialog open={dialog !== null} onClose={() => setQuestion(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{dialog?.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{dialog?.text}</DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setQuestion(null)}>{question === "save" ? t.common.cancel : e.keepEditing}</Button>
          <Button variant="contained" onClick={dialog?.run}>{dialog?.confirm}</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={saved} autoHideDuration={4000} onClose={() => setSaved(false)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setSaved(false)}>{e.saved(file?.name ?? name)}</Alert>
      </Snackbar>
    </>
  );
}
