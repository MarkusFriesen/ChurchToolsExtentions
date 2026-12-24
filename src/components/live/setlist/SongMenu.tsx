"use client";

import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import type { LiveSong } from "@/lib/liveTypes";
import { useT } from "@/i18n/client";

interface SongMenuProps {
  /** Null: closed. */
  anchorEl: HTMLElement | null;
  songs: LiveSong[];
  songIndex: number;
  onChoose: (index: number) => void;
  onClose: () => void;
}

/** The songs of the event to choose from. */
export default function SongMenu({ anchorEl, songs, songIndex, onChoose, onClose }: SongMenuProps) {
  const { live: { setlist: t } } = useT();

  return (
    <Menu anchorEl={anchorEl} open={!!anchorEl} onClose={onClose} disableRestoreFocus disableEnforceFocus>
      {songs.map((s, i) => (
        <MenuItem key={i} selected={i === songIndex} onClick={() => onChoose(i)}>
          <ListItemText
            primary={`${i + 1}. ${s.title}`}
            secondary={s.chordProStatus === "ok" ? s.arrangement : t.noChords}
          />
        </MenuItem>
      ))}
    </Menu>
  );
}
