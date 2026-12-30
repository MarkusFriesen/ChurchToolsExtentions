"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CloudOffOutlinedIcon from "@mui/icons-material/CloudOffOutlined";
import LoginIcon from "@mui/icons-material/Login";
import EventList from "@/components/events/EventList";
import EventTile from "@/components/events/EventTile";
import PrepareOffline from "@/components/live/events/PrepareOffline";
import { usePrepareOffline } from "@/hooks/live/usePrepareOffline";
import { useEventList, type ListedEvent } from "@/hooks/useEventList";
import { useT } from "@/i18n/client";
import { tourMark } from "@/lib/client/tourSteps";
import { tracksProblem, type LocalTracks } from "@/lib/client/tracksProblem";
import type { LiveEvent, OfflineCopy } from "@/lib/liveTypes";
import type { SessionUser } from "@/lib/types";

export interface PreparedEvent {
  event: LiveEvent;
  copy: OfflineCopy;
  devices: number;
  tracks: LocalTracks;
  /** Titles of the songs that FreeShow does not have. */
  withoutSlides: string[];
}

/** The prepared events and those of ChurchTools, each once and by date. */
function merge(prepared: PreparedEvent[], coming: ListedEvent[]): ListedEvent[] {
  const ids = new Set(prepared.map(({ event }) => event.id));
  return [
    ...prepared.map(({ event: { songs, ...event } }) => ({ event, songs })),
    ...coming.filter(({ event }) => !ids.has(event.id)),
  ].sort((a, b) => a.event.startDate.localeCompare(b.event.startDate));
}

/**
 * The events on the hub's own page: the prepared ones, which the devices see, and with a login the coming ones of
 * ChurchTools to download. Without internet the prepared ones are there all the same.
 */
export default function HubEvents({ prepared, churchTools }: {
  prepared: PreparedEvent[];
  churchTools: SessionUser["churchTools"];
}) {
  const { hub: { page: t, prepare: { tracks } }, common } = useT();
  const tracksTexts = { ...tracks, missing: t.noTracks, old: t.oldTracks };
  const router = useRouter();
  const signedIn = churchTools === "signedIn";
  const { error, retry, ...coming } = useEventList({ offline: false, fromChurchTools: true, paused: !signedIn });
  const stateOf = usePrepareOffline(prepared.map((p) => p.copy), () => router.refresh());

  return (
    <>
      <EventList
        title={t.events}
        state={{ ...coming, error: null, retry, list: merge(prepared, coming.list) }}
        component="section"
        emptyText={signedIn && !error ? undefined : t.noEvents}
        notices={error && (
          <Alert
            severity="info"
            icon={<CloudOffOutlinedIcon />}
            action={<Button color="inherit" size="small" onClick={retry}>{common.retry}</Button>}
            sx={{ mb: 2 }}
          >
            {error}
          </Alert>
        )}
      >
        {({ event, songs }) => {
          const known = prepared.find((p) => p.event.id === event.id);
          const { prepare, ...state } = stateOf(event.id);
          // while it is downloaded, the click tracks are still on their way
          const wrong = known && !state.working && tracksProblem(state.copy ?? known.copy, known.tracks);
          const problems = known ? [
            ...(wrong ? [tracksTexts[wrong]] : []),
            ...(known.withoutSlides.length ? [t.noSlides(known.withoutSlides.join(", "))] : []),
          ] : [];
          return (
            <Box key={event.id} sx={{ display: "flex", flexDirection: "column" }}>
              <EventTile event={event} songs={songs} href={known && `/live?event=${event.id}`} />
              {(known || signedIn) && (
                <PrepareOffline
                  {...state}
                  prepare={signedIn ? prepare : undefined}
                  states={known && [t.devices(known.devices), ...(state.copy?.tracks === "saved" ? [tracks.saved] : [])]}
                  problems={problems}
                />
              )}
            </Box>
          );
        }}
      </EventList>
      {churchTools === "signedOut" && (
        <Button
          {...tourMark("hub-sign-in")}
          component={Link}
          href="/login?next=%2Fhub"
          variant="contained"
          startIcon={<LoginIcon />}
          sx={{ mt: 2 }}
        >
          {t.signIn}
        </Button>
      )}
    </>
  );
}
