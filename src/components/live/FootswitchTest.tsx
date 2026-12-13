"use client";

import { useEffect, useRef, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/Close";
import { colors } from "@/theme";
import { useI18n } from "@/i18n/client";

interface FootswitchTestProps {
  open: boolean;
  onClose: () => void;
}

interface Entry {
  id: number;
  time: string;
  text: string;
}

const MEDIA_ACTIONS: MediaSessionAction[] = ["play", "pause", "nexttrack", "previoustrack", "seekforward", "seekbackward", "stop"];

/** A second of near silence as a WAV data URL: playing it makes the page the "Now Playing" app for media keys. */
function silentWav(): string {
  const rate = 8000;
  const samples = rate;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const ascii = (at: number, s: string) => { for (let i = 0; i < s.length; i++) bytes[at + i] = s.charCodeAt(i); };
  ascii(0, "RIFF"); view.setUint32(4, 36 + samples, true); ascii(8, "WAVE");
  ascii(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  ascii(36, "data"); view.setUint32(40, samples, true);
  // 8-bit PCM: 128 is silence; a tiny wobble keeps iOS from treating it as no audio at all
  for (let i = 0; i < samples; i++) bytes[44 + i] = 128 + (i % 2);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return `data:audio/wav;base64,${btoa(binary)}`;
}

/**
 * Shows every input that reaches the page (keys, clicks and touches with their position, scroll wheel, media keys),
 * to find out what a page turner sends. It stays open on touches, so it also records page turners that tap or swipe.
 */
export default function FootswitchTest({ open, onClose }: FootswitchTestProps) {
  const { t: { live: { footswitchTest: t } }, intlTag } = useI18n();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [mediaOn, setMediaOn] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const nextId = useRef(0);

  useEffect(() => {
    if (!open) return;
    const add = (text: string) => {
      const time = new Date().toLocaleTimeString(intlTag);
      const id = nextId.current++;
      setEntries((list) => [{ id, time, text }, ...list].slice(0, 30));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key === " " ? t.space : e.key || "?";
      add(t.keyEntry(e.type === "keydown", key, e.code || "–", e.keyCode));
    };
    const onPointer = (e: PointerEvent) => {
      const kind = e.pointerType === "mouse" ? t.mouse : e.pointerType === "pen" ? t.pen : t.touch;
      add(t.pointerEntry(kind, Math.round(e.clientX), Math.round(e.clientY), e.button));
    };
    const onWheel = (e: WheelEvent) => add(t.wheelEntry(Math.round(e.deltaX), Math.round(e.deltaY)));
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("wheel", onWheel, { capture: true, passive: true });

    const session = "mediaSession" in navigator ? navigator.mediaSession : null;
    if (session) {
      for (const action of MEDIA_ACTIONS) {
        try { session.setActionHandler(action, () => add(t.mediaKeyEntry(action))); } catch { /* not supported here */ }
      }
    }
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("wheel", onWheel, true);
      if (session) for (const action of MEDIA_ACTIONS) { try { session.setActionHandler(action, null); } catch { /* ignore */ } }
    };
  }, [open, t, intlTag]);

  // stop the silent audio with the test
  useEffect(() => {
    if (open) return;
    audioRef.current?.pause();
    audioRef.current = null;
    setMediaOn(false);
  }, [open]);

  const startMedia = async () => {
    const audio = new Audio(silentWav());
    audio.loop = true;
    audioRef.current = audio;
    try {
      await audio.play();
      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.mediaTitle, artist: "Songs" });
        navigator.mediaSession.playbackState = "playing";
      }
      setMediaOn(true);
    } catch (err) {
      setEntries((list) => [{ id: nextId.current++, time: "", text: t.mediaUnavailable(err instanceof Error ? err.message : String(err)) }, ...list]);
    }
  };

  return (
    <Dialog
      open={open}
      // only the close button ends the test: a page turner may send Escape or touches
      onClose={() => {}}
      fullScreen
      aria-labelledby="footswitch-test-title"
    >
      <DialogTitle id="footswitch-test-title" sx={{ display: "flex", alignItems: "center", gap: 1, pr: 1 }}>
        <Box sx={{ flex: 1 }}>{t.title}</Box>
        <IconButton onClick={onClose} aria-label={t.close}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {t.intro}
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mb: 2 }}>
          <Button variant={mediaOn ? "contained" : "outlined"} onClick={startMedia} disabled={mediaOn}>
            {mediaOn ? t.mediaOn : t.mediaOff}
          </Button>
          <Typography variant="caption" color="text.secondary">
            {t.mediaHint}
          </Typography>
          <Button size="small" onClick={() => setEntries([])} disabled={!entries.length}>{t.clear}</Button>
        </Box>
        <Box component="label" sx={{ display: "block", mb: 2 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
            {t.fieldLabel}
          </Typography>
          <Box
            component="input"
            type="text"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={t.placeholder}
            sx={{ width: "100%", maxWidth: 360, font: "inherit", fontSize: 16, px: 1.5, py: 1, border: `1px solid ${colors.outlineVariant}`, borderRadius: "10px" }}
          />
        </Box>
        {entries.length === 0 ? (
          <Alert severity="info">{t.empty}</Alert>
        ) : (
          <Box component="ol" aria-live="polite" sx={{ listStyle: "none", m: 0, p: 0, border: `1px solid ${colors.outlineVariant}`, borderRadius: "12px", overflow: "hidden" }}>
            {entries.map((e) => (
              <Box component="li" key={e.id} sx={{ display: "flex", gap: 1.5, px: 1.5, py: 0.75, borderTop: `1px solid ${colors.surfaceContainer}`, "&:first-of-type": { borderTop: "none", fontWeight: 600 } }}>
                <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>{e.time}</Typography>
                <Typography variant="body2" sx={{ fontWeight: "inherit" }}>{e.text}</Typography>
              </Box>
            ))}
          </Box>
        )}
      </DialogContent>
    </Dialog>
  );
}
