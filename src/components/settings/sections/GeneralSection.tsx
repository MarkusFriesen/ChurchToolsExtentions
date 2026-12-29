"use client";

import Link from "next/link";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import LanguageSelect from "@/components/LanguageSelect";
import TourButton from "@/components/tour/TourButton";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";
import SettingsRow from "./SettingsRow";

/**
 * Language, guided tour and, for users who may change files in ChurchTools, the way to the chord sheet editor. On top,
 * as every user may use it (the synchronization below may be unavailable).
 */
export default function GeneralSection({ canEditChords }: { canEditChords: boolean }) {
  const { chordEditor, common, tour } = useT();
  return (
    <Paper sx={{ mb: 4 }}>
      <SettingsRow title={common.language}><LanguageSelect /></SettingsRow>
      <SettingsRow title={tour.name}><TourButton /></SettingsRow>
      {canEditChords && (
        <SettingsRow title={chordEditor.title}>
          <Button
            {...tourMark("chord-sheets")}
            component={Link}
            href="/settings/chords"
            variant="outlined"
            startIcon={<EditOutlinedIcon />}
          >
            {chordEditor.open}
          </Button>
        </SettingsRow>
      )}
    </Paper>
  );
}
