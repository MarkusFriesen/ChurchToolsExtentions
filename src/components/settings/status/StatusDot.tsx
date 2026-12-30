import Box from "@mui/material/Box";
import { PULSE } from "@/components/motion";
import { colors } from "@/theme";
import type { Tone } from "./summary";

// cyan means "newer in ChurchTools" in the list, so a running job pulses in the primary teal
const COLOR: Record<Tone, string> = {
  ok: colors.statusInSync,
  attention: colors.statusLocalChanged,
  error: colors.error,
  idle: colors.outline,
  running: colors.primary,
};

/** The state of the synchronization as a colored dot. */
export default function StatusDot({ tone }: { tone: Tone }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: 12,
        height: 12,
        borderRadius: "50%",
        bgcolor: COLOR[tone],
        flex: "none",
        mt: "9px",
        ...(tone === "running" && PULSE),
      }}
    />
  );
}
