"use client";

import { useState } from "react";
import Box from "@mui/material/Box";

/** The logo of the church, as set in ChurchTools; nothing if it cannot be loaded. */
export default function ChurchLogo({ churchName }: { churchName: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;

  return (
    <Box
      sx={{
        width: 64,
        height: 64,
        mx: "auto",
        mb: 1.5,
        border: "1px solid #e5e7eb",
        borderRadius: "8px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 0.75,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/api/branding/logo"
        alt={churchName}
        onError={() => setFailed(true)}
        style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
      />
    </Box>
  );
}
