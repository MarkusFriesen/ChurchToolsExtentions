"use client";

import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import type { FileStatus } from "@/lib/syncTypes";
import { useT } from "@/i18n/client";
import { STATUS_DOT, useFormat } from "../format";

export const GROUP_HEIGHT = 48;

interface GroupHeaderProps {
  status: FileStatus;
  count: number;
  expanded: boolean;
  onToggle: () => void;
}

/** Heading of a status group: opens and closes it. */
export default function GroupHeader({ status, count, expanded, onToggle }: GroupHeaderProps) {
  const { settings: { fileStatus } } = useT();
  const { formatNumber } = useFormat();
  const { label, description } = fileStatus[status];

  return (
    <ButtonBase
      onClick={onToggle}
      aria-expanded={expanded}
      title={description}
      sx={{
        width: "100%",
        height: GROUP_HEIGHT,
        justifyContent: "flex-start",
        gap: 1.25,
        px: 2,
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      <ExpandMoreIcon
        fontSize="small"
        sx={{
          color: "text.secondary",
          transition: "transform 160ms cubic-bezier(0.16,1,0.3,1)",
          transform: expanded ? "none" : "rotate(-90deg)",
        }}
      />
      <Box aria-hidden sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: STATUS_DOT[status], flex: "none" }} />
      <Typography variant="body2" sx={{ fontWeight: 700 }}>{label}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
        {formatNumber(count)}
      </Typography>
    </ButtonBase>
  );
}
