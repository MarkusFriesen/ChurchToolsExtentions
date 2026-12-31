import Box from "@mui/material/Box";
import AppHeader from "@/components/AppHeader";
import JoinCard from "@/components/hub/JoinCard";
import { I18nProvider } from "@/i18n/client";
import { getLocaleInfo } from "@/i18n/server";
import { getBranding, getLogo } from "@/lib/server/branding";
import { getConfig, isHubMode } from "@/lib/server/config";
import type { SessionUser } from "@/lib/types";
import LoginCard from "./LoginCard";

interface LoginScreenProps {
  /** Path of this app to open after the login (checked on the server). */
  returnPath: string;
  /** Only on the hub's own computer, which can be used without signing in to ChurchTools. */
  user?: SessionUser | null;
  /** Why the offline hub refused the pairing code. */
  problem?: "code" | "attempts" | null;
}

/** The ChurchTools address for the links below the form; null (no links) if the configuration is missing. */
function getChurchToolsUrl(): string | null {
  try {
    return getConfig().churchToolsUrl.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** The whole sign-in page: at /login, and at / for someone who is not signed in. */
export default async function LoginScreen({ returnPath, user = null, problem = null }: LoginScreenProps) {
  const i18n = await getLocaleInfo();

  if (isHubMode() && !user) {
    return (
      <Box
        component="main"
        sx={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", p: 2 }}
      >
        <I18nProvider initial={i18n}>
          <JoinCard returnPath={returnPath} problem={problem} />
        </I18nProvider>
      </Box>
    );
  }

  // both are cached in memory, so this is cheap after the first request
  const [{ churchName }, logo] = await Promise.all([getBranding(), getLogo()]);

  return (
    <I18nProvider initial={i18n}>
      <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column", bgcolor: "background.default" }}>
        {/* the hub works without signing in, too: the way back to it */}
        {user && <AppHeader user={user} />}
        <Box component="main" sx={{ flexGrow: 1, display: "flex", alignItems: "center", justifyContent: "center", p: 2 }}>
          <LoginCard
            returnPath={returnPath}
            churchToolsUrl={getChurchToolsUrl()}
            churchName={churchName}
            hasLogo={logo !== null}
          />
        </Box>
      </Box>
    </I18nProvider>
  );
}
