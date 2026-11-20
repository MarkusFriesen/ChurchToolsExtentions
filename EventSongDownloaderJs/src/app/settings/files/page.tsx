import type { Metadata } from "next";
import SongFileBrowser from "@/components/settings/SongFileBrowser";

export const metadata: Metadata = {
  title: "Liederdateien – Event Song Downloader",
};

export default function SettingsFilesPage() {
  return <SongFileBrowser />;
}
