import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import AppHeader from "@/components/AppHeader";
import LoginScreen from "@/components/login/LoginScreen";
import TourProvider from "@/components/tour/TourProvider";
import SongDownloader from "@/components/SongDownloader";
import { getCurrentUser } from "@/lib/server/auth";
import { getBranding } from "@/lib/server/branding";
import { I18nProvider } from "@/i18n/client";
import { getLocaleInfo, getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { pageTitles } = (await getMessages()).header;
  return { title: (await getCurrentUser()) ? pageTitles.download : pageTitles.login };
}

export default async function Home() {
  const user = await getCurrentUser();
  // downloads need ChurchTools, which only the hub's own computer has
  if (user?.hub === "device") redirect("/live");
  if (user?.hub && !user.churchTools) redirect("/hub"); // which asks for the address if it is missing
  if (user?.churchTools === "signedOut") redirect("/login");
  // shown right here: a redirect to /login would cost everyone who is not signed in another round trip
  if (!user) return <LoginScreen returnPath="/" />;
  // the church's name as its ChurchTools instance (or CHURCH_NAME) gives it; cached in memory
  const { churchShortName } = await getBranding();
  const i18n = await getLocaleInfo();
  const t = await getMessages();

  return (
    <I18nProvider initial={i18n}>
    <TourProvider userId={user.id}>
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AppHeader user={user} />
      <Container maxWidth="md" component="main" sx={{ flexGrow: 1 }}>
        <Box sx={{ py: { xs: 2, sm: 4 } }}>
          <Suspense fallback={<LinearProgress />}>
            <SongDownloader />
          </Suspense>
        </Box>
      </Container>
      <Box
        component="footer"
        sx={{
          bgcolor: "#1a1a1a",
          color: "rgba(255,255,255,0.75)",
          py: 2,
          px: 2,
          display: "flex",
          justifyContent: "center",
          flexWrap: "wrap",
          gap: 2,
        }}
      >
        {churchShortName && (
          <Typography variant="body2">
            © {new Date().getFullYear()} {churchShortName}
          </Typography>
        )}
        <Typography variant="body2">
          {t.download.footer.madeWith}{" "}
          <Box component="span" role="img" aria-label={t.download.footer.love} sx={{ color: "#e5484d" }}>
            ❤
          </Box>{" "}
          {t.download.footer.by}
        </Typography>
      </Box>
    </Box>
    </TourProvider>
    </I18nProvider>
  );
}
