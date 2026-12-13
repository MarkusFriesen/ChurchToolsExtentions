import type { MetadataRoute } from "next";

// The installed app starts in the Live section (chord sheets, works offline); Download and the settings are
// one tap away in the header.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Songs – FECG Trossingen",
    short_name: "Songs",
    description: "Die Lieder der Gottesdienste mit Akkorden, und als PDF zum Herunterladen.",
    lang: "de",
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
