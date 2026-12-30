"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ConnectionRow, { type Tone } from "@/components/hub/ConnectionRow";
import { useT } from "@/i18n/client";
import { restartClickTrack } from "@/lib/client/hubApi";
import { tourMark } from "@/lib/client/tourSteps";
import type { HubServer, HubServerState } from "@/lib/hubSettings";

const TONES: Record<HubServerState, Tone> = {
  running: "ok", starting: "idle", stopped: "idle", absent: "idle", portTaken: "problem", ended: "problem",
};

/** The programs of Songs Hub, one line each. One that is down can be started at once. */
export default function ServerRows({ servers }: { servers: HubServer[] }) {
  const { hub: { settings: t, page } } = useT();
  const router = useRouter();
  const [working, setWorking] = useState(false);
  const names = { hub: page.title, clickTrack: page.phone };

  async function restart() {
    setWorking(true);
    await restartClickTrack().catch(() => undefined); // its state stays as it is then
    router.refresh();
    setWorking(false);
  }

  return (
    <Box component="ul" aria-label={t.programs} {...tourMark("hub-servers")} sx={{ listStyle: "none", p: 0, m: 0, my: 3 }}>
      {servers.map(({ id, state, port }) => (
        <ConnectionRow
          key={id}
          name={names[id]}
          tone={TONES[state]}
          state={state === "portTaken" ? t.portTaken(port) : t.states[state]}
        >
          {id === "clickTrack" && TONES[state] === "problem" && (
            <Button variant="outlined" onClick={() => void restart()} disabled={working} sx={{ mt: 1 }}>{t.restart}</Button>
          )}
        </ConnectionRow>
      ))}
    </Box>
  );
}
