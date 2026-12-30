"use client";

import Button from "@mui/material/Button";
import ConnectionRow from "@/components/hub/ConnectionRow";
import { useNotificationPermission } from "@/hooks/hub/useNotificationPermission";
import { useT } from "@/i18n/client";
import { tourMark } from "@/lib/client/tourSteps";

/** Whether the computer raises a notification when a song has to be turned by hand (ByHandNotice). */
export default function NotificationsRow() {
  const { hub: { page: { byHand: t, connections } } } = useT();
  const { permission, ask } = useNotificationPermission();
  const row = {
    granted: { tone: "ok", state: t.on },
    denied: { tone: "problem", state: t.blocked },
    default: { tone: "idle", state: connections.off },
    unsupported: { tone: "idle", state: connections.off },
  } as const;
  return (
    <ConnectionRow name={t.notifications} {...row[permission]} {...tourMark("hub-notifications")}>
      {permission === "default" && (
        <Button variant="outlined" onClick={() => void ask()} sx={{ mt: 1 }}>{t.switchOn}</Button>
      )}
    </ConnectionRow>
  );
}
