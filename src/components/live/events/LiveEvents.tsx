"use client";

import EventList from "@/components/events/EventList";
import EventTile from "@/components/events/EventTile";
import Tour from "@/components/tour/Tour";
import { useEventList } from "@/hooks/useEventList";
import { useT } from "@/i18n/client";
import InstallHint from "../pwa/InstallHint";
import UpdateReady from "../pwa/UpdateReady";
import SavedMark from "./SavedMark";

/** The upcoming services to open in the song view. */
export default function LiveEvents() {
  const t = useT();
  const state = useEventList({ offline: true });

  return (
    <>
      <Tour name="events" />
      <EventList title={t.header.sections.live} state={state} component="nav" notices={<><UpdateReady /><InstallHint /></>}>
        {({ event, songs }) => (
          <EventTile key={event.id} event={event} songs={songs} href={`/live?event=${event.id}`}>
            {state.savedIds.has(event.id) && <SavedMark />}
          </EventTile>
        )}
      </EventList>
    </>
  );
}
