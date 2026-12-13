"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import AppHeader from "@/components/AppHeader";
import LiveEvents from "@/components/live/LiveEvents";
import LiveSetlistView from "@/components/live/LiveSetlistView";
import { NetworkError, requestJson } from "@/lib/client/api";
import { getPref, pruneSetlists, setPref } from "@/lib/client/liveStore";
import type { SessionUser } from "@/lib/types";
import { I18nProvider } from "@/i18n/client";

/**
 * The Live section. A static page (so the installed app opens it without network) that checks the login itself:
 * online, an expired session leads to the login page; offline, the last known user and the saved events are used.
 */
export default function LiveApp() {
  // rendered in the browser only (static page): the language comes from the cookie and the browser
  return (
    <I18nProvider>
      <LiveContent />
    </I18nProvider>
  );
}

function LiveContent() {
  const params = useSearchParams();
  const eventParam = params.get("event");
  const eventId = eventParam && /^\d{1,9}$/.test(eventParam) ? Number(eventParam) : null;
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    void pruneSetlists();
    void getPref<SessionUser | null>("user", null).then((u) => setUser((cur) => cur ?? u));
    requestJson<{ user: SessionUser }>("/api/auth/me")
      .then(({ user: u }) => { setUser(u); void setPref("user", u); })
      .catch((err: unknown) => {
        if (!(err instanceof NetworkError)) console.error("[live] could not read the login", err);
      });
  }, []);

  if (eventId !== null) return <LiveSetlistView key={eventId} eventId={eventId} />;

  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <AppHeader user={user} />
      <Container maxWidth="md" component="main" sx={{ flexGrow: 1, py: { xs: 2, sm: 4 } }}>
        <LiveEvents />
      </Container>
    </Box>
  );
}
