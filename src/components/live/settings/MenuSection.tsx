import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

/** A titled part of the settings menu. */
export default function MenuSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="overline" color="text.secondary" component="h2">{title}</Typography>
      {children}
    </Box>
  );
}
