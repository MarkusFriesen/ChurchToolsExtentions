import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutlineOutlined";
import RemoveCircleOutlineIcon from "@mui/icons-material/RemoveCircleOutlineOutlined";

export type Tone = "ok" | "idle" | "problem";

const ICONS = { ok: CheckCircleOutlinedIcon, idle: RemoveCircleOutlineIcon, problem: ErrorOutlineIcon };
const COLORS: Record<Tone, string> = { ok: "success.main", idle: "text.secondary", problem: "error.main" };

interface ConnectionRowProps {
  name: string;
  tone: Tone;
  /** How it is, in a few words. */
  state: string;
  /** What can be done about it. */
  children?: ReactNode;
}

/** One line of the hub's connections: its name on the left, how it is on the right. */
export default function ConnectionRow({ name, tone, state, children, ...mark }: ConnectionRowProps) {
  const Icon = ICONS[tone];
  return (
    <Box component="li" {...mark} sx={{ py: 1.5, "& + &": { borderTop: 1, borderColor: "divider" } }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", columnGap: 2 }}>
        <Typography sx={{ fontWeight: 600 }}>{name}</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, color: COLORS[tone] }}>
          <Icon fontSize="small" aria-hidden />
          <Typography>{state}</Typography>
        </Box>
      </Box>
      {children}
    </Box>
  );
}
