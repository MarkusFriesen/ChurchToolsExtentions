"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SearchIcon from "@mui/icons-material/Search";
import type { ChordProList as ListData } from "@/lib/chordProTypes";
import type { SyncOverview } from "@/lib/syncTypes";
import { chordEditorHref, fetchChordProList } from "@/lib/client/chordProApi";
import { startSyncJob } from "@/lib/client/syncApi";
import { useFormat } from "@/components/settings/format";
import { useSyncOverview } from "@/hooks/useSyncOverview";
import { useT } from "@/i18n/client";

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

function Files({ overview, setOverview }: { overview: SyncOverview; setOverview: (o: SyncOverview) => void }) {
  const t = useT();
  const e = t.chordEditor;
  const format = useFormat();
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [list, setList] = useState<ListData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { job, catalog } = overview;
  const loading = job?.status === "running";

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  // again when the ChurchTools listing was reloaded
  useEffect(() => {
    const controller = new AbortController();
    fetchChordProList(q, controller.signal)
      .then((next) => { setList(next); setError(null); })
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [q, catalog.fetchedAt]);

  async function reload() {
    setError(null);
    try {
      setOverview(await startSyncJob("catalog"));
    } catch (err) {
      setError(message(err));
    }
  }

  const problem = error ?? (job?.status === "error" ? job.error : null);
  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1.5 }}>
        <Typography variant="body2" color="text.secondary">
          {loading ? t.settings.status.loadingList : catalog.fetchedAt ? e.listFrom(format.formatRelative(catalog.fetchedAt)) : e.listNotLoaded}
        </Typography>
        <Button size="small" onClick={reload} disabled={loading}>{catalog.fetchedAt ? e.reloadList : e.loadList}</Button>
      </Box>
      {loading && <LinearProgress sx={{ mb: 1.5 }} />}
      {problem && <Alert severity="error" sx={{ mb: 1.5 }}>{problem}</Alert>}

      {catalog.fetchedAt && (
        <TextField
          size="small"
          fullWidth
          placeholder={e.searchPlaceholder}
          value={search}
          onChange={(ev) => setSearch(ev.target.value)}
          sx={{ mb: 1.5 }}
          slotProps={{
            htmlInput: { "aria-label": e.searchPlaceholder },
            input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
          }}
        />
      )}
      {list && list.items.length > 0 && (
        <Paper sx={{ overflow: "hidden" }}>
          <List disablePadding aria-label={e.title}>
            {list.items.map((item, i) => (
              <ListItem key={`${item.arrangementId}:${item.name}:${i}`} disablePadding divider={i < list.items.length - 1}>
                <ListItemButton component={Link} href={chordEditorHref(item)}>
                  <ListItemText primary={item.songName} secondary={[item.arrangementName, item.name].filter(Boolean).join(" · ")} />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        </Paper>
      )}
      {list && list.total > list.items.length && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          {e.firstOf(format.formatNumber(list.items.length), format.formatNumber(list.total))}
        </Typography>
      )}
      {list?.fetchedAt && list.total === 0 && (
        <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>{q ? t.settings.page.noResults(q) : e.noFiles}</Typography>
      )}
    </>
  );
}

/** The ChordPro files in ChurchTools the user may edit. */
export default function ChordProList() {
  const t = useT();
  const e = t.chordEditor;
  const { overview, setOverview, error } = useSyncOverview();
  return (
    <>
      <Button component={Link} href="/settings" startIcon={<ArrowBackIcon />} size="small" sx={{ ml: -1, mb: 1 }}>
        {t.common.back}
      </Button>
      <Typography variant="h5" component="h2" sx={{ fontSize: { xs: "1.3rem", sm: "1.5rem" }, mb: 1 }}>{e.title}</Typography>
      {!overview ? (error ? <Alert severity="error">{error}</Alert> : <LinearProgress />)
        : overview.permissions.canUpload ? <Files overview={overview} setOverview={setOverview} />
        : <Alert severity="info">{e.noPermission}</Alert>}
    </>
  );
}
