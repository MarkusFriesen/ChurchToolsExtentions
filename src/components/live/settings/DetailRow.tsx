import type { ReactNode } from "react";
import Typography from "@mui/material/Typography";

/** A name and its value in the list of song details (dl). */
export default function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600 }}>{children}</Typography>
    </>
  );
}
