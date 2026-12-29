"use client";

import { useEffect } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { ROW_ESTIMATE, useFileListItems } from "@/hooks/settings/useFileListItems";
import { useOpenGroups } from "@/hooks/settings/useOpenGroups";
import type { RowAction } from "@/lib/client/rowActions";
import type { FileStatus, SongFileRow, StatusCounts } from "@/lib/syncTypes";
import { colors } from "@/theme";
import { tourMark } from "@/lib/client/tourSteps";
import { useT } from "@/i18n/client";
import FileRow from "./FileRow";
import GroupHeader from "./GroupHeader";
import SkeletonRow from "./SkeletonRow";

interface FileGroupsProps {
  q: string;
  counts: StatusCounts;
  getRow: (status: FileStatus, index: number) => SongFileRow | undefined;
  setNeeded: (needed: string) => void;
  busyName: string | null;
  locked: boolean;
  onAction: (row: SongFileRow, action: RowAction) => void;
}

const ROW_SX = {
  display: "flex",
  flexDirection: "column",
  justifyContent: "center",
  py: { xs: 1.25, md: 1 },
  pl: { xs: 2, md: 5.5 },
  pr: 2,
  borderTop: 1,
  borderColor: colors.rowDivider,
  "&:hover": { bgcolor: "action.hover" },
} as const;

/** Collapsible status groups in one virtualized list (the window scrolls, rows are measured). */
export default function FileGroups({ q, counts, getRow, setNeeded, busyName, locked, onAction }: FileGroupsProps) {
  const { settings: { files: t } } = useT();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("md"));
  const { isOpen, toggle } = useOpenGroups(q);
  const { listRef, items, virtualizer, neededKey } = useFileListItems(counts, isOpen, wide);
  useEffect(() => setNeeded(neededKey), [neededKey, setNeeded]);

  return (
    <Paper {...tourMark("files")} sx={{ overflow: "hidden" }}>
      <Box
        ref={listRef}
        role="list"
        aria-label={t.listLabel}
        sx={{ height: virtualizer.getTotalSize(), position: "relative" }}
      >
        {virtualizer.getVirtualItems().map((v) => {
          const { kind, status, value } = items[v.index];
          const row = kind === "row" ? getRow(status, value) : undefined;
          const groupSx = { borderTop: v.index === 0 ? 0 : 1, borderColor: "divider", bgcolor: colors.surface };
          return (
            <Box
              key={v.key}
              data-index={v.index}
              ref={virtualizer.measureElement}
              role="listitem"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${v.start - virtualizer.options.scrollMargin}px)`,
              }}
              sx={kind === "group" ? groupSx : { ...ROW_SX, minHeight: wide ? ROW_ESTIMATE.wide : undefined }}
            >
              {kind === "group" && (
                <GroupHeader status={status} count={value} expanded={isOpen(status)} onToggle={() => toggle(status)} />
              )}
              {kind === "row" && !row && <SkeletonRow />}
              {row && (
                <FileRow
                  row={row}
                  stacked={!wide}
                  busy={busyName === row.name}
                  locked={locked || (busyName !== null && busyName !== row.name)}
                  onAction={onAction}
                />
              )}
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
}
