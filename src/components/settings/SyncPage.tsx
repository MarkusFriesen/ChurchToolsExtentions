"use client";

import Link from "next/link";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useSyncOverview } from "@/hooks/settings/useSyncOverview";
import { useT } from "@/i18n/client";
import ChordSheetsSection from "./sections/ChordSheetsSection";
import LanguageSection from "./sections/LanguageSection";
import SongFilesSection from "./sections/SongFilesSection";

/** /settings: the UI language, the way to the chord sheet editor and the song synchronization. */
export default function SyncPage() {
  const t = useT();
  const { overview, setOverview, error, refresh } = useSyncOverview();

  return (
    <>
      <Button component={Link} href="/" startIcon={<ArrowBackIcon />} size="small" sx={{ ml: -1, mb: 1 }}>
        {t.settings.page.backToSongs}
      </Button>
      <LanguageSection />
      {overview?.permissions.canUpload && <ChordSheetsSection />}
      {overview && <SongFilesSection overview={overview} setOverview={setOverview} refresh={refresh} />}
      {!overview && (error ? <Alert severity="error">{error}</Alert> : <LinearProgress />)}
    </>
  );
}
