"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import SystemUpdateAltIcon from "@mui/icons-material/SystemUpdateAlt";
import { applyUpdate, usePwa } from "@/lib/client/pwa";
import { useT } from "@/i18n/client";

/** A downloaded new version: one tap restarts into it. */
export default function UpdateReady() {
  const t = useT().live.pwa;
  const { updateReady } = usePwa();
  if (!updateReady) return null;
  return (
    <Alert
      severity="success"
      icon={<SystemUpdateAltIcon />}
      sx={{ mb: 2 }}
      action={<Button size="small" variant="contained" onClick={applyUpdate}>{t.updateNow}</Button>}
    >
      {t.updateReady}
    </Alert>
  );
}
