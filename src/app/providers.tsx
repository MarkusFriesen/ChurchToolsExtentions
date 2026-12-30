"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import TurnedOff from "@/components/hub/TurnedOff";
import { I18nProvider } from "@/i18n/client";
import { useTurnedOff } from "@/lib/client/turnedOff";
import theme from "@/theme";

export default function Providers({ children }: { children: ReactNode }) {
  const off = useTurnedOff();
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* the language (texts, date formats) is provided per page by I18nProvider (src/i18n/client.tsx) */}
      {off ? <I18nProvider><TurnedOff /></I18nProvider> : children}
    </ThemeProvider>
  );
}
