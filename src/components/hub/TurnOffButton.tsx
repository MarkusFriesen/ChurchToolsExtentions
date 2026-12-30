"use client";

import { useState } from "react";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import PowerSettingsNewIcon from "@mui/icons-material/PowerSettingsNew";
import ConfirmDialog, { type Confirmation } from "@/components/ConfirmDialog";
import Toast from "@/components/settings/Toast";
import { useT } from "@/i18n/client";
import { turnOffHub } from "@/lib/client/hubApi";
import { tourMark } from "@/lib/client/tourSteps";
import { announceOff } from "@/lib/client/turnedOff";
import { errorMessage } from "@/lib/errorMessage";
import { colors } from "@/theme";

/** In the header on the hub computer: ends Songs Hub, after a question. */
export default function TurnOffButton() {
  const { hub: { off: t } } = useT();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function turnOff() {
    try {
      await turnOffHub();
      announceOff();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <>
      <Tooltip title={t.button}>
        <IconButton
          {...tourMark("hub-off")}
          aria-label={t.button}
          aria-haspopup="dialog"
          onClick={() => setConfirmation({ title: t.button, text: t.question, confirmLabel: t.button, run: turnOff })}
          sx={{ color: colors.onSurface }}
        >
          <PowerSettingsNewIcon />
        </IconButton>
      </Tooltip>
      <ConfirmDialog confirmation={confirmation} onClose={() => setConfirmation(null)} />
      <Toast toast={error === null ? null : { severity: "error", text: error }} onClose={() => setError(null)} />
    </>
  );
}
