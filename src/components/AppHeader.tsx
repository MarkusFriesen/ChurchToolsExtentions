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
import { logout } from "@/lib/client/api";
import { tourMark } from "@/lib/client/tourSteps";
import { branding } from "@/lib/branding";
import { colors } from "@/theme";
import type { SessionUser } from "@/lib/types";
import { useT } from "@/i18n/client";

/** The app's two sections: the PDF/SongBeamer download and the Live chord sheets. */
const SECTIONS = [
  { href: "/", key: "download", match: (p: string) => p === "/" },
  { href: "/live", key: "live", match: (p: string) => p.startsWith("/live") },
] as const;
/** In the offline hub only Live works; its own page opens only on its computer. */
const HUB_SECTION = { href: "/hub", key: "hub", match: (p: string) => p.startsWith("/hub") } as const;

/** `user` is null in the Live section while the device is offline and does not know who is logged in. */
export default function AppHeader({ user }: { user: SessionUser | null }) {
  const t = useT();
  const [loggingOut, setLoggingOut] = useState(false);
  const pathname = usePathname();
  const sections = !user?.hub ? SECTIONS : [SECTIONS[1], ...(user.hub === "computer" ? [HUB_SECTION] : [])];
  const onSettings = pathname.startsWith("/settings");

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      // Navigate to the login page regardless; an invalid session is redirected anyway.
    }
    // Hard navigation on purpose: resets all client state.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }

  return (
    <AppBar position="sticky">
      <Toolbar sx={{ height: 64, gap: { xs: 1, sm: 2 }, px: { xs: 1.5, sm: 3 } }}>
        <Link href="/" aria-label={t.header.home} style={{ display: "flex", flexShrink: 0 }}>
          <Image
            src="/icon-192.png"
            alt="Songs"
            width={40}
            height={40}
            priority
            style={{ height: 40, width: 40, borderRadius: 8 }}
          />
        </Link>
        <Box sx={{ width: "1px", height: 28, bgcolor: "rgba(0,0,0,0.12)", flexShrink: 0 }} />
        <Typography
          variant="h6"
          component="h1"
          sx={{ display: { xs: "none", md: "block" }, fontSize: "1.25rem" }}
          noWrap
        >
          Songs
          <Box component="span" sx={{ fontWeight: 400, color: "text.secondary" }}>
            {" – "}
            {branding.appName}
          </Box>
        </Typography>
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
        {!user?.hub && <Tooltip title={t.header.settings}>
          <IconButton
            {...tourMark("settings")}
            component={Link}
            href="/settings"
            aria-label={t.header.settings}
            aria-current={onSettings ? "page" : undefined}
            sx={{ color: onSettings ? colors.primary : colors.onSurface }}
          >
            <SettingsOutlinedIcon />
          </IconButton>
        </Tooltip>}
        {user?.hub !== "computer" && <Tooltip title={t.header.logout}>
          <IconButton onClick={handleLogout} disabled={loggingOut} aria-label={t.header.logout} sx={{ display: { xs: "inline-flex", sm: "none" } }}>
            <LogoutIcon />
          </IconButton>
        </Tooltip>}
        {user?.hub !== "computer" && <Button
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
      </Toolbar>
    </AppBar>
  );
}
