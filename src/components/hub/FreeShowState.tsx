import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { Locale } from "@/i18n/config";
import { messages } from "@/i18n/messages";
import type { FreeShowStatus } from "@/lib/server/hub/freeshow/status";

/** Whether FreeShow shows the slides with the click. The songs it does not have are listed with their event. */
export default function FreeShowState({ status, locale }: { status: FreeShowStatus; locale: Locale }) {
  const { freeShow: t } = messages[locale].hub.page;
  return (
    <Box sx={{ mb: 3 }}>
      <Typography variant="h6" component="h3" sx={{ mb: 1 }}>{t.title}</Typography>
      <Typography color={status.state === "unreachable" ? "error" : "text.secondary"}>{t[status.state]}</Typography>
      {status.failed > 0 && <Typography color="text.secondary">{t.failed(status.failed)}</Typography>}
    </Box>
  );
}
