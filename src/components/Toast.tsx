"use client";

import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";

export interface ToastContent { severity: "success" | "error"; text: string }

/** A short message at the bottom of the screen; errors stay longer. `toast` null: none. */
export default function Toast({ toast, onClose }: { toast: ToastContent | null; onClose: () => void }) {
  return (
    <Snackbar
      open={toast !== null}
      autoHideDuration={toast?.severity === "error" ? 8000 : 4000}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
    >
      {toast ? (
        <Alert severity={toast.severity} variant="filled" onClose={onClose} sx={{ maxWidth: 560 }}>
          {toast.text}
        </Alert>
      ) : undefined}
    </Snackbar>
  );
}
