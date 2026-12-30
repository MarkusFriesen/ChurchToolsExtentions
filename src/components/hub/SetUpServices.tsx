"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import DownloadIcon from "@mui/icons-material/Download";
import { useI18n } from "@/i18n/client";
import { importIntoFreeShow } from "@/lib/client/api";
import type { FreeShowImport } from "@/lib/liveTypes";
import type { FreeShowStatus } from "@/lib/server/hub/freeshow/status";

/** Sets up the prepared events in FreeShow with one click, and says what came of it. */
export default function SetUpServices({ services }: { services: FreeShowStatus["services"] }) {
  const { t: { hub: { page: { importing: t } } } } = useI18n();
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<FreeShowImport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setWorking(true);
    setResult(null);
    setError(null);
    try {
      setResult(await importIntoFreeShow());
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
      {(services === "incomplete" || services === "outdated" || working) && (
        <Button
          variant="contained"
          onClick={start}
          disabled={working}
          startIcon={working ? <CircularProgress size={16} color="inherit" /> : <DownloadIcon />}
          sx={{ mt: 1 }}
        >
          {working ? t.working : t.button}
        </Button>
      )}
      <Box role="status">
        {result && result.imported.length > 0 && <Typography>{t.imported(result.imported.length)}</Typography>}
        {result && result.updated.length > 0 && <Typography>{t.updated(result.updated.length)}</Typography>}
        {result?.projects.map((name) => <Typography key={name}>{t.project(name)}</Typography>)}
        {result?.failed.map(({ title, problem }) => (
          <Typography key={`${title} ${problem}`} color="error">{t.failed(title, t.problems[problem])}</Typography>
        ))}
        {error && <Typography color="error">{error}</Typography>}
      </Box>
    </>
  );
}
