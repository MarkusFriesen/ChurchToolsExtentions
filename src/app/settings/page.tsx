import type { Metadata } from "next";
import SyncPage from "@/components/settings/SyncPage";
import { getMessages } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getMessages()).header.pageTitles.settings };
}

export default function SettingsPage() {
  return <SyncPage />;
}
