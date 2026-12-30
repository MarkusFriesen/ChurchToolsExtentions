import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Box from "@mui/material/Box";
import AppHeader from "@/components/AppHeader";
import JoinCard from "@/components/hub/JoinCard";
import LoginCard from "@/components/login/LoginCard";
import { getBranding, getLogo } from "@/lib/server/branding";
import { getConfig, isHubMode } from "@/lib/server/config";
import { getCurrentUser } from "@/lib/server/auth";
import { safeReturnPath } from "@/lib/returnPath";
import { I18nProvider } from "@/i18n/client";
import { getLocaleInfo, getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).header.pageTitles.login };
}

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, problem } = await searchParams;
  const returnPath = safeReturnPath(typeof next === "string" ? next : null);
  const user = await getCurrentUser();
  const signedOut = user?.churchTools === "signedOut";
  if (user && !signedOut) redirect(returnPath);

  if (isHubMode() && !user) {
    return (
      <Box sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", p: 2 }}>
        <I18nProvider initial={await getLocaleInfo()}>
          <JoinCard returnPath={returnPath} problem={problem === "code" || problem === "attempts" ? problem : null} />
        </I18nProvider>
      </Box>
    );
  }

  // both are cached in memory, so this is cheap after the first request
  const [{ churchName }, logo, i18n] = await Promise.all([getBranding(), getLogo(), getLocaleInfo()]);

  let churchToolsUrl: string | null = null;
  try {
    churchToolsUrl = getConfig().churchToolsUrl.replace(/\/+$/, "");
  } catch {
    // Config missing: hide the ChurchTools links.
  }

  return (
    <I18nProvider initial={i18n}>
      <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column", bgcolor: "background.default" }}>
        {/* the hub works without signing in, too: the way back to it */}
        {user && <AppHeader user={user} />}
        <Box component="main" sx={{ flexGrow: 1, display: "flex", alignItems: "center", justifyContent: "center", p: 2 }}>
          <LoginCard
            returnPath={returnPath}
            churchToolsUrl={churchToolsUrl}
            churchName={churchName}
            hasLogo={logo !== null}
          />
        </Box>
      </Box>
    </I18nProvider>
  );
}
