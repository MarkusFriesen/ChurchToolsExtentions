"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import IconButton from "@mui/material/IconButton";
import Popover from "@mui/material/Popover";
import Typography from "@mui/material/Typography";
import TextDecreaseIcon from "@mui/icons-material/TextDecrease";
import TextIncreaseIcon from "@mui/icons-material/TextIncrease";
import { keyName } from "@/lib/chordpro/music";
import type { LiveSyncStatus } from "@/lib/client/useLiveSync";
import type { PreparedSong, ResolvedKeys } from "@/lib/chordpro/sheet";
import type { LiveSong } from "@/lib/liveTypes";
import { colors } from "@/theme";

interface SongSettingsProps {
  anchorEl: HTMLElement | null;
  song: LiveSong | null;
  prepared: PreparedSong | null;
  keys: ResolvedKeys | null;
  textSize: number;
  canShrink: boolean;
  canGrow: boolean;
  onTextSize: (step: -1 | 1) => void;
  /** "Seite synchronisieren" (Live sync): the switch, its connection and the others following along. */
  sync: { on: boolean; status: LiveSyncStatus; others: string[]; onChange: (on: boolean) => void };
  /** Opens the footswitch test (FootswitchTest). */
  onTestFootswitch: () => void;
  onClose: () => void;
}

/** Tempo and time of a song: from its ChordPro file, else from ChurchTools. */
export function songTempo(song: LiveSong, prepared: PreparedSong | null) {
  const meta = prepared?.song.meta;
  return {
    tempo: meta?.tempo || (song.bpm ? String(song.bpm) : ""),
    time: meta?.time || song.beat || "",
  };
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600 }}>{children}</Typography>
    </>
  );
}

/**
 * The settings menu of the song view: the text size and the details of the song on screen (title, authors,
 * arrangement, key and capo, tempo, copyright).
 */
export default function SongSettings({
  anchorEl, song, prepared, keys, textSize, canShrink, canGrow, onTextSize, onTestFootswitch, sync, onClose,
}: SongSettingsProps) {
  const meta = prepared?.song.meta;
  const german = prepared?.german ?? false;
  const authors = [...new Set([...(meta?.artists ?? []), ...(meta?.composers ?? []), ...(meta?.lyricists ?? [])])];
  const { tempo, time } = song ? songTempo(song, prepared) : { tempo: "", time: "" };
  const capo = keys && keys.semitones > 0 && prepared?.writtenKey ? keys.semitones : 0;

  return (
    <Popover
      open={!!anchorEl}
      anchorEl={anchorEl}
      onClose={onClose}
      disableRestoreFocus
      disableEnforceFocus
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
      slotProps={{ paper: { sx: { mt: 0.5, width: 340, maxWidth: "calc(100vw - 16px)", border: `1px solid ${colors.outlineVariant}` } } }}
    >
      <Box sx={{ p: 2 }}>
        <Typography variant="overline" color="text.secondary" component="h2">Schriftgröße</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <IconButton onClick={() => onTextSize(-1)} disabled={!canShrink} aria-label="Schrift kleiner">
            <TextDecreaseIcon />
          </IconButton>
          <Typography sx={{ minWidth: 48, textAlign: "center", fontWeight: 600 }} aria-live="polite">{textSize} px</Typography>
          <IconButton onClick={() => onTextSize(1)} disabled={!canGrow} aria-label="Schrift größer">
            <TextIncreaseIcon />
          </IconButton>
        </Box>
      </Box>

      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="overline" color="text.secondary" component="h2">Gemeinsam blättern</Typography>
        <FormControlLabel
          control={<Switch checked={sync.on} onChange={(e) => sync.onChange(e.target.checked)} />}
          label="Seite synchronisieren"
          sx={{ ml: -0.5 }}
        />
        <Typography variant="body2" color="text.secondary">
          Alle, die dieses Event offen haben und das eingeschaltet haben, sehen dieselbe Stelle: wer blättert,
          blättert für alle. Die Tonart bleibt pro Gerät.
        </Typography>
        {sync.on && (
          <Typography variant="body2" sx={{ mt: 0.75, fontWeight: 600 }} aria-live="polite">
            {sync.status === "live"
              ? sync.others.length
                ? `Verbunden mit ${sync.others.join(", ")}`
                : "Verbunden – noch niemand sonst."
              : sync.status === "offline"
                ? "Keine Verbindung – versucht es weiter."
                : "Verbinde …"}
          </Typography>
        )}
      </Box>

      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="overline" color="text.secondary" component="h2">Fußschalter</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Blättert nicht? Der Test zeigt, was das Pedal an die App sendet.
        </Typography>
        <Button variant="outlined" size="small" onClick={onTestFootswitch}>Fußschalter testen</Button>
      </Box>

      {song && (
        <>
          <Divider />
          <Box sx={{ p: 2 }}>
            <Typography variant="overline" color="text.secondary" component="h2">Lied</Typography>
            <Typography sx={{ fontWeight: 700, fontSize: "1.1rem", lineHeight: 1.25 }}>{meta?.title || song.title}</Typography>
            {meta?.subtitles.map((s) => <Typography key={s} variant="body2" color="text.secondary">{s}</Typography>)}
            {authors.length > 0 && <Typography variant="body2" color="text.secondary">{authors.join(", ")}</Typography>}
            <Box component="dl" sx={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 2, rowGap: 0.5, mt: 1.5, mb: 0 }}>
              {song.arrangement && <Row label="Arrangement">{song.arrangement}</Row>}
              {song.chordPro?.otherArrangement && <Row label="Akkorde aus">„{song.chordPro.arrangement}“</Row>}
              {keys ? <Row label="Tonart">{keyName(keys.key, german)}</Row> : song.key && <Row label="Tonart">{song.key}</Row>}
              {capo > 0 && prepared?.writtenKey && (
                <Row label="Capo">{capo} · Griffe {keyName(prepared.writtenKey, german)} (wie in der Datei)</Row>
              )}
              {tempo && <Row label="Tempo">{tempo} BPM</Row>}
              {time && <Row label="Takt">{time}</Row>}
              {meta?.album && <Row label="Album">{meta.album}{meta.year ? ` (${meta.year})` : ""}</Row>}
              {meta?.copyright && <Row label="Copyright">{meta.copyright.replace(/^©\s*/, "")}</Row>}
              {meta?.ccli && <Row label="CCLI">{meta.ccli}</Row>}
            </Box>
          </Box>
        </>
      )}
    </Popover>
  );
}
