import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Box from "@mui/material/Box";
import LoginForm from "@/components/LoginForm";
import { getBranding, getLogo } from "@/lib/server/branding";
import { getConfig } from "@/lib/server/config";
import { getCurrentUser } from "@/lib/server/auth";
import { safeReturnPath } from "@/lib/returnPath";

export const metadata: Metadata = {
  title: "Anmelden – Event Song Downloader",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const returnPath = safeReturnPath(typeof next === "string" ? next : null);
  const user = await getCurrentUser();
  if (user) redirect(returnPath);

  // both are cached in memory, so this is cheap after the first request
  const [{ churchName }, logo] = await Promise.all([getBranding(), getLogo()]);

  let churchToolsUrl: string | null = null;
  try {
    churchToolsUrl = getConfig().churchToolsUrl.replace(/\/+$/, "");
  } catch {
    // Config missing: hide the ChurchTools links.
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        bgcolor: "background.default",
      }}
    >
      <LoginForm returnPath={returnPath} churchToolsUrl={churchToolsUrl} churchName={churchName} hasLogo={logo !== null} />
    </Box>
  );
}
