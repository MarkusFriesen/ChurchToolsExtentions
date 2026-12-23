"use client";

import { useState } from "react";
import ClickAwayListener from "@mui/material/ClickAwayListener";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { colors } from "@/theme";

interface InfoTipProps {
  /** Name of the button for screen readers. */
  label: string;
  /** The explanation shown in the tooltip. */
  text: string;
}

/**
 * An info button that explains a setting in a tooltip: on hover and keyboard focus, and on touch screens on a tap (it
 * then stays until a tap elsewhere, so a long text can be read; MUI's own touch handling needs a long press and hides
 * the tooltip after a moment).
 */
export default function InfoTip({ label, text }: InfoTipProps) {
  const [open, setOpen] = useState(false);
  return (
    <ClickAwayListener onClickAway={() => setOpen(false)}>
      <Tooltip
        title={text}
        describeChild
        open={open}
        onOpen={() => setOpen(true)}
        onClose={() => setOpen(false)}
        disableTouchListener
        slotProps={{ tooltip: { sx: { bgcolor: colors.onSurface, fontSize: "0.8125rem", fontWeight: 400, lineHeight: 1.45, p: 1.25 } } }}
      >
        <IconButton size="small" aria-label={label} onClick={() => setOpen(true)}>
          <InfoOutlinedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </ClickAwayListener>
  );
}
