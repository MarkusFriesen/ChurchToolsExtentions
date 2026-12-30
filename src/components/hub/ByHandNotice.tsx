"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import { useByHandSong } from "@/hooks/hub/useByHandSong";
import { useT } from "@/i18n/client";

/** While a song without sections in its click track plays: that nothing turns by itself. Also as a notification. */
export default function ByHandNotice() {
  const { hub: { page: { byHand: t } } } = useT();
  const song = useByHandSong(({ play, title }) => {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    // one with the same tag takes the place of the other: the page may be open twice
    const notification = new Notification(title, { body: t.text, tag: play });
    notification.onclick = () => window.focus();
  });
  return (
    <Box role="status">
      {song && (
        <Alert severity="warning" role="presentation" sx={{ mb: 2, fontSize: "1.1rem" }}>
          <b>{song.title}</b> · {t.text}
        </Alert>
      )}
    </Box>
  );
}
