"use client";

import { useEffect } from "react";
import { startPwa } from "@/lib/client/pwa";

/**
 * Registers the service worker (production only), which keeps the app's files on the device so the Live section
 * opens without network, and keeps the install offer and update checks running. See src/lib/client/pwa.ts.
 */
export default function ServiceWorker() {
  useEffect(() => { startPwa(); }, []);
  return null;
}
