import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import QrCode from "@/components/hub/QrCode";
import type { Locale } from "@/i18n/config";
import { messages } from "@/i18n/messages";
import { drummerJoinUrl, type DrummerLink } from "@/lib/server/hub/drummer";

interface DrummerPhoneProps {
  link: DrummerLink;
  /** This computer's address in the Wi-Fi; null: not connected. */
  address: string | null;
  /** Names of the upcoming events whose click tracks ClickTrack does not have. */
  withoutTracks: string[];
  /** The hub has no CLICKTRACK_CUE_SECRET: the phone's cues would be refused. */
  noSecret: boolean;
  locale: Locale;
}

/** How the drummer's phone opens ClickTrack on this computer, to play the click and turn the pages from there. */
export default function DrummerPhone({ link, address, withoutTracks, noSecret, locale }: DrummerPhoneProps) {
  const { page: { drummer: t, qrLabel, code: codeLabel } } = messages[locale].hub;
  const url = link.state === "ok" && address ? drummerJoinUrl(address, link.port, link.code) : null;
  return (
    <Box sx={{ mb: 3 }}>
      <Typography variant="h6" component="h3" sx={{ mb: 1 }}>{t.title}</Typography>
      {link.state === "off" && <Typography color="text.secondary">{t.off}</Typography>}
      {link.state === "unreachable" && <Typography color="error">{t.unreachable(link.url)}</Typography>}
      {link.state === "ok" && url && (
        <Paper variant="outlined" sx={{ p: 3, display: "flex", flexWrap: "wrap", gap: 3, alignItems: "center" }}>
          <QrCode text={url} label={qrLabel(url)} size={200} />
          <Box sx={{ minWidth: 0 }}>
            <Typography color="text.secondary">{codeLabel}</Typography>
            <Typography sx={{ fontSize: "2rem", fontWeight: 700, letterSpacing: "0.1em" }}>{link.code}</Typography>
            <Typography sx={{ overflowWrap: "anywhere" }}>{url}</Typography>
          </Box>
        </Paper>
      )}
      {link.state === "ok" && noSecret && <Typography color="error" sx={{ mt: 1 }}>{t.noSecret}</Typography>}
      {link.state === "ok" && withoutTracks.length > 0 && (
        <Typography color="error" sx={{ mt: 1 }}>{t.withoutTracks(withoutTracks.join(", "))}</Typography>
      )}
    </Box>
  );
}
