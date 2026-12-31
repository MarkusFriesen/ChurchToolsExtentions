"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Toolbar from "@mui/material/Toolbar";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import LogoutIcon from "@mui/icons-material/Logout";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import TurnOffButton from "@/components/hub/TurnOffButton";
import { APP_NAME } from "@/lib/appName";
import { logout } from "@/lib/client/api";
import { tourMark } from "@/lib/client/tourSteps";
import { colors } from "@/theme";
import type { SessionUser } from "@/lib/types";
import { useT } from "@/i18n/client";

/** The logo says the name; the page's heading is still there for screen readers. */
const SCREEN_READERS_ONLY = {
  position: "absolute",
  width: "1px",
  height: "1px",
  m: 0,
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
} as const;

const DOWNLOAD = { href: "/", key: "download", match: (p: string) => p === "/" } as const;
const LIVE = { href: "/live", key: "live", match: (p: string) => p.startsWith("/live") } as const;
const HUB = { href: "/hub", key: "hub", match: (p: string) => p.startsWith("/hub") } as const;

/**
 * The sections a person can open: the PDF/SongBeamer download and the Live chord sheets. In the offline hub its devices
 * have only Live; its own computer has the hub's page, and the download if the hub knows a ChurchTools.
 */
function sectionsFor(user: SessionUser | null) {
  if (user?.hub === "device") return [LIVE];
  if (user?.hub === "computer") return user.churchTools ? [HUB, DOWNLOAD] : [HUB];
  return [DOWNLOAD, LIVE];
}

/** `user` is null in the Live section while the device is offline and does not know who is logged in. */
export default function AppHeader({ user }: { user: SessionUser | null }) {
  const t = useT();
  const [loggingOut, setLoggingOut] = useState(false);
  const pathname = usePathname();
  const sections = sectionsFor(user);
  const canLogOut = user?.hub !== "computer" || user.churchTools === "signedIn";
  const onSettings = pathname.startsWith("/settings");

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // Navigate to the login page regardless; an invalid session is redirected anyway.
    }
    // Hard navigation on purpose: resets all client state.
    window.location.assign(user?.hub === "computer" ? "/hub" : "/login");
  }

  return (
    <AppBar position="sticky">
      <Toolbar sx={{ height: 64, gap: { xs: 1, sm: 2 }, px: { xs: 1.5, sm: 3 } }}>
        <Link href={sections[0].href} aria-label={t.header.home} style={{ display: "flex", flexShrink: 0 }}>
          <Image
            src="/icon-192.png"
            alt={APP_NAME}
            width={40}
            height={40}
            priority
            style={{ height: 40, width: 40, borderRadius: 8 }}
          />
        </Link>
        <Box sx={{ width: "1px", height: 28, bgcolor: "rgba(0,0,0,0.12)", flexShrink: 0 }} />
        <Box component="h1" sx={SCREEN_READERS_ONLY}>{APP_NAME}</Box>
        <Box component="nav" aria-label={t.header.sectionsLabel} sx={{ display: "flex", gap: 0.5, flexGrow: 1 }}>
          {sections.map((s) => {
            const active = s.match(pathname);
            return (
              <Button
                key={s.href}
                {...tourMark(s.key)}
                component={Link}
                href={s.href}
                aria-current={active ? "page" : undefined}
                sx={{
                  px: 1.5,
                  minWidth: 0,
                  color: active ? colors.primary : colors.onSurfaceVariant,
                  bgcolor: active ? colors.accentLow : "transparent",
                  "&:hover": { bgcolor: active ? "#dcecef" : "rgba(0,0,0,0.04)" },
                }}
              >
                {t.header.sections[s.key]}
              </Button>
            );
          })}
        </Box>
        {user && (
          <Typography
            variant="body2"
            sx={{ display: { xs: "none", sm: "block" }, fontWeight: 500 }}
            noWrap
          >
            {user.firstName} {user.lastName}
          </Typography>
        )}
        {(!user?.hub || user.songsHub) && <Tooltip title={t.header.settings}>
          <IconButton
            {...tourMark(user?.songsHub ? "hub-settings" : "settings")}
            component={Link}
            href="/settings"
            aria-label={t.header.settings}
            aria-current={onSettings ? "page" : undefined}
            sx={{ color: onSettings ? colors.primary : colors.onSurface }}
          >
            <SettingsOutlinedIcon />
          </IconButton>
        </Tooltip>}
        {canLogOut && <Tooltip title={t.header.logout}>
          <IconButton onClick={handleLogout} disabled={loggingOut} aria-label={t.header.logout} sx={{ display: { xs: "inline-flex", sm: "none" } }}>
            <LogoutIcon />
          </IconButton>
        </Tooltip>}
        {canLogOut && <Button
          onClick={handleLogout}
          disabled={loggingOut}
          sx={{
            display: { xs: "none", sm: "inline-flex" },
            color: colors.onSurface,
            "&:hover": { color: colors.primary, backgroundColor: "transparent" },
          }}
        >
          {t.header.logout}
        </Button>}
        {user?.songsHub && <TurnOffButton />}
      </Toolbar>
    </AppBar>
  );
}
