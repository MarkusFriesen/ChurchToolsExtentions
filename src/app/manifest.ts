import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/appName";

// The installed app starts in the Live section (chord sheets, works offline); Download and the settings are
// one tap away in the header. The texts are English: the browser fetches the manifest without cookies (so without
// the language chosen in the settings), and the service worker serves it cache-first from its install on.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: APP_NAME,
    short_name: APP_NAME,
    description: "The songs of the services with chords, and as PDFs to download.",
    lang: "en",
    dir: "ltr",
    categories: ["music", "utilities"],
    start_url: "/live",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f3f3f3",
    theme_color: "#ffffff",
    launch_handler: { client_mode: ["focus-existing", "auto"] },
    prefer_related_applications: false,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
