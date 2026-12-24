"use client";

import LanguageSelect from "@/components/LanguageSelect";
import { useT } from "@/i18n/client";
import SettingsSection from "./SettingsSection";

/** The language of the UI; on top, as every user may change it (the synchronization below may be unavailable). */
export default function LanguageSection() {
  const { common } = useT();
  return (
    <SettingsSection headingId="language-heading" title={common.language}>
      <LanguageSelect />
    </SettingsSection>
  );
}
