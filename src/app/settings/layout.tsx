import { redirect } from "next/navigation";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import AppHeader from "@/components/AppHeader";
import TourProvider from "@/components/tour/TourProvider";
import { getCurrentUser } from "@/lib/server/auth";
import { isHubMode } from "@/lib/server/config";
import { I18nProvider } from "@/i18n/client";
import { getLocaleInfo } from "@/i18n/server";

export default async function SettingsLayout({ children }: LayoutProps<"/settings">) {
  if (isHubMode()) redirect("/live"); // everything here needs ChurchTools
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const i18n = await getLocaleInfo();

  return (
    <I18nProvider initial={i18n}>
    <TourProvider userId={user.id}>
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AppHeader user={user} />
      <Container maxWidth="lg" component="main" sx={{ flexGrow: 1, py: { xs: 2, sm: 3 }, pb: { xs: 6, sm: 8 } }}>
        {children}
      </Container>
    </Box>
    </TourProvider>
    </I18nProvider>
  );
}
