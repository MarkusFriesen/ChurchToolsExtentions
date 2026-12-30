"use client";

import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { useT } from "@/i18n/client";

export interface Confirmation {
  title: string;
  text: string;
  confirmLabel: string;
  run: () => Promise<void>;
  /** Default: "Cancel". */
  cancelLabel?: string;
  /** If "no" is an answer, too. */
  refuse?: () => Promise<void>;
}

/** Asks before something is done that cannot be taken back. `confirmation` null: closed. */
export default function ConfirmDialog({ confirmation, onClose }: {
  confirmation: Confirmation | null;
  onClose: () => void;
}) {
  const { common } = useT();
  const confirm = () => {
    onClose();
    void confirmation?.run();
  };
  const cancel = () => {
    onClose();
    void confirmation?.refuse?.();
  };

  return (
    <Dialog open={confirmation !== null} onClose={cancel} maxWidth="xs" fullWidth>
      <DialogTitle>{confirmation?.title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{confirmation?.text}</DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button autoFocus onClick={cancel}>{confirmation?.cancelLabel ?? common.cancel}</Button>
        <Button variant="contained" onClick={confirm}>{confirmation?.confirmLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}
