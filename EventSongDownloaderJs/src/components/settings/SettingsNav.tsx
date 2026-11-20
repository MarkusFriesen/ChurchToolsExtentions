"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";

const TABS = [
  { href: "/settings", label: "Synchronisierung" },
  { href: "/settings/files", label: "Dateien" },
] as const;

export default function SettingsNav() {
  const pathname = usePathname();
  const active = TABS.find((tab) => tab.href === pathname)?.href ?? false;

  return (
    <Box sx={{ mb: { xs: 2, sm: 3 } }}>
      <Button component={Link} href="/" startIcon={<ArrowBackIcon />} size="small" sx={{ mb: 1, ml: -1 }}>
        Zurück zur Liederauswahl
      </Button>
      <Typography variant="h5" component="h2" sx={{ mb: 1 }}>
        Einstellungen
      </Typography>
      <Tabs value={active} aria-label="Bereiche der Einstellungen" sx={{ borderBottom: 1, borderColor: "divider" }}>
        {TABS.map((tab) => (
          <Tab key={tab.href} label={tab.label} value={tab.href} component={Link} href={tab.href} />
        ))}
      </Tabs>
    </Box>
  );
}
