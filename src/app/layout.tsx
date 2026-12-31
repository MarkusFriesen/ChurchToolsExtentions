import type { Metadata, Viewport } from "next";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import ServiceWorker from "@/components/ServiceWorker";
import { APP_NAME } from "@/lib/appName";
import Providers from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: APP_NAME,
  description: "The songs of the services with chords, and as PDFs to download.",
  applicationName: APP_NAME,
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  icons: { icon: [{ url: "/icon.png" }, { url: "/icon-192.png", sizes: "192x192" }], apple: "/apple-touch-icon.png" },
  // Next writes only mobile-web-app-capable; older iOS versions need the apple- name for a full-screen launch
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Chrome offers installing once per page load, possibly before the app has started: keep the offer for the
// install button (src/lib/client/pwa.ts).
const keepInstallOffer =
  "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__songsInstall=e});";

// Static on purpose (the Live page must stay static for the offline app), so the language cannot be read here: the
// pages wrap themselves in I18nProvider, which also sets <html lang>.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: keepInstallOffer }} />
      </head>
      <body>
        <AppRouterCacheProvider>
          <Providers>{children}</Providers>
        </AppRouterCacheProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
