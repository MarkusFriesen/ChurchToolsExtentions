import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";

interface SettingsSectionProps {
  /** Id of the heading, which names the section. */
  headingId: string;
  title: string;
  children: ReactNode;
}

/** A titled part of the settings page. */
export default function SettingsSection({ headingId, title, children }: SettingsSectionProps) {
  return (
    <Box component="section" aria-labelledby={headingId} sx={{ mb: 4 }}>
      <Typography id={headingId} variant="h5" component="h2" sx={{ fontSize: { xs: "1.3rem", sm: "1.5rem" }, mb: 2 }}>
        {title}
      </Typography>
      <Paper sx={{ p: { xs: 2, sm: 3 } }}>{children}</Paper>
    </Box>
  );
}
