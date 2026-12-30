"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useT } from "@/i18n/client";
import { setAutostart } from "@/lib/client/hubApi";

/** Asks once whether Songs Hub starts with the computer, where no installer has done it (macOS). */
export default function AskAutostart() {
  const { hub: { settings: t } } = useT();
  const router = useRouter();
  const [answered, setAnswered] = useState(false);
  // not saved: it asks again when the page is opened the next time
  const answer = (on: boolean) => setAutostart(on).then(() => router.refresh(), () => undefined);
  return (
    <ConfirmDialog
      confirmation={answered ? null : {
        title: t.autostart, text: t.askAutostart, confirmLabel: t.yes, cancelLabel: t.no,
        run: () => answer(true), refuse: () => answer(false),
      }}
      onClose={() => setAnswered(true)}
    />
  );
}
