"use client";

import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { colors } from "@/theme";
import { useT } from "@/i18n/client";
import DateLines from "./DateLines";
import RowActions, { type RowActionsProps } from "./RowActions";
import { ROW_LAYOUT } from "./rowLayout";

const WARNING_SX = {
  display: "inline-flex",
  flex: "none",
  borderRadius: 1,
  "&:focus-visible": { outline: `2px solid ${colors.primary}`, outlineOffset: 1 },
};

/** A song file with its song, dates and actions. */
export default function FileRow({ row, stacked, ...actions }: RowActionsProps & { stacked: boolean }) {
  const { settings: { files: t } } = useT();
  const song = [row.songName, row.arrangementName, row.category].filter(Boolean).join(" · ");

  return (
    <Box sx={ROW_LAYOUT}>
      <Box sx={{ gridArea: "info", minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 600 }} title={row.name}>
            {row.name}
          </Typography>
          {row.remoteCount > 1 && (
            <Tooltip title={t.duplicate(row.remoteCount)}>
              {/* focusable, so the explanation is reachable by keyboard and screen readers */}
              <Box component="span" tabIndex={0} sx={WARNING_SX}>
                <WarningAmberIcon
                  titleAccess={t.duplicateIcon}
                  sx={{ fontSize: 18, color: colors.statusLocalChanged }}
                />
              </Box>
            </Tooltip>
          )}
        </Box>
        <Typography
          variant="body2"
          color="text.secondary"
          noWrap
          title={song}
          sx={{ display: { xs: "none", md: "block" } }}
        >
          {song || t.noSong}
        </Typography>
      </Box>
      <Box sx={{ gridArea: "dates", minWidth: 0 }}>
        <DateLines row={row} stacked={stacked} />
      </Box>
      <Box sx={{ gridArea: "actions" }}>
        <RowActions row={row} {...actions} />
      </Box>
    </Box>
  );
}
