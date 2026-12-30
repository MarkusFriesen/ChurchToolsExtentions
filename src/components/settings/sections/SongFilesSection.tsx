"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import TuneIcon from "@mui/icons-material/Tune";
import { useGroupedSongFiles } from "@/hooks/settings/useGroupedSongFiles";
import { useSongFileActions } from "@/hooks/settings/useSongFileActions";
import { useSyncJob } from "@/hooks/settings/useSyncJob";
import { useSearch } from "@/hooks/useSearch";
import type { SyncOverview } from "@/lib/syncTypes";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";
import ConfirmDialog from "@/components/ConfirmDialog";
import FileGroups from "../files/FileGroups";
import SyncOptionsDialog from "../options/SyncOptionsDialog";
import SyncStatus from "../status/SyncStatus";
import Toast from "@/components/Toast";
import FileToolbar from "./FileToolbar";

interface SongFilesSectionProps {
  overview: SyncOverview;
  setOverview: (o: SyncOverview) => void;
  refresh: () => void;
}

/** The song synchronization: its status, the files grouped by status, and its options. */
export default function SongFilesSection({ overview, setOverview, refresh }: SongFilesSectionProps) {
  const { settings: { page: t } } = useT();
  const { job, settings, permissions, catalog } = overview;
  const running = job?.status === "running";
  const { search, setSearch, q, searchNow } = useSearch();
  const [version, setVersion] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const syncJob = useSyncJob(setOverview, refresh);

  // the list reloads after actions, when a job starts/ends and when the file types change
  const reloadKey = `${version}|${job ? `${job.id}:${job.status}` : "none"}|${settings.extensions.join(",")}`;
  const files = useGroupedSongFiles(q, reloadKey);
  const { counts, shownQ } = files;

  function reload() {
    setVersion((v) => v + 1);
    refresh();
  }
  const actions = useSongFileActions({
    onChanged: (row) => {
      if (row) files.replaceRow(row);
      reload();
    },
    onUploaded: (name) => {
      searchNow(name);
      window.scrollTo({ top: 0 });
      reload();
    },
  });

  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, mb: 2 }}>
        <Typography variant="h5" component="h2" sx={{ fontSize: { xs: "1.3rem", sm: "1.5rem" }, minWidth: 0 }}>
          {t.title}
        </Typography>
        <Button
          startIcon={<TuneIcon />}
          {...tourMark("options")}
          onClick={() => setOptionsOpen(true)}
          sx={{ display: { xs: "none", sm: "inline-flex" } }}
        >
          {t.options}
        </Button>
        <IconButton
          {...tourMark("options")}
          aria-label={t.options}
          onClick={() => setOptionsOpen(true)}
          sx={{ display: { sm: "none" }, color: "primary.main", mr: -1 }}
        >
          <TuneIcon />
        </IconButton>
      </Box>

      <SyncStatus
        overview={overview}
        busy={syncJob.busy}
        error={syncJob.error}
        onSync={() => syncJob.start("sync")}
        onCancel={syncJob.cancel}
      />

      {((counts?.all ?? 0) > 0 || q) && (
        <FileToolbar
          search={search}
          onSearch={setSearch}
          canUpload={permissions.canUpload}
          uploading={actions.uploading}
          locked={running}
          extensions={settings.extensions}
          onUpload={actions.upload}
        />
      )}
      {files.error && <Alert severity="error" sx={{ mb: 2 }}>{files.error}</Alert>}
      {counts === null && catalog.fetchedAt && <LinearProgress sx={{ mt: 3 }} />}
      {/* a new search keeps the current list until its results arrive */}
      <Box sx={{ height: 2, mb: 0.5 }}>
        {files.searching && <LinearProgress sx={{ height: 2 }} aria-label={t.searching} />}
      </Box>
      {counts && counts.all > 0 && (
        <FileGroups
          q={shownQ}
          counts={counts}
          getRow={files.getRow}
          setNeeded={files.setNeeded}
          busyName={actions.busyName}
          locked={running}
          onAction={actions.onAction}
        />
      )}
      {counts && counts.all === 0 && shownQ && (
        <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>{t.noResults(shownQ)}</Typography>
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
          void syncJob.start("catalog");
        }}
      />
      <ConfirmDialog confirmation={actions.confirmation} onClose={actions.closeConfirmation} />
      <Toast toast={actions.toast} onClose={actions.closeToast} />
    </>
  );
}
