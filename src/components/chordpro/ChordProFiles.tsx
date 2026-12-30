"use client";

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
import SearchIcon from "@mui/icons-material/Search";
import { useFormat } from "@/components/settings/format";
import { useChordProList } from "@/hooks/useChordProList";
import { useSearch } from "@/hooks/useSearch";
import { chordEditorHref } from "@/lib/client/chordProApi";
import type { SyncOverview } from "@/lib/syncTypes";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";

interface ChordProFilesProps {
  overview: SyncOverview;
  setOverview: (o: SyncOverview) => void;
}

/** Search in the ChordPro files, each with a link to its editor. */
export default function ChordProFiles({ overview, setOverview }: ChordProFilesProps) {
  const t = useT();
  const e = t.chordEditor;
  const format = useFormat();
  const { search, setSearch, q } = useSearch();
  const { list, error, reload } = useChordProList(q, overview, setOverview);
  const { job, catalog } = overview;
  const loading = job?.status === "running";
  const listAge = catalog.fetchedAt ? e.listFrom(format.formatRelative(catalog.fetchedAt)) : e.listNotLoaded;

  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1.5 }}>
        <Typography variant="body2" color="text.secondary">
          {loading ? t.settings.status.loadingList : listAge}
        </Typography>
        <Button {...tourMark("reload-list")} size="small" onClick={reload} disabled={loading}>
          {catalog.fetchedAt ? e.reloadList : e.loadList}
        </Button>
      </Box>
      {loading && <LinearProgress sx={{ mb: 1.5 }} />}
      {error && <Alert severity="error" sx={{ mb: 1.5 }}>{error}</Alert>}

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
            input: {
              startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
            },
          }}
        />
      )}
      {list && list.items.length > 0 && (
        <Paper {...tourMark("chord-files")} sx={{ overflow: "hidden" }}>
          <List disablePadding aria-label={e.title}>
            {list.items.map((item, i) => (
              <ListItem
                key={`${item.arrangementId}:${item.name}:${i}`}
                disablePadding
                divider={i < list.items.length - 1}
              >
                <ListItemButton component={Link} href={chordEditorHref(item)}>
                  <ListItemText
                    primary={item.songName}
                    secondary={[item.arrangementName, item.name].filter(Boolean).join(" · ")}
                  />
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
        <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
          {q ? t.settings.page.noResults(q) : e.noFiles}
        </Typography>
      )}
    </>
  );
}
