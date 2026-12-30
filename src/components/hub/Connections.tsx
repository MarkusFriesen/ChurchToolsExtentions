import Box from "@mui/material/Box";
import { format } from "date-fns";
import ConnectionRow, { type Tone } from "@/components/hub/ConnectionRow";
import NotificationsRow from "@/components/hub/NotificationsRow";
import SetUpServices from "@/components/hub/SetUpServices";
import type { Locale } from "@/i18n/config";
import { messages, type Messages } from "@/i18n/messages";
import { tourMark } from "@/lib/client/tourSteps";
import type { MusicDirectorLink } from "@/lib/server/hub/musicDirector";
import type { FreeShowStatus } from "@/lib/server/hub/freeshow/status";

interface ConnectionsProps {
  cues: {
    /** ClickTrack may send some: HUB_CUE_ORIGINS or CLICKTRACK_CUE_SECRET is set. */
    on: boolean;
    /** When the last one arrived (epoch ms). */
    lastAt: number | null;
  };
  phone: {
    state: MusicDirectorLink["state"];
    /** Without CLICKTRACK_CUE_SECRET the phone's cues are refused. */
    secret: boolean;
  };
  freeShow: FreeShowStatus;
  locale: Locale;
}

type Row = { tone: Tone; state: string };
type Texts = Messages["hub"]["page"]["connections"];

function cuesRow({ on, lastAt }: ConnectionsProps["cues"], t: Texts): Row {
  if (!on) return { tone: "idle", state: t.off };
  return lastAt ? { tone: "ok", state: t.lastCue(format(lastAt, "HH:mm:ss")) } : { tone: "idle", state: t.noCue };
}

function phoneRow({ state, secret }: ConnectionsProps["phone"], t: Texts): Row {
  if (state === "off") return { tone: "idle", state: t.off };
  if (state === "unreachable") return { tone: "problem", state: t.unreachable };
  return secret ? { tone: "ok", state: t.ready } : { tone: "problem", state: t.noSecret };
}

function freeShowRow({ state, services, failed }: FreeShowStatus, t: Texts): Row {
  if (state === "off") return { tone: "idle", state: t.off };
  if (state === "unreachable") return { tone: "problem", state: t.unreachable };
  const parts = [t.connected, ...(services === "complete" ? [t.allSongs] : []), ...(failed ? [t.slidesFailed(failed)] : [])];
  return { tone: failed ? "problem" : "ok", state: parts.join(" · ") };
}

/** What works together with the hub on this computer, one line each. FreeShow's has the button that sets it up. */
export default function Connections({ cues, phone, freeShow, locale }: ConnectionsProps) {
  const { connections: t, phone: phoneName } = messages[locale].hub.page;
  return (
    <Box
      component="ul"
      aria-label={t.label}
      {...tourMark("hub-connections")}
      sx={{ listStyle: "none", p: 0, m: 0, my: 3 }}
    >
      <ConnectionRow name={t.cues} {...cuesRow(cues, t)} />
      <ConnectionRow name={phoneName} {...phoneRow(phone, t)} />
      <ConnectionRow
        name={t.freeShow}
        {...freeShowRow(freeShow, t)}
        {...(freeShow.state === "off" ? undefined : tourMark("hub-freeshow"))}
      >
        {freeShow.state === "ok" && <SetUpServices services={freeShow.services} />}
      </ConnectionRow>
      <NotificationsRow />
    </Box>
  );
}
