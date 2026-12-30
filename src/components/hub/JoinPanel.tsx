import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import QrCode from "@/components/hub/QrCode";
import type { Locale } from "@/i18n/config";
import { messages } from "@/i18n/messages";
import { tourMark, type TourMark } from "@/lib/client/tourSteps";

interface JoinPanelProps {
  title: string;
  /** What the QR code opens: joins with the pairing code in it. Null: this computer is in no network. */
  url: string | null;
  code: string;
  mark: TourMark;
  /** The only one: the code goes next to the QR code instead of below it. */
  alone?: boolean;
  locale: Locale;
}

/** How a device joins: the QR code, and for typing it in the address without the code, and the code. */
export default function JoinPanel({ title, url, code, mark, alone, locale }: JoinPanelProps) {
  const { page: t } = messages[locale].hub;
  return (
    <Box {...tourMark(mark)} sx={{ flex: "1 1 320px", minWidth: 0 }}>
      <Typography variant="h6" component="h3" sx={{ mb: 1 }}>{title}</Typography>
      <Box sx={alone ? { display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 4, rowGap: 1 } : undefined}>
        {url ? <QrCode text={url} label={t.qrLabel(url)} size={260} /> : <Typography color="error">{t.noNetwork}</Typography>}
        <Box sx={{ minWidth: 0 }}>
          <Typography color="text.secondary" sx={{ mt: 1 }}>{t.code}</Typography>
          <Typography
            sx={{ fontSize: "2.25rem", fontWeight: 700, lineHeight: 1.2, letterSpacing: "0.08em", overflowWrap: "anywhere" }}
          >
            {code}
          </Typography>
          {url && <Typography sx={{ fontSize: "1.25rem", overflowWrap: "anywhere" }}>{new URL(url).origin}</Typography>}
        </Box>
      </Box>
    </Box>
  );
}
