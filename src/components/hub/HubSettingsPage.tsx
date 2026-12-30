"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import LanguageSelect from "@/components/LanguageSelect";
import Tour from "@/components/tour/Tour";
import TourButton from "@/components/tour/TourButton";
import { useAutostart } from "@/hooks/hub/useAutostart";
import { useT } from "@/i18n/client";
import { tourMark } from "@/lib/client/tourSteps";
import type { HubSettings } from "@/lib/hubSettings";
import AddressForm from "./AddressForm";
import AutoRefresh from "./AutoRefresh";
import ServerRows from "./ServerRows";

const REFRESH_MS = 5_000;

/** /settings on the hub computer: the settings of Songs Hub. `settings` null: its launcher does not answer. */
export default function HubSettingsPage({ settings }: { settings: HubSettings | null }) {
  const { hub: { settings: t }, common } = useT();
  const autostart = useAutostart(settings?.autostart ?? null);
  const error = settings ? autostart.error : t.notAnswering;

  return (
    <Box sx={{ maxWidth: 640, mx: "auto" }}>
      <AutoRefresh everyMs={REFRESH_MS} />
      <Tour name="hubSettings" />
      <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 1, mb: 2 }}>
        <Typography variant="h5" component="h2">{t.title}</Typography>
        <TourButton size="small" />
      </Box>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {settings && (
        <>
          <AddressForm saved={settings.addresses} run={settings.run} />
          <ServerRows servers={settings.servers} />
          {autostart.on !== null && (
            <FormControlLabel
              {...tourMark("hub-autostart")}
              control={(
                <Switch checked={autostart.on} disabled={autostart.working} onChange={(_, on) => autostart.set(on)} />
              )}
              label={t.autostart}
              sx={{ mb: 2 }}
            />
          )}
        </>
      )}
      <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>{common.language}</Typography>
      <LanguageSelect />
    </Box>
  );
}
