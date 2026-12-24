"use client";

import Box from "@mui/material/Box";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import InfoTip from "@/components/InfoTip";
import type { LiveSyncStatus } from "@/lib/client/liveSync/state";
import { useT } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
import MenuSection from "./MenuSection";

/** "Sync pages" (Live sync): the switch, its connection and the others following along. */
export interface SyncInfo {
  on: boolean;
  status: LiveSyncStatus;
  /** Names of the other devices. */
  others: string[];
  /** How many of them are connected directly, in the same Wi-Fi. */
  direct: number;
}

type Texts = Messages["live"]["settings"];

function statusText({ status, others }: SyncInfo, t: Texts): string {
  if (status === "live") return others.length ? t.connectedWith(others.join(", ")) : t.connectedAlone;
  return status === "offline" ? t.disconnected : t.connecting;
}

function directText({ direct, others }: SyncInfo, t: Texts): string {
  if (direct >= others.length) return t.directAll;
  return direct ? t.directSome(direct, others.length) : t.directNone;
}

export default function SyncSection({ sync, onChange }: { sync: SyncInfo; onChange: (on: boolean) => void }) {
  const { live: { settings: t } } = useT();

  return (
    <MenuSection title={t.turnPages}>
      <Box sx={{ display: "flex", alignItems: "center" }}>
        <FormControlLabel
          control={<Switch checked={sync.on} onChange={(e) => onChange(e.target.checked)} />}
          label={t.syncPages}
          sx={{ ml: -0.5, mr: 0.5 }}
        />
        <InfoTip label={t.about(t.syncPages)} text={t.syncHint} />
      </Box>
      {sync.on && (
        <Typography variant="body2" sx={{ mt: 0.75, fontWeight: 600 }} aria-live="polite">
          {statusText(sync, t)}
        </Typography>
      )}
      {sync.on && sync.status === "live" && sync.others.length > 0 && (
        <Typography variant="body2" color="text.secondary">{directText(sync, t)}</Typography>
      )}
    </MenuSection>
  );
}
