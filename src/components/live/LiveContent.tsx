"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import AppHeader from "@/components/AppHeader";
import TourProvider from "@/components/tour/TourProvider";
import { NetworkError, requestJson } from "@/lib/client/api";
import { getPref, pruneSetlists, setPref } from "@/lib/client/liveStore";
import type { SessionUser } from "@/lib/types";
import LiveEvents from "./events/LiveEvents";
import LiveSetlistView from "./setlist/LiveSetlistView";

/**
 * The list of services or, with `?event=` in the address, the song view of one. On the hub computer the list is on the
 * hub's own page.
 */
export default function LiveContent() {
  const params = useSearchParams();
  const eventParam = params.get("event");
  const eventId = eventParam && /^\d{1,9}$/.test(eventParam) ? Number(eventParam) : null;
  const [user, setUser] = useState<SessionUser | null>(null);
  const router = useRouter();
  // not from the user kept on the device: that may be of another server at this address
  const [onHubComputer, setOnHubComputer] = useState(false);

  useEffect(() => {
    void pruneSetlists();
    void getPref<SessionUser | null>("user", null).then((u) => setUser((cur) => cur ?? u));
    requestJson<{ user: SessionUser }>("/api/auth/me")
      .then(({ user: u }) => {
        setUser(u);
        setOnHubComputer(u.hub === "computer");
        void setPref("user", u);
      })
      .catch((err: unknown) => {
        if (!(err instanceof NetworkError)) console.error("[live] could not read the login", err);
      });
  }, []);

  const toHub = onHubComputer && eventId === null;
  useEffect(() => { if (toHub) router.replace("/hub"); }, [toHub, router]);
  if (toHub) return null;

  if (eventId !== null) {
    return (
      <TourProvider userId={user?.id ?? null}>
        <LiveSetlistView key={eventId} eventId={eventId} />
      </TourProvider>
    );
  }

  return (
    <TourProvider userId={user?.id ?? null}>
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column" }}>
      <AppHeader user={user} />
      <Container maxWidth="md" component="main" sx={{ flexGrow: 1, py: { xs: 2, sm: 4 } }}>
        <LiveEvents hub={user?.hub !== undefined} />
      </Container>
    </Box>
    </TourProvider>
  );
}
