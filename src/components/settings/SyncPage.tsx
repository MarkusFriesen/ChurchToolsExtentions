"use client";

import Link from "next/link";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import Tour from "@/components/tour/Tour";
import { useSyncOverview } from "@/hooks/settings/useSyncOverview";
import { useT } from "@/i18n/client";
import GeneralSection from "./sections/GeneralSection";
import SongFilesSection from "./sections/SongFilesSection";

/** /settings: the UI language, the way to the chord sheet editor and the song synchronization. */
export default function SyncPage() {
  const t = useT();
  const { overview, setOverview, error, refresh } = useSyncOverview();

  return (
    <>
      <Tour name="settings" />
      <Button component={Link} href="/" startIcon={<ArrowBackIcon />} size="small" sx={{ ml: -1, mb: 1 }}>
        {t.settings.page.backToSongs}
      </Button>
      <GeneralSection canEditChords={overview?.permissions.canUpload ?? false} />
      {overview && <SongFilesSection overview={overview} setOverview={setOverview} refresh={refresh} />}
      {!overview && (error ? <Alert severity="error">{error}</Alert> : <LinearProgress />)}
    </>
  );
}
