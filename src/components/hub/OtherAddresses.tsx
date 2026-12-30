import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import QrCode from "@/components/hub/QrCode";
import type { Locale } from "@/i18n/config";
import { messages } from "@/i18n/messages";
import { tourMark } from "@/lib/client/tourSteps";

interface OtherAddressesProps {
  addresses: { url: string; adapter: string }[];
  locale: Locale;
}

/** The less likely addresses of this computer, for a device that cannot open the first one. */
export default function OtherAddresses({ addresses, locale }: OtherAddressesProps) {
  const { page: t } = messages[locale].hub;
  return (
    <Box component="details" sx={{ mt: 2 }}>
      <Box component="summary" {...tourMark("hub-addresses")} sx={{ cursor: "pointer", width: "fit-content" }}>
        {t.otherAddresses}
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3, mt: 1 }}>
        {addresses.map(({ url, adapter }) => (
          <Box key={url} sx={{ width: 220 }}>
            <QrCode text={url} label={t.qrLabel(url)} size={160} />
            <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{new URL(url).origin}</Typography>
            <Typography variant="body2" color="text.secondary">{adapter}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
