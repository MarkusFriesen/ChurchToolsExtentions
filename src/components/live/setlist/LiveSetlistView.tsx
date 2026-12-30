"use client";

import { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import { useDevicePref } from "@/hooks/live/useDevicePref";
import { useGroupSync } from "@/hooks/live/useGroupSync";
import { useLiveSetlist } from "@/hooks/live/useLiveSetlist";
import { usePageTurner } from "@/hooks/live/usePageTurner";
import { useSongKeys } from "@/hooks/live/useSongKeys";
import { useSongStrip } from "@/hooks/live/useSongStrip";
import { useSongSubtitle } from "@/hooks/live/useSongSubtitle";
import { useStripGestures } from "@/hooks/live/useStripGestures";
import { useTextSize } from "@/hooks/live/useTextSize";
import { chordEditorHref } from "@/lib/client/chordProApi";
import { nextScrollTop, scrollBehavior } from "@/lib/client/scrollStep";
import { tourMark } from "@/lib/client/tourSteps";
import Tour from "@/components/tour/Tour";
import CueNotice from "./CueNotice";
import CuePlanHint from "./CuePlanHint";
import FootswitchTest from "./FootswitchTest";
import KeyPicker from "./KeyPicker";
import KeySink from "./KeySink";
import LiveTopBar from "./LiveTopBar";
import SetlistNotices from "./SetlistNotices";
import SongMenu from "./SongMenu";
import SongNav from "./SongNav";
import SongSettings from "../settings/SongSettings";
import SongSlide from "./SongSlide";

/** The menu or dialog that is open. */
type Overlay =
  | { kind: "songs" | "settings"; anchor: HTMLElement }
  | { kind: "key"; anchor: HTMLElement; song: number }
  | { kind: "footswitch" };

const STRIP_SX = {
  outline: "none",
  flex: 1,
  minHeight: 0,
  display: "flex",
  // overflowX: applyHold in useSongStrip
  overflowY: "hidden",
  scrollSnapType: "x mandatory",
  overscrollBehaviorX: "contain",
  scrollbarWidth: "none",
  "&::-webkit-scrollbar": { display: "none" },
};

/** The song view of an event: its chord sheets side by side, to swipe through or turn with a footswitch. */
export default function LiveSetlistView({ eventId }: { eventId: number }) {
  const loaded = useLiveSetlist(eventId);
  const setlist = loaded.state === "ready" ? loaded.setlist : null;
  const songs = useMemo(() => setlist?.songs ?? [], [setlist]);
  const { sheets, changeKey, resetKey } = useSongKeys(songs);
  const textSize = useTextSize();
  const [syncOn, setSyncOn] = useDevicePref<boolean>("liveSync", false);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  /** Full screen: a tap on the sheet slides the top bar up and the bottom bar down, a second tap brings them back. */
  const [fullScreen, setFullScreen] = useState(false);

  const strip = useSongStrip(eventId, songs.length, loaded.state);
  const { swiperRef, slotRefs, songIndexRef, songIndex, viewport, scrollToSong } = strip;
  const group = useGroupSync({ eventId, on: syncOn, songs, sheets, strip, ready: loaded.state });
  const gestures = useStripGestures(strip, group, songs.length > 0, step);
  const { keySinkRef, focusKeys, onRootClick } = usePageTurner({
    ready: loaded.state === "ready",
    paused: overlay !== null,
    onTurn: step,
  });

  /**
   * One step of the footswitch: within the song, on to the next screen, else on to the next song (or back). With others
   * in sync on this song, the device that sees the least decides how far it goes (stepTogether).
   */
  function step(dir: 1 | -1) {
    if (group.stepTogether(dir)) return;
    group.markOwnMove();
    const i = songIndexRef.current;
    const slot = slotRefs.current[i];
    const top = slot ? nextScrollTop(slot, dir) : null;
    if (slot && top !== null) slot.scrollTo({ top, behavior: scrollBehavior() });
    else if (songs[i + dir]) scrollToSong(i + dir, true, dir > 0 ? "top" : "bottom");
  }

  // a tap on the sheet (not a swipe or scroll: the browser sends no click then) switches full screen
  const onSheetClick = (e: React.MouseEvent) => {
    focusKeys();
    if ((e.target as HTMLElement).closest("a, button, input, [role=button]")) return;
    if (window.getSelection()?.toString()) return;
    setFullScreen((f) => !f);
  };

  /** Closes a menu or popover and gives the focus back to the hidden text field (within the closing tap). */
  const closeOverlay = () => { setOverlay(null); focusKeys(); };
  const anchorOf = (kind: "songs" | "settings") => (overlay?.kind === kind ? overlay.anchor : null);

  const song = songs[songIndex];
  const sheet = sheets[songIndex];
  const subtitle = useSongSubtitle({ setlist, songIndex, sheet, syncOn, group });

  // the editor works on the file in ChurchTools, so it needs a connection
  const chordPro = song?.chordPro;
  const editHref = song?.canEdit && chordPro?.arrangementId && loaded.state === "ready" && !loaded.offline
    ? chordEditorHref(
      { songId: song.songId, arrangementId: chordPro.arrangementId, name: chordPro.file },
      `/live?event=${eventId}`,
    )
    : null;

  const keySong = overlay?.kind === "key" ? songs[overlay.song] : undefined;
  const keySheet = overlay?.kind === "key" ? sheets[overlay.song] : undefined;

  return (
    <Box
      onClick={onRootClick}
      onPointerDownCapture={group.markOwnMove}
      onWheelCapture={group.markOwnMove}
      onTouchStartCapture={group.markOwnMove}
      sx={{ height: "100dvh", display: "flex", flexDirection: "column", bgcolor: "#fff" }}
    >
      <KeySink ref={keySinkRef} />
      <LiveTopBar
        song={song}
        sheet={sheet}
        eventName={setlist?.event.name}
        subtitle={subtitle}
        fullScreen={fullScreen}
        canEdit={songs.some((s) => s.canEdit)}
        onOpenSongs={(anchor) => setOverlay({ kind: "songs", anchor })}
        onOpenKey={(anchor) => setOverlay({ kind: "key", anchor, song: songIndex })}
        onOpenSettings={(anchor) => setOverlay({ kind: "settings", anchor })}
      />
      <SetlistNotices loaded={loaded} />

      <CuePlanHint shown={group.onItsOwn} />

      <Box ref={swiperRef} {...tourMark("sheet")} {...gestures} onClick={onSheetClick} tabIndex={-1} sx={STRIP_SX}>
        {viewport.w > 0 && songs.map((s, i) => (
          <SongSlide
            key={`${s.position}-${s.songId}`}
            ref={(el) => { slotRefs.current[i] = el; }}
            song={s}
            sheet={sheets[i]}
            index={i}
            count={songs.length}
            onScreen={i === songIndex}
            viewport={viewport}
            textSize={textSize.textSize}
            bounds={i === songIndex ? group.bounds : null}
            onScroll={group.scheduleSync}
          />
        ))}
      </Box>

      {songs.length > 0 && (
        <SongNav songs={songs} songIndex={songIndex} hidden={fullScreen} onJump={group.jumpTo} />
      )}

      <CueNotice mismatch={group.click.mismatch} onClose={group.click.dismissMismatch} />

      <SongMenu
        anchorEl={anchorOf("songs")}
        songs={songs}
        songIndex={songIndex}
        onChoose={(i) => { closeOverlay(); group.jumpTo(i, false); }}
        onClose={closeOverlay}
      />
      {overlay?.kind === "key" && keySong && keySheet?.prepared && keySheet.keys && (
        <KeyPicker
          anchorEl={overlay.anchor}
          prepared={keySheet.prepared}
          keys={keySheet.keys}
          customized={keySheet.chosen !== null}
          onChange={(s) => changeKey(keySong, s)}
          onReset={() => resetKey(keySong)}
          onClose={closeOverlay}
        />
      )}
      <Tour name="setlist" onEnd={focusKeys} />
      <FootswitchTest open={overlay?.kind === "footswitch"} onClose={closeOverlay} />
      <SongSettings
        anchorEl={anchorOf("settings")}
        song={song ?? null}
        sheet={sheet ?? null}
        textSize={textSize}
        onTestFootswitch={() => setOverlay({ kind: "footswitch" })}
        sync={{
          on: syncOn,
          status: group.status,
          others: group.peers.map((p) => p.name),
          direct: group.direct,
        }}
        onSyncChange={setSyncOn}
        editHref={editHref}
        onClose={closeOverlay}
      />
    </Box>
  );
}
