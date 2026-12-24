"use client";

import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import Typography from "@mui/material/Typography";
import type { SyncOverview } from "@/lib/syncTypes";
import { useT } from "@/i18n/client";
import { useFormat } from "../format";
import ExtensionsEditor from "./ExtensionsEditor";
import OptionsSection from "./OptionsSection";

const PATH_SX = {
  fontFamily: "ui-monospace, SFMono-Regular, Consolas, monospace",
  fontSize: "0.875rem",
  overflowWrap: "anywhere",
};

interface SyncOptionsDialogProps {
  open: boolean;
  overview: SyncOverview;
  onClose: () => void;
  onSettingsSaved: (extensions: string[]) => void;
  onReloadList: () => void;
}

/** Rarely needed settings, one click away from the status. */
export default function SyncOptionsDialog(props: SyncOptionsDialogProps) {
  const { open, overview, onClose, onSettingsSaved, onReloadList } = props;
  const { store, catalog } = overview;
  const t = useT();
  const o = t.settings.options;
  const { formatBytes, formatFull, formatNumber, formatRelative } = useFormat();
  const running = overview.job?.status === "running";
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pb: 0 }}>{o.title}</DialogTitle>
      <DialogContent>
        <OptionsSection title={o.fileTypes}>
          <ExtensionsEditor overview={overview} onSaved={onSettingsSaved} />
        </OptionsSection>
        <Divider />
        <OptionsSection title={o.storage}>
          <Typography component="code" sx={PATH_SX}>{store.dir}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {t.settings.status.files(store.fileCount, formatNumber(store.fileCount))} · {formatBytes(store.totalBytes)}
          </Typography>
        </OptionsSection>
        <Divider />
        <OptionsSection title={o.catalog}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {catalog.fetchedAt ? (
              <>
                {o.catalogLoaded(catalog.fileCount, formatNumber(catalog.fileCount))}{" "}
                <time dateTime={catalog.fetchedAt} title={formatFull(catalog.fetchedAt)}>
                  {formatRelative(catalog.fetchedAt)}
                </time>
                .{" "}
                {o.reloadHint}
              </>
            ) : (
              `${o.catalogNotLoaded} ${o.reloadHint}`
            )}
          </Typography>
          <Button variant="outlined" onClick={onReloadList} disabled={running} sx={{ borderColor: "divider" }}>
            {o.reload}
          </Button>
        </OptionsSection>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>{t.common.close}</Button>
      </DialogActions>
    </Dialog>
  );
}
