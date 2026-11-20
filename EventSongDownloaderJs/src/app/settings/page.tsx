import type { Metadata } from "next";
import SyncSettingsPanel from "@/components/settings/SyncSettingsPanel";

export const metadata: Metadata = {
  title: "Einstellungen – Event Song Downloader",
};

export default function SettingsPage() {
  return <SyncSettingsPanel />;
}
