"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Snackbar from "@mui/material/Snackbar";
import type { CueMismatch } from "@/hooks/live/useClickCues";
import { useT } from "@/i18n/client";
import type { CueSection } from "@/lib/pageCue";

const SHOWN_MS = 9000;
/** So many missing sections are named, the others are counted. */
const NAMED = 5;

interface CueNoticeProps {
  mismatch: CueMismatch | null;
  onClose: () => void;
}

/**
 * Says at the start of a song which sections of the click track are not in its chord sheet, so nobody waits for the
 * page to turn there. It takes no focus: the hidden text field keeps the keys of the footswitch (KeySink), also after
 * a tap on the close button (onRootClick in usePageTurner).
 */
export default function CueNotice({ mismatch, onClose }: CueNoticeProps) {
  const { live: { cue: t } } = useT();
  const nameOf = ({ kind, n }: CueSection) => (n === undefined ? t.sections[kind] : `${t.sections[kind]} ${n}`);
  const list = (missing: CueSection[]) =>
    t.someMissing(missing.slice(0, NAMED).map(nameOf).join(", "), Math.max(0, missing.length - NAMED));
  const text = mismatch && (mismatch.missing === "all" ? t.noneMatch : list(mismatch.missing));

  // the live region is always there, so that screen readers announce what appears in it
  return (
    <Box aria-live="polite">
      <Snackbar
        key={mismatch?.play}
        open={mismatch !== null}
        autoHideDuration={SHOWN_MS}
        // the page may never have had the focus (a tablet that only follows): the time runs all the same
        disableWindowBlurListener
        onClose={(_, reason) => { if (reason !== "clickaway") onClose(); }}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        // above the bar with the arrows
        sx={{ bottom: "calc(56px + env(safe-area-inset-bottom)) !important" }}
      >
        {text ? (
          <Alert
            severity="info"
            variant="filled"
            role="presentation"
            onClose={onClose}
            sx={{ maxWidth: 560, maxHeight: "30dvh", overflow: "auto" }}
          >
            {text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Box>
  );
}
