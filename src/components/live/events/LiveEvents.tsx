"use client";

import Box from "@mui/material/Box";
import EventList from "@/components/events/EventList";
import EventTile from "@/components/events/EventTile";
import Tour from "@/components/tour/Tour";
import { useOfflineCopies } from "@/hooks/live/useOfflineCopies";
import { useEventList } from "@/hooks/useEventList";
import { useT } from "@/i18n/client";
import InstallHint from "../pwa/InstallHint";
import UpdateReady from "../pwa/UpdateReady";
import HubLink from "./HubLink";
import PrepareOffline from "./PrepareOffline";
import SavedMark from "./SavedMark";

/** The upcoming services to open in the song view; in the offline hub (`hub`) the ones prepared there. */
export default function LiveEvents({ hub }: { hub: boolean }) {
  const t = useT();
  const state = useEventList({ offline: true, all: hub });
  const { stateOf: offlineStateOf, hubLink, nothingPrepared } = useOfflineCopies();

  return (
    <>
      <Tour name={hub ? "hubEvents" : "events"} />
      <EventList
        title={t.header.sections.live}
        state={state}
        component="nav"
        action={hubLink && <HubLink hubLink={hubLink} />}
        emptyText={nothingPrepared ? t.hub.nothingPrepared : undefined}
        notices={<><UpdateReady /><InstallHint /></>}
      >
        {({ event, songs }) => {
          const prepare = state.offline ? null : offlineStateOf(event.id);
          return (
            <Box key={event.id} sx={{ display: "flex", flexDirection: "column" }}>
              <EventTile event={event} songs={songs} href={`/live?event=${event.id}`}>
                {state.savedIds.has(event.id) && <SavedMark />}
              </EventTile>
              {prepare && <PrepareOffline {...prepare} />}
            </Box>
          );
        }}
      </EventList>
    </>
  );
}
