"use client";

import { useState, type ReactNode } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import CloudDownloadOutlinedIcon from "@mui/icons-material/CloudDownloadOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import { actionsOf, type RowAction } from "@/lib/client/rowActions";
import type { SongFileRow } from "@/lib/syncTypes";
import { useT } from "@/i18n/client";

export interface RowActionsProps {
  row: SongFileRow;
  busy: boolean;
  locked: boolean;
  onAction: (row: SongFileRow, action: RowAction) => void;
}

/** Row actions stay neutral; teal only on hover/focus, so "Sync now" remains the one teal action. */
const QUIET_ACTION = {
  color: "text.primary",
  borderColor: "divider",
  whiteSpace: "nowrap",
  "& .MuiButton-startIcon": { color: "text.secondary" },
  "&:hover, &.Mui-focusVisible": { color: "primary.main", borderColor: "primary.main", bgcolor: "transparent" },
  "&:hover .MuiButton-startIcon, &.Mui-focusVisible .MuiButton-startIcon": { color: "primary.main" },
} as const;

const ICON: Record<RowAction, ReactNode> = {
  pull: <CloudDownloadOutlinedIcon fontSize="small" />,
  push: <CloudUploadOutlinedIcon fontSize="small" />,
  download: <FileDownloadOutlinedIcon fontSize="small" />,
};

/** One labelled action for the obvious next step, everything else in the ⋯ menu. */
export default function RowActions({ row, busy, locked, onAction }: RowActionsProps) {
  const { settings: { files: { actions: t } } } = useT();
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: RowAction[] } | null>(null);
  const { primary, more } = actionsOf(row);
  const conflict = row.status === "conflict";
  const menuLabel: Record<RowAction, string> = {
    pull: conflict ? t.pullConflict : t.pull,
    push: conflict ? t.pushConflict : t.push,
    download: t.download,
  };

  if (busy) {
    return (
      <Box sx={{ display: "flex", justifyContent: "flex-end", pr: 1.5 }}>
        <CircularProgress size={22} aria-label={t.busy} />
      </Box>
    );
  }

  // two ways out: the button opens a menu to choose from
  const choice = primary.length > 1;
  const singleLabel = primary[0] === "pull" ? t.load : t.upload;

  return (
    <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 0.5 }}>
      {primary.length > 0 && (
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          disabled={locked}
          startIcon={choice ? undefined : ICON[primary[0]]}
          onClick={(e) => {
            if (choice) setMenu({ anchor: e.currentTarget, items: primary });
            else onAction(row, primary[0]);
          }}
          sx={QUIET_ACTION}
        >
          {choice ? t.resolve : singleLabel}
        </Button>
      )}
      {more.length > 0 ? (
        <IconButton
          size="small"
          aria-label={t.more(row.name)}
          onClick={(e) => setMenu({ anchor: e.currentTarget, items: more })}
        >
          <MoreHorizIcon fontSize="small" />
        </IconButton>
      ) : (
        <Box sx={{ width: 34 }} />
      )}
      <Menu
        anchorEl={menu?.anchor}
        open={menu !== null}
        onClose={() => setMenu(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        {menu?.items.map((action) => (
          <MenuItem
            key={action}
            disabled={locked && action !== "download"}
            onClick={() => {
              setMenu(null);
              onAction(row, action);
            }}
          >
            <ListItemIcon>{ICON[action]}</ListItemIcon>
            {menuLabel[action]}
          </MenuItem>
        ))}
      </Menu>
    </Box>
  );
}
