"use client";

import { useState } from "react";
import Image from "next/image";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import { logout } from "@/lib/client/api";
import { branding } from "@/lib/branding";
import { colors } from "@/theme";
import type { SessionUser } from "@/lib/types";

export default function AppHeader({ user }: { user: SessionUser }) {
  const [loggingOut, setLoggingOut] = useState(false);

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
      <Toolbar sx={{ height: 64, gap: { xs: 1.5, sm: 2 }, px: { xs: 2, sm: 3 } }}>
        <Image
          src="/fecg-logo.png"
          alt={branding.churchShortName}
          width={80}
          height={40}
          priority
          style={{ height: 40, width: "auto" }}
        />
        <Box sx={{ width: "1px", height: 28, bgcolor: "rgba(0,0,0,0.12)" }} />
        <Typography
          variant="h6"
          component="h1"
          sx={{ flexGrow: 1, fontSize: { xs: "1.05rem", sm: "1.25rem" } }}
          noWrap
        >
          Songs
          <Box
            component="span"
            sx={{ display: { xs: "none", sm: "inline" }, fontWeight: 400, color: "text.secondary" }}
          >
            {" – "}
            {branding.appName}
          </Box>
        </Typography>
        <Typography
          variant="body2"
          sx={{ display: { xs: "none", sm: "block" }, fontWeight: 500 }}
          noWrap
        >
          {user.firstName} {user.lastName}
        </Typography>
        <Button
          onClick={handleLogout}
          disabled={loggingOut}
          sx={{
            color: colors.onSurface,
            "&:hover": { color: colors.primary, backgroundColor: "transparent" },
          }}
        >
          Abmelden
        </Button>
      </Toolbar>
    </AppBar>
  );
}
