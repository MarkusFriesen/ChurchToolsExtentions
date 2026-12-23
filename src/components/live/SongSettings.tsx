"use client";

import Link from "next/link";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import IconButton from "@mui/material/IconButton";
import Popover from "@mui/material/Popover";
import Typography from "@mui/material/Typography";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import TextDecreaseIcon from "@mui/icons-material/TextDecrease";
import TextIncreaseIcon from "@mui/icons-material/TextIncrease";
import { keyName } from "@/lib/chordpro/music";
import type { LiveSyncStatus } from "@/lib/client/useLiveSync";
import type { PreparedSong, ResolvedKeys } from "@/lib/chordpro/sheet";
import type { LiveSong } from "@/lib/liveTypes";
import { colors } from "@/theme";
import InfoTip from "@/components/InfoTip";
import LanguageSelect from "@/components/LanguageSelect";
import { useT } from "@/i18n/client";

interface SongSettingsProps {
  anchorEl: HTMLElement | null;
  song: LiveSong | null;
  prepared: PreparedSong | null;
  keys: ResolvedKeys | null;
  textSize: number;
  canShrink: boolean;
  canGrow: boolean;
  onTextSize: (step: -1 | 1) => void;
  /** "Sync pages" (Live sync): the switch, its connection and the others following along. */
  sync: { on: boolean; status: LiveSyncStatus; others: string[]; direct: number; onChange: (on: boolean) => void };
  /** Opens the footswitch test (FootswitchTest). */
  onTestFootswitch: () => void;
  /** Address of the editor for the song's ChordPro file; null when the user may not edit it (or is offline). */
  editHref: string | null;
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
 * The settings menu of the song view: the details of the song on screen (title, authors, arrangement, key and capo,
 * tempo, copyright), then the language, the text size, the page sync and, last, the footswitch test.
 */
export default function SongSettings({
  anchorEl, song, prepared, keys, textSize, canShrink, canGrow, onTextSize, onTestFootswitch, sync, editHref, onClose,
}: SongSettingsProps) {
  const t = useT();
  const st = t.live.settings;
  const meta = prepared?.song.meta;
  const german = prepared?.german ?? false;
  const authors = [...new Set([...(meta?.artists ?? []), ...(meta?.composers ?? []), ...(meta?.lyricists ?? [])])];
  const { tempo, time } = song ? songTempo(song, prepared) : { tempo: "", time: "" };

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
      {song && (
        <>
          <Box sx={{ p: 2 }}>
            <Typography variant="overline" color="text.secondary" component="h2">{st.song}</Typography>
            <Typography sx={{ fontWeight: 700, fontSize: "1.1rem", lineHeight: 1.25 }}>{meta?.title || song.title}</Typography>
            {meta?.subtitles.map((s) => <Typography key={s} variant="body2" color="text.secondary">{s}</Typography>)}
            {authors.length > 0 && <Typography variant="body2" color="text.secondary">{authors.join(", ")}</Typography>}
            <Box component="dl" sx={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 2, rowGap: 0.5, mt: 1.5, mb: 0 }}>
              {song.arrangement && <Row label={st.arrangement}>{song.arrangement}</Row>}
              {song.chordPro?.otherArrangement && <Row label={st.chordsFrom}>{st.quoted(song.chordPro.arrangement)}</Row>}
              {keys ? <Row label={st.key}>{keyName(keys.key, german)}</Row> : song.key && <Row label={st.key}>{song.key}</Row>}
              {keys && keys.capo > 0 && (
                <Row label={st.capo}>{st.capoSounds(keys.capo, keyName(keys.songKey, german))}</Row>
              )}
              {tempo && <Row label={st.tempo}>{tempo} BPM</Row>}
              {time && <Row label={st.time}>{time}</Row>}
              {meta?.album && <Row label={st.album}>{meta.album}{meta.year ? ` (${meta.year})` : ""}</Row>}
              {meta?.copyright && <Row label={st.copyright}>{meta.copyright.replace(/^©\s*/, "")}</Row>}
              {meta?.ccli && <Row label={st.ccli}>{meta.ccli}</Row>}
            </Box>
            {editHref && (
              <Button component={Link} href={editHref} variant="outlined" size="small" startIcon={<EditOutlinedIcon />} sx={{ mt: 2 }}>
                {st.editChords}
              </Button>
            )}
          </Box>
          <Divider />
        </>
      )}

      <Box sx={{ p: 2 }}>
        <Typography variant="overline" color="text.secondary" component="h2">{t.common.language}</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 1 }}>
          <LanguageSelect fullWidth hideHint />
          <InfoTip label={st.about(t.common.language)} text={t.common.languageHint} />
        </Box>
      </Box>

      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="overline" color="text.secondary" component="h2">{st.textSize}</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <IconButton onClick={() => onTextSize(-1)} disabled={!canShrink} aria-label={st.smaller}>
            <TextDecreaseIcon />
          </IconButton>
          <Typography sx={{ minWidth: 48, textAlign: "center", fontWeight: 600 }} aria-live="polite">{textSize} px</Typography>
          <IconButton onClick={() => onTextSize(1)} disabled={!canGrow} aria-label={st.larger}>
            <TextIncreaseIcon />
          </IconButton>
        </Box>
      </Box>

      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="overline" color="text.secondary" component="h2">{st.turnPages}</Typography>
        <Box sx={{ display: "flex", alignItems: "center" }}>
          <FormControlLabel
            control={<Switch checked={sync.on} onChange={(e) => sync.onChange(e.target.checked)} />}
            label={st.syncPages}
            sx={{ ml: -0.5, mr: 0.5 }}
          />
          <InfoTip label={st.about(st.syncPages)} text={st.syncHint} />
        </Box>
        {sync.on && (
          <Typography variant="body2" sx={{ mt: 0.75, fontWeight: 600 }} aria-live="polite">
            {sync.status === "live"
              ? sync.others.length
                ? st.connectedWith(sync.others.join(", "))
                : st.connectedAlone
              : sync.status === "offline"
                ? st.disconnected
                : st.connecting}
          </Typography>
        )}
        {sync.on && sync.status === "live" && sync.others.length > 0 && (
          <Typography variant="body2" color="text.secondary">
            {sync.direct >= sync.others.length ? st.directAll
              : sync.direct ? st.directSome(sync.direct, sync.others.length)
              : st.directNone}
          </Typography>
        )}
      </Box>

      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="overline" color="text.secondary" component="h2">{st.footswitch}</Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <Button variant="outlined" size="small" onClick={onTestFootswitch}>{st.testFootswitch}</Button>
          <InfoTip label={st.about(st.testFootswitch)} text={st.footswitchHint} />
        </Box>
      </Box>
    </Popover>
  );
}
