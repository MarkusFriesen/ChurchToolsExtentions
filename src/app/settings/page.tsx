import type { Metadata } from "next";
import HubSettingsPage from "@/components/hub/HubSettingsPage";
import SyncPage from "@/components/settings/SyncPage";
import { getMessages } from "@/i18n/server";
import { getCurrentUser } from "@/lib/server/auth";
import { askLauncher } from "@/lib/server/hub/launcher";

export async function generateMetadata(): Promise<Metadata> {
  const { header: { pageTitles } } = await getMessages();
  return { title: (await getCurrentUser())?.hub ? pageTitles.hubSettings : pageTitles.settings };
}

/** The song synchronization; on the hub computer the settings of Songs Hub instead. */
export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user?.hub) return <SyncPage />;
  if (!user.songsHub) return null; // the layout sends everybody else away
  return <HubSettingsPage settings={await askLauncher({ ask: "settings" }).catch(() => null)} />;
}
