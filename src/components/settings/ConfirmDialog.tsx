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
}

/** Asks before something is overwritten. `confirmation` null: closed. */
export default function ConfirmDialog({ confirmation, onClose }: {
  confirmation: Confirmation | null;
  onClose: () => void;
}) {
  const { common } = useT();
  const confirm = () => {
    onClose();
    void confirmation?.run();
  };

  return (
    <Dialog open={confirmation !== null} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{confirmation?.title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{confirmation?.text}</DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>{common.cancel}</Button>
        <Button variant="contained" onClick={confirm}>{confirmation?.confirmLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}
