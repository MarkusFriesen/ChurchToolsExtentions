import type { Metadata } from "next";
import SyncPage from "@/components/settings/SyncPage";

export const metadata: Metadata = {
  title: "Liedersynchronisierung – Event Song Downloader",
};

export default function SettingsPage() {
  return <SyncPage />;
}
