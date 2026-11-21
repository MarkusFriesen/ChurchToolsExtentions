import { redirect } from "next/navigation";

/** The file list is part of /settings now (grouped by status); keeps old links working. */
export default function SettingsFilesPage() {
  redirect("/settings");
}
