"use client";

import Link from "next/link";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useSyncOverview } from "@/hooks/settings/useSyncOverview";
import { useT } from "@/i18n/client";
import Tour from "@/components/tour/Tour";
import ChordProFiles from "./ChordProFiles";

/** The ChordPro files in ChurchTools the user may edit. */
export default function ChordProList() {
  const t = useT();
  const e = t.chordEditor;
  const { overview, setOverview, error } = useSyncOverview();
  return (
    <>
      <Tour name="chords" />
      <Button component={Link} href="/settings" startIcon={<ArrowBackIcon />} size="small" sx={{ ml: -1, mb: 1 }}>
        {t.common.back}
      </Button>
      <Typography variant="h5" component="h2" sx={{ fontSize: { xs: "1.3rem", sm: "1.5rem" }, mb: 1 }}>
        {e.title}
      </Typography>
      {!overview && (error ? <Alert severity="error">{error}</Alert> : <LinearProgress />)}
      {overview?.permissions.canUpload && <ChordProFiles overview={overview} setOverview={setOverview} />}
      {overview && !overview.permissions.canUpload && <Alert severity="info">{e.noPermission}</Alert>}
    </>
  );
}
