import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { format } from "date-fns";
import { de, enGB } from "date-fns/locale";
import type { LiveEvent, OfflineCopy } from "@/lib/liveTypes";
import type { Locale } from "@/i18n/config";
import { messages } from "@/i18n/messages";

export interface PreparedEvent {
  event: LiveEvent;
  copy: OfflineCopy;
  devices: number;
  /** ClickTrack on this computer does not have its click tracks. */
  withoutTracks: boolean;
  /** Titles of the songs that FreeShow does not have. */
  withoutSlides: string[];
}

/** The events the hub can show. Dates are in the time zone of the computer, where this page is read, too. */
export default function PreparedEvents({ events, locale }: { events: PreparedEvent[]; locale: Locale }) {
  const { hub: { page: t, prepare }, live, events: list } = messages[locale];
  const date = (iso: string, pattern: string) => format(new Date(iso), pattern, { locale: locale === "de" ? de : enGB });
  if (!events.length) return <Typography>{t.noEvents}</Typography>;
  return (
    <Box component="ul" sx={{ listStyle: "none", p: 0, m: 0 }}>
      {events.map(({ event, copy, devices, withoutTracks, withoutSlides }) => (
        <Box component="li" key={event.id} sx={{ py: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
          <Typography component="a" href={`/live?event=${event.id}`} sx={{ fontWeight: 700, color: "primary.main" }}>
            {event.name || list.unnamed}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {[
              date(event.startDate, live.dateFormats.event),
              list.songCount(event.songs),
              t.savedAt(date(copy.savedAt, live.dateFormats.savedAt)),
              t.devices(devices),
            ].join(" · ")}
          </Typography>
          {copy.failed > 0 && <Typography variant="body2" color="error">{prepare.failed(copy.failed)}</Typography>}
          {withoutTracks && <Typography variant="body2" color="error">{t.noTracks}</Typography>}
          {withoutSlides.length > 0 && (
            <Typography variant="body2" color="error">{t.noSlides(withoutSlides.join(", "))}</Typography>
          )}
        </Box>
      ))}
    </Box>
  );
}
