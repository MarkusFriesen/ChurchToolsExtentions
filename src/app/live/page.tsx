import { Suspense } from "react";
import type { Metadata } from "next";
import LinearProgress from "@mui/material/LinearProgress";
import LiveApp from "@/components/live/LiveApp";
import Splash from "@/components/live/Splash";
import { APP_NAME } from "@/lib/appName";

export const metadata: Metadata = {
  title: `Live – ${APP_NAME}`,
};

/**
 * Static on purpose: the service worker keeps this page on the device, so the installed app opens Live without
 * network. The login is checked in the browser (LiveApp), not here.
 */
export default function LivePage() {
  return (
    <>
      <Splash />
      <Suspense fallback={<LinearProgress />}>
        <LiveApp />
      </Suspense>
    </>
  );
}
