import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { format } from "date-fns";
import type { Locale } from "@/i18n/config";
import { messages } from "@/i18n/messages";

interface CueInputProps {
  /** Addresses of the ClickTrack pages that may send cues from this computer. */
  origins: string[];
  /** ClickTrack's server may, too (CLICKTRACK_CUE_SECRET). */
  server: boolean;
  /** When the last cue arrived (epoch ms). */
  lastAt: number | null;
  locale: Locale;
}

/** Whether ClickTrack may turn the pages, and whether it does. */
export default function CueInput({ origins, server, lastAt, locale }: CueInputProps) {
  const { cues: t } = messages[locale].hub.page;
  const senders = [...origins, ...(server ? [t.server] : [])];
  return (
    <Box sx={{ mb: 3 }}>
      <Typography variant="h6" component="h3" sx={{ mb: 1 }}>{t.title}</Typography>
      <Typography color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
        {senders.length ? t.on(senders.join(", ")) : t.off}
      </Typography>
      {senders.length > 0 && (
        <Typography color="text.secondary">{lastAt ? t.last(format(lastAt, "HH:mm:ss")) : t.none}</Typography>
      )}
    </Box>
  );
}
