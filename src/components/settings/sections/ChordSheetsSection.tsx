"use client";

import Link from "next/link";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import { useT } from "@/i18n/client";
import SettingsSection from "./SettingsSection";

/** Way to the chord sheet editor, for users who may change files in ChurchTools. */
export default function ChordSheetsSection() {
  const { chordEditor: t } = useT();
  return (
    <SettingsSection headingId="chords-heading" title={t.title}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Typography color="text.secondary" sx={{ flex: "1 1 260px" }}>{t.intro}</Typography>
        <Button component={Link} href="/settings/chords" variant="outlined" startIcon={<EditOutlinedIcon />}>
          {t.open}
        </Button>
      </Box>
    </SettingsSection>
  );
}
