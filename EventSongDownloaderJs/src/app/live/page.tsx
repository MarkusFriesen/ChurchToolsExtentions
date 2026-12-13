import { Suspense } from "react";
import type { Metadata } from "next";
import LinearProgress from "@mui/material/LinearProgress";
import LiveApp from "@/components/live/LiveApp";

export const metadata: Metadata = {
  title: "Live – Songs",
};

/**
 * Static on purpose: the service worker keeps this page on the device, so the installed app opens Live without
 * network. The login is checked in the browser (LiveApp), not here.
 */
export default function LivePage() {
  return (
    <Suspense fallback={<LinearProgress />}>
      <LiveApp />
    </Suspense>
  );
}
