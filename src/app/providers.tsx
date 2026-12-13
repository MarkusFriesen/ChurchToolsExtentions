"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import theme from "@/theme";

export default function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* the language (texts, date formats) is provided per page by I18nProvider (src/i18n/client.tsx) */}
      {children}
    </ThemeProvider>
  );
}
