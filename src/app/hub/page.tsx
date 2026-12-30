import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import AppHeader from "@/components/AppHeader";
import AskAutostart from "@/components/hub/AskAutostart";
import AutoRefresh from "@/components/hub/AutoRefresh";
import ByHandNotice from "@/components/hub/ByHandNotice";
import Connections from "@/components/hub/Connections";
import HubEvents from "@/components/hub/HubEvents";
import JoinPanel from "@/components/hub/JoinPanel";
import OtherAddresses from "@/components/hub/OtherAddresses";
import Tour from "@/components/tour/Tour";
import TourButton from "@/components/tour/TourButton";
import TourProvider from "@/components/tour/TourProvider";
import { I18nProvider } from "@/i18n/client";
import { getLocaleInfo, getMessages } from "@/i18n/server";
import { tourMark } from "@/lib/client/tourSteps";
import { getCurrentUser } from "@/lib/server/auth";
import { getCueSecret, getHubCueOrigins, isHubMode } from "@/lib/server/config";
import { lastCueAt } from "@/lib/server/hub/clickTrack";
import { drummerJoinUrl, drummerLink } from "@/lib/server/hub/drummer";
import { freeShowStatus } from "@/lib/server/hub/freeshow/status";
import { askLauncher } from "@/lib/server/hub/launcher";
import { joinUrl, lanAddresses } from "@/lib/server/hub/network";
import { pairingCode } from "@/lib/server/hub/pairing";
import { isLoopback } from "@/lib/server/hub/peer";
import { listUpcoming, toLiveEvent, toOfflineCopy } from "@/lib/server/hub/snapshots";
import { deviceCount } from "@/lib/server/liveSync";
import type { SessionUser } from "@/lib/types";

const REFRESH_MS = 5_000;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).hub.page.title };
}

async function upcomingEvents() {
  const upcoming = await listUpcoming();
  const [freeShow, drummer] = await Promise.all([freeShowStatus(upcoming), drummerLink()]);
  const events = upcoming.map((s) => ({
    withoutTracks: drummer.state === "ok" && !drummer.events.includes(s.setlist.event.id),
    event: toLiveEvent(s),
    copy: toOfflineCopy(s),
    devices: deviceCount(s.setlist.event.id),
    withoutSlides: freeShow.unmatched.find((u) => u.event === s.setlist.event.id)?.songs ?? [],
  }));
  return { events, freeShow, drummer };
}

/** What the person has to be asked once; nothing if the launcher does not answer. */
async function firstQuestion(user: SessionUser | null) {
  const nothing = { askAutostart: false };
  return user?.songsHub ? askLauncher({ ask: "start" }).catch(() => nothing) : nothing;
}

/**
 * The offline hub on its own computer: how the iPads join, and the events, prepared and to prepare. No other device can
 * open it. Never waits for ChurchTools: its events are loaded in the browser (HubEvents).
 */
export default async function HubPage() {
  const requestHeaders = await headers();
  if (!isHubMode() || !isLoopback(requestHeaders)) notFound();
  const user = await getCurrentUser();
  // the one setting that Songs Hub needs from the person
  if (user?.songsHub && !user.churchTools) redirect("/settings");
  const [i18n, { hub: { page: t } }, { events, freeShow, drummer }, { askAutostart }] =
    await Promise.all([getLocaleInfo(), getMessages(), upcomingEvents(), firstQuestion(user)]);
  const code = pairingCode();
  const port = /:(\d+)$/.exec(requestHeaders.get("host") ?? "")?.[1] ?? "80";
  const [first, ...others] = lanAddresses().map((a) => ({ ...a, url: joinUrl(a.address, port, code) }));

  const secret = getCueSecret() !== null;

  return (
    <I18nProvider initial={i18n}>
    <TourProvider userId={user?.id ?? null}>
      <AutoRefresh everyMs={REFRESH_MS} />
      {askAutostart ? <AskAutostart /> : <Tour name="hub" />}
      <AppHeader user={user} />
      <Container maxWidth="md" component="main" sx={{ py: { xs: 2, sm: 4 } }}>
        <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 1, mb: 2 }}>
          <Typography variant="h5" component="h2">{t.title}</Typography>
          <TourButton size="small" />
        </Box>
        <ByHandNotice />
        <Paper variant="outlined" sx={{ p: 3, display: "flex", flexWrap: "wrap", gap: 4 }}>
          <JoinPanel
            title={t.ipads}
            url={first?.url ?? null}
            code={code}
            mark="hub-join"
            alone={drummer.state !== "ok"}
            locale={i18n.locale}
          />
          {drummer.state === "ok" && (
            <JoinPanel
              title={t.phone}
              url={first ? drummerJoinUrl(first.address, drummer.port, drummer.code) : null}
              code={drummer.code}
              mark="hub-phone"
              locale={i18n.locale}
            />
          )}
        </Paper>
        {others.length > 0 && <OtherAddresses addresses={others} locale={i18n.locale} />}
        <Connections
          cues={{ on: secret || getHubCueOrigins().length > 0, lastAt: lastCueAt() }}
          phone={{ state: drummer.state, secret }}
          freeShow={freeShow}
          locale={i18n.locale}
        />
        <Box {...tourMark("hub-events")}>
          <HubEvents prepared={events} churchTools={user?.churchTools} />
        </Box>
      </Container>
    </TourProvider>
    </I18nProvider>
  );
}
