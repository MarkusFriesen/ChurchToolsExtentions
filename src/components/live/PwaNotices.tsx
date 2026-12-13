"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import AddBoxOutlinedIcon from "@mui/icons-material/AddBoxOutlined";
import InstallMobileIcon from "@mui/icons-material/InstallMobile";
import IosShareIcon from "@mui/icons-material/IosShare";
import SystemUpdateAltIcon from "@mui/icons-material/SystemUpdateAlt";
import { getPref, setPref } from "@/lib/client/liveStore";
import { applyUpdate, iosBrowser, isStandalone, promptInstall, usePwa } from "@/lib/client/pwa";
import { useT } from "@/i18n/client";

type Where = "standalone" | "ios-safari" | "ios-other" | "ios-inapp" | "browser";
const subscribeDisplayMode = (cb: () => void) => {
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const where = (): Where => {
  if (isStandalone()) return "standalone";
  const ios = iosBrowser();
  return ios ? `ios-${ios}` : "browser";
};

const HIDE_PREF = "installHintHiddenUntil";
/** After "Later" the install hint stays hidden this long. */
const HIDE_DAYS = 30;

/**
 * How to install the app (as in ClickTrack). Where the browser offers it (Chrome, Edge, Samsung Internet): an
 * Install button. On iPhone and iPad no page can start an install, so the two steps with the icons to look for; in
 * an app's built-in browser, which cannot install at all, a pointer to Safari. Nothing when already installed.
 */
export function InstallHint() {
  const t = useT().live.pwa;
  const { canInstall } = usePwa();
  const env = useSyncExternalStore(subscribeDisplayMode, where, () => "standalone" as Where);
  const [hidden, setHidden] = useState(true);
  useEffect(() => { void getPref<number>(HIDE_PREF, 0).then((until) => setHidden(until > Date.now())); }, []);

  if (env === "standalone" || hidden || (env === "browser" && !canInstall)) return null;
  const later = () => { setHidden(true); void setPref(HIDE_PREF, Date.now() + HIDE_DAYS * 86_400_000); };
  const laterButton = <Button size="small" color="inherit" onClick={later}>{t.later}</Button>;

  if (env === "browser") {
    return (
      <Alert
        severity="info"
        icon={<InstallMobileIcon />}
        sx={{ mb: 2 }}
        action={<Box sx={{ display: "flex", gap: 1 }}><Button size="small" variant="contained" onClick={() => void promptInstall()}>{t.install}</Button>{laterButton}</Box>}
      >
        <b>{t.installTitle}</b> {t.installBody}
      </Alert>
    );
  }

  if (env === "ios-inapp") {
    return (
      <Alert severity="info" icon={<InstallMobileIcon />} sx={{ mb: 2 }} action={laterButton}>
        <b>{t.inAppTitle}</b> {t.inAppBody}
      </Alert>
    );
  }

  return (
    <Alert severity="info" icon={<InstallMobileIcon />} sx={{ mb: 2 }} action={laterButton}>
      <b>{t.installTitle}</b>
      <Box component="ol" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
        <li>
          {t.tapOn} <IosShareIcon sx={{ fontSize: 18, verticalAlign: "text-bottom" }} aria-label={t.shareIcon} />{" "}
          {env === "ios-safari" ? t.shareSafari : t.shareOther}
        </li>
        <li>
          {t.then} <AddBoxOutlinedIcon sx={{ fontSize: 18, verticalAlign: "text-bottom" }} aria-hidden /> {t.addToHome}
        </li>
      </Box>
    </Alert>
  );
}

/** A downloaded new version: one tap restarts into it. */
export function UpdateReady() {
  const t = useT().live.pwa;
  const { updateReady } = usePwa();
  if (!updateReady) return null;
  return (
    <Alert
      severity="success"
      icon={<SystemUpdateAltIcon />}
      sx={{ mb: 2 }}
      action={<Button size="small" variant="contained" onClick={applyUpdate}>{t.updateNow}</Button>}
    >
      {t.updateReady}
    </Alert>
  );
}
