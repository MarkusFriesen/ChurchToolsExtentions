import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import AppHeader from "@/components/AppHeader";
import AutoRefresh from "@/components/hub/AutoRefresh";
import CueInput from "@/components/hub/CueInput";
import DrummerPhone from "@/components/hub/DrummerPhone";
import FreeShowState from "@/components/hub/FreeShowState";
import PreparedEvents from "@/components/hub/PreparedEvents";
import QrCode from "@/components/hub/QrCode";
import { I18nProvider } from "@/i18n/client";
import { getLocaleInfo, getMessages } from "@/i18n/server";
import { getCurrentUser } from "@/lib/server/auth";
import { getCueSecret, getHubCueOrigins, isHubMode } from "@/lib/server/config";
import { lastCueAt } from "@/lib/server/hub/clickTrack";
import { drummerLink } from "@/lib/server/hub/drummer";
import { freeShowStatus } from "@/lib/server/hub/freeshow/status";
import { joinUrl, lanAddresses } from "@/lib/server/hub/network";
import { pairingCode } from "@/lib/server/hub/pairing";
import { isLoopback } from "@/lib/server/hub/peer";
import { listUpcoming, toLiveEvent, toOfflineCopy } from "@/lib/server/hub/snapshots";
import { deviceCount } from "@/lib/server/liveSync";

const REFRESH_MS = 5_000;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).hub.page.title };
}

async function upcomingEvents() {
  const upcoming = await listUpcoming();
  const [freeShow, drummer] = await Promise.all([freeShowStatus(upcoming), drummerLink()]);
  const events = upcoming.map((s) => ({
    event: toLiveEvent(s),
    copy: toOfflineCopy(s),
    devices: deviceCount(s.setlist.event.id),
    withoutSlides: freeShow.unmatched.find((u) => u.event === s.setlist.event.id)?.songs ?? [],
  }));
  const tracks = drummer.state === "ok" ? drummer.events : [];
  const withoutTracks = events.filter((e) => !tracks.includes(e.event.id)).map((e) => e.event.name);
  return { events, freeShow, drummer, withoutTracks };
}

/** The offline hub on its own computer: how the iPads join, and what is prepared. No other device can open it. */
export default async function HubPage() {
  const requestHeaders = await headers();
  if (!isHubMode() || !isLoopback(requestHeaders)) notFound();
  const [user, i18n, { hub: { page: t } }, { events, freeShow, drummer, withoutTracks }] =
    await Promise.all([getCurrentUser(), getLocaleInfo(), getMessages(), upcomingEvents()]);
  const code = pairingCode();
  const port = /:(\d+)$/.exec(requestHeaders.get("host") ?? "")?.[1] ?? "80";
  const [first, ...others] = lanAddresses().map((a) => ({ ...a, url: joinUrl(a.address, port, code) }));

  return (
    <I18nProvider initial={i18n}>
      <AutoRefresh everyMs={REFRESH_MS} />
      <AppHeader user={user} />
      <Container maxWidth="md" component="main" sx={{ py: { xs: 2, sm: 4 } }}>
        <Typography variant="h5" component="h2" sx={{ mb: 0.5 }}>{t.title}</Typography>
        <Typography color="text.secondary" sx={{ mb: 2 }}>{first ? t.intro : t.noAddress}</Typography>
        <Paper variant="outlined" sx={{ p: 3, mb: 3, display: "flex", flexWrap: "wrap", gap: 3, alignItems: "center" }}>
          {first && <QrCode text={first.url} label={t.qrLabel(first.url)} size={260} />}
          <Box sx={{ minWidth: 0 }}>
            <Typography color="text.secondary">{t.code}</Typography>
            <Typography sx={{ fontSize: "2.5rem", fontWeight: 700, letterSpacing: "0.1em" }}>{code}</Typography>
            {first && <Typography sx={{ overflowWrap: "anywhere" }}>{first.url}</Typography>}
          </Box>
        </Paper>
        {others.length > 0 && (
          <Box component="details" sx={{ mb: 3 }}>
            <Box component="summary" sx={{ cursor: "pointer", mb: 1 }}>{t.otherAddresses}</Box>
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
              {others.map(({ url, adapter }) => (
                <Box key={url} sx={{ width: 220 }}>
                  <QrCode text={url} label={t.qrLabel(url)} size={160} />
                  <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>{url}</Typography>
                  <Typography variant="caption" color="text.secondary">{adapter}</Typography>
                </Box>
              ))}
            </Box>
          </Box>
        )}
        <CueInput
          origins={getHubCueOrigins()}
          server={getCueSecret() !== null}
          lastAt={lastCueAt()}
          locale={i18n.locale}
        />
        <DrummerPhone
          link={drummer}
          address={first?.address ?? null}
          withoutTracks={withoutTracks}
          noSecret={getCueSecret() === null}
          locale={i18n.locale}
        />
        <FreeShowState status={freeShow} locale={i18n.locale} />
        <Typography variant="h6" component="h3" sx={{ mb: 1 }}>{t.events}</Typography>
        <PreparedEvents events={events} locale={i18n.locale} />
      </Container>
    </I18nProvider>
  );
}
