"use client";

import Image from "next/image";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import Typography from "@mui/material/Typography";
import { branding } from "@/lib/branding";
import { useT } from "@/i18n/client";
import ChurchLogo from "./ChurchLogo";
import LoginForm from "./LoginForm";

interface LoginCardProps {
  /** Path of this app to open after the login (checked on the server). */
  returnPath: string;
  churchToolsUrl: string | null;
  churchName: string;
  /** Decided on the server, so a missing logo never renders a broken image (even before hydration). */
  hasLogo: boolean;
}

const CARD_SX = {
  bgcolor: "#ffffff",
  border: "1px solid #e5e7eb",
  borderRadius: "8px",
  boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
  overflow: "hidden",
};

const APP_NAME_SX = {
  textAlign: "center",
  color: "text.secondary",
  letterSpacing: "0.08em",
  fontWeight: 600,
  m: 0,
  mb: 1.5,
};

/** The login page's content: app, ChurchTools and church names around the login form. */
export default function LoginCard({ returnPath, churchToolsUrl, churchName, hasLogo }: LoginCardProps) {
  const { login: { form: t } } = useT();

  return (
    <Box sx={{ width: "100%", maxWidth: 400 }}>
      <Typography variant="overline" component="p" sx={APP_NAME_SX}>{branding.appName}</Typography>
      <Box sx={CARD_SX}>
        <Box sx={{ p: 2.5, display: "flex", justifyContent: "center" }}>
          <Image
            src="/churchtools-logo.png"
            alt="ChurchTools"
            width={250}
            height={41}
            priority
            style={{ width: 250, maxWidth: "100%", height: "auto" }}
          />
        </Box>
        <Divider />
        <Box sx={{ p: { xs: 2.5, sm: 3 } }}>
          {hasLogo && <ChurchLogo churchName={churchName} />}
          <Typography
            variant="subtitle1"
            component="h1"
            sx={{ textAlign: "center", fontWeight: 700, lineHeight: 1.3, mb: 2.5 }}
          >
            {churchName}
          </Typography>
          <LoginForm returnPath={returnPath} churchToolsUrl={churchToolsUrl} />
        </Box>
      </Box>
      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ display: "block", mt: 2, textAlign: "center" }}
      >
        {t.privacyNote}
      </Typography>
    </Box>
  );
}
