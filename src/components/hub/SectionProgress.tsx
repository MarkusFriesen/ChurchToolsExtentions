"use client";

import { useLayoutEffect, useRef } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { EASE_OUT, REDUCED_MOTION } from "@/components/motion";
import { useT } from "@/i18n/client";
import { prefersReducedMotion } from "@/lib/client/scrollStep";
import type { NowPlaying } from "@/lib/liveTypes";
import { cueName } from "@/lib/pageCue";

const NAME_SX = { fontSize: "1.125rem", lineHeight: 1.4 };

/**
 * The section that sounds on the left, the next one on the right, and below them a line that is full with the first
 * click of the next one. Then its name moves over to the left.
 */
export default function SectionProgress({ song }: { song: NowPlaying }) {
  const { live: { cue: { sections } }, hub: { page: t } } = useT();
  const { play, now, next, sinceMs, untilMs } = song;
  const nowName = useRef<HTMLSpanElement>(null);
  const nextName = useRef<HTMLSpanElement>(null);
  /** Where the name of the next section was. */
  const waited = useRef<{ section: string; left: number } | null>(null);
  const keyOf = (section: NowPlaying["now"]) => `${play}:${section?.index}`;
  const nowKey = keyOf(now);
  const nextKey = keyOf(next);

  useLayoutEffect(() => {
    const from = waited.current;
    if (from?.section === nowKey && nowName.current && !prefersReducedMotion()) {
      const way = from.left - nowName.current.getBoundingClientRect().left;
      nowName.current.animate([{ transform: `translateX(${way}px)` }, { transform: "none" }], { duration: 600, easing: EASE_OUT });
    }
    waited.current = nextName.current && { section: nextKey, left: nextName.current.getBoundingClientRect().left };
  }, [nowKey, nextKey]);

  return (
    // it changes all the time: not for the live region around it
    <Box aria-live="off" sx={{ mt: 1 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
        <Typography component="span" ref={nowName} sx={{ ...NAME_SX, fontWeight: 600 }}>
          {now ? cueName(sections, now) : t.countIn}
        </Typography>
        {next && (
          <Box
            key={nextKey}
            sx={{
              display: "flex", alignItems: "center", gap: 0.75,
              animation: "next-section 300ms ease-out 200ms backwards",
              "@keyframes next-section": { from: { opacity: 0 } },
            }}
          >
            <ArrowForwardIcon fontSize="small" aria-hidden />
            <Typography component="span" ref={nextName} sx={NAME_SX}>{cueName(sections, next)}</Typography>
          </Box>
        )}
      </Box>
      <Box aria-hidden sx={{ mt: 1, height: 6, borderRadius: 3, overflow: "hidden", bgcolor: "rgba(255, 255, 255, 0.3)" }}>
        <Box
          // starts again at the right place with everything the hub hears
          key={`${nowKey}:${sinceMs}:${untilMs}`}
          sx={{
            height: 1,
            bgcolor: "currentColor",
            transformOrigin: "left",
            "@keyframes section-runs": { from: { transform: "scaleX(0)" } },
            // eight steps instead of a movement
            [REDUCED_MOTION]: { animationTimingFunction: "steps(8, end) !important" },
          }}
          style={untilMs === null ? undefined : { animation: `section-runs ${sinceMs + untilMs}ms linear ${-sinceMs}ms both` }}
        />
      </Box>
    </Box>
  );
}
