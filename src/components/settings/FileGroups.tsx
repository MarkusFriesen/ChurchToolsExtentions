"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import CloudDownloadOutlinedIcon from "@mui/icons-material/CloudDownloadOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import type { FileStatus, SongFileRow, StatusCounts } from "@/lib/syncTypes";
import { GROUP_PAGE_SIZE } from "@/hooks/useGroupedSongFiles";
import { colors } from "@/theme";
import { useT } from "@/i18n/client";
import { GROUP_ORDER, STATUS_DOT, useFormat } from "./format";

/** Initial size estimates; the real heights are measured (rows wrap on narrow screens). */
const GROUP_HEIGHT = 48;
const ROW_ESTIMATE = { wide: 64, narrow: 88, narrowConflict: 108 };

export type RowAction = "pull" | "push" | "download";

interface Item {
  kind: "group" | "row";
  status: FileStatus;
  /** Group: number of files; row: index inside the group. */
  value: number;
}

// --- dates ---------------------------------------------------------------------------

function When({ iso }: { iso: string | null | undefined }) {
  const { formatFull, formatRelative } = useFormat();
  return (
    <time dateTime={iso ?? undefined} title={formatFull(iso)}>
      {formatRelative(iso)}
    </time>
  );
}

/**
 * What happened (and when), then the other side - only where they differ. `stacked` (narrow
 * screens): lines wrap instead of being cut, and a conflict lists both sides on separate lines.
 */
function DateLines({ row, stacked }: { row: SongFileRow; stacked: boolean }) {
  const d = useT().settings.files.dates;
  const remote = row.remote?.modifiedDate;
  const local = row.local?.modifiedAt;
  let first: React.ReactNode;
  let second: React.ReactNode[] = [];
  switch (row.status) {
    case "conflict":
      first = d.bothChanged;
      second = stacked
        ? [
            <>
              {d.churchTools} <When iso={remote} />
            </>,
            <>
              {d.local} <When iso={local} />
            </>,
          ]
        : [
            <>
              {d.churchTools} <When iso={remote} /> · {d.local} <When iso={local} />
            </>,
          ];
      break;
    case "local-changed":
      first = (
        <>
          {d.changedLocally} <When iso={local} />
        </>
      );
      if (remote)
        second = [
          <>
            {d.churchToolsVersion} <When iso={remote} />
          </>,
        ];
      break;
    case "remote-newer":
      first = (
        <>
          {d.newInChurchTools} <When iso={remote} />
        </>
      );
      if (row.syncedVersion)
        second = [
          <>
            {d.hereVersion} <When iso={row.syncedVersion} />
          </>,
        ];
      break;
    case "remote-only":
      first = d.notLoaded;
      second = [
        <>
          {d.churchToolsVersion} <When iso={remote} />
        </>,
      ];
      break;
    case "local-only":
      first = d.notInChurchTools;
      second = [
        <>
          {d.localSince} <When iso={local} />
        </>,
      ];
      break;
    default:
      first = (
        <>
          {d.version} <When iso={remote} />
        </>
      );
  }
  return (
    <Box sx={{ minWidth: 0, fontVariantNumeric: "tabular-nums" }}>
      <Typography variant="body2" noWrap={!stacked}>
        {first}
      </Typography>
      {second.map((line, i) => (
        <Typography key={i} variant="caption" component="p" color="text.secondary" noWrap={!stacked}>
          {line}
        </Typography>
      ))}
    </Box>
  );
}

// --- actions -------------------------------------------------------------------------

interface RowActionsProps {
  row: SongFileRow;
  busy: boolean;
  locked: boolean;
  onAction: (row: SongFileRow, action: RowAction) => void;
}

/** Row actions stay neutral; teal only on hover/focus, so "Sync now" remains the one teal action. */
const quietAction = {
  color: "text.primary",
  borderColor: "divider",
  whiteSpace: "nowrap",
  "& .MuiButton-startIcon": { color: "text.secondary" },
  "&:hover, &.Mui-focusVisible": { color: "primary.main", borderColor: "primary.main", bgcolor: "transparent" },
  "&:hover .MuiButton-startIcon, &.Mui-focusVisible .MuiButton-startIcon": { color: "primary.main" },
} as const;

/** One labelled action for the obvious next step, everything else in the ⋯ menu. */
function RowActions({ row, busy, locked, onAction }: RowActionsProps) {
  const a = useT().settings.files.actions;
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: RowAction[] } | null>(null);
  const canPull = row.remote !== null;
  const canDownload = row.local !== null;

  let primary: { label: string; actions: RowAction[] } | null = null;
  // without the edit right a conflict has one way out: load the ChurchTools version
  if (row.status === "conflict" && row.canPush) primary = { label: a.resolve, actions: ["pull", "push"] };
  else if (row.status === "conflict" || row.status === "remote-newer" || row.status === "remote-only") primary = { label: a.load, actions: ["pull"] };
  else if ((row.status === "local-changed" || row.status === "local-only") && row.canPush) primary = { label: a.upload, actions: ["push"] };

  const covered = new Set(primary?.actions ?? []);
  const more: RowAction[] = [];
  if (canDownload) more.push("download");
  if (canPull && !covered.has("pull")) more.push("pull");
  if (row.canPush && !covered.has("push")) more.push("push");

  const LABEL: Record<RowAction, string> = {
    pull: row.status === "conflict" ? a.pullConflict : a.pull,
    push: row.status === "conflict" ? a.pushConflict : a.push,
    download: a.download,
  };
  const ICON: Record<RowAction, React.ReactNode> = {
    pull: <CloudDownloadOutlinedIcon fontSize="small" />,
    push: <CloudUploadOutlinedIcon fontSize="small" />,
    download: <FileDownloadOutlinedIcon fontSize="small" />,
  };

  if (busy) {
    return (
      <Box sx={{ display: "flex", justifyContent: "flex-end", pr: 1.5 }}>
        <CircularProgress size={22} aria-label={a.busy} />
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 0.5 }}>
      {primary && (
        <Button
          size="small"
          variant="outlined"
          color="inherit"
          disabled={locked}
          startIcon={primary.actions.length === 1 ? ICON[primary.actions[0]] : undefined}
          onClick={(e) =>
            primary.actions.length === 1 ? onAction(row, primary.actions[0]) : setMenu({ anchor: e.currentTarget, items: primary.actions })
          }
          sx={quietAction}
        >
          {primary.label}
        </Button>
      )}
      {more.length > 0 ? (
        <IconButton size="small" aria-label={a.more(row.name)} onClick={(e) => setMenu({ anchor: e.currentTarget, items: more })}>
          <MoreHorizIcon fontSize="small" />
        </IconButton>
      ) : (
        <Box sx={{ width: 34 }} />
      )}
      <Menu anchorEl={menu?.anchor} open={menu !== null} onClose={() => setMenu(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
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
            {LABEL[action]}
          </MenuItem>
        ))}
      </Menu>
    </Box>
  );
}

// --- rows ----------------------------------------------------------------------------

/** md: info | dates | actions in one line; xs: name with the actions, dates below at full width. */
const ROW_LAYOUT = {
  display: "grid",
  gridTemplateColumns: { xs: "minmax(0,1fr) auto", md: "minmax(0,1fr) minmax(0,260px) 190px" },
  gridTemplateAreas: { xs: '"info actions" "dates dates"', md: '"info dates actions"' },
  alignItems: "center",
  columnGap: 2,
  rowGap: 0.25,
} as const;

function FileRow({ row, stacked, ...actions }: { row: SongFileRow; stacked: boolean } & Omit<RowActionsProps, "row">) {
  const t = useT().settings.files;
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
              <Box component="span" tabIndex={0} sx={{ display: "inline-flex", flex: "none", borderRadius: 1, "&:focus-visible": { outline: `2px solid ${colors.primary}`, outlineOffset: 1 } }}>
                <WarningAmberIcon titleAccess={t.duplicateIcon} sx={{ fontSize: 18, color: colors.statusLocalChanged }} />
              </Box>
            </Tooltip>
          )}
        </Box>
        <Typography variant="body2" color="text.secondary" noWrap title={song} sx={{ display: { xs: "none", md: "block" } }}>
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

function SkeletonRow() {
  return (
    <Box sx={ROW_LAYOUT}>
      <Box sx={{ gridArea: "info" }}>
        <Skeleton width="45%" />
        <Skeleton width="65%" sx={{ display: { xs: "none", md: "block" } }} />
      </Box>
      <Box sx={{ gridArea: "dates" }}>
        <Skeleton width="70%" />
      </Box>
      <Skeleton width={90} sx={{ gridArea: "actions", justifySelf: "end" }} />
    </Box>
  );
}

// --- list ----------------------------------------------------------------------------

interface FileGroupsProps {
  q: string;
  counts: StatusCounts;
  getRow: (status: FileStatus, index: number) => SongFileRow | undefined;
  setNeeded: (needed: string) => void;
  busyName: string | null;
  locked: boolean;
  onAction: (row: SongFileRow, action: RowAction) => void;
}

/** Collapsible status groups in one virtualized list (the window scrolls, rows are measured). */
export default function FileGroups({ q, counts, getRow, setNeeded, busyName, locked, onAction }: FileGroupsProps) {
  const t = useT().settings;
  const { formatNumber } = useFormat();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("md"));

  // problem groups are open, the in-sync majority is folded; while searching every group is open
  const [open, setOpen] = useState<Record<FileStatus, boolean>>({
    conflict: true,
    "local-changed": true,
    "remote-newer": true,
    "remote-only": true,
    "local-only": true,
    "in-sync": false,
  });
  const [searchClosed, setSearchClosed] = useState<{ q: string; closed: FileStatus[] }>({ q, closed: [] });
  if (searchClosed.q !== q) setSearchClosed({ q, closed: [] });
  const isOpen = (status: FileStatus) => (q ? !searchClosed.closed.includes(status) : open[status]);

  function toggle(status: FileStatus) {
    if (q) {
      setSearchClosed((prev) => ({
        q,
        closed: prev.closed.includes(status) ? prev.closed.filter((s) => s !== status) : [...prev.closed, status],
      }));
    } else {
      setOpen((prev) => ({ ...prev, [status]: !prev[status] }));
    }
  }

  const openKey = GROUP_ORDER.map((s) => (isOpen(s) ? "1" : "0")).join("");
  const items = useMemo(() => {
    const list: Item[] = [];
    GROUP_ORDER.forEach((status, i) => {
      const count = counts[status];
      if (!count) return;
      list.push({ kind: "group", status, value: count });
      if (openKey[i] === "1") for (let index = 0; index < count; index++) list.push({ kind: "row", status, value: index });
    });
    return list;
  }, [counts, openKey]);

  const listRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    // fires once on observe() and whenever the layout above the list changes
    const observer = new ResizeObserver(() => setScrollMargin(list.getBoundingClientRect().top + window.scrollY));
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

  const layout = wide ? "wide" : "narrow";
  const getItemKey = useCallback(
    (i: number) => {
      const item = items[i];
      return item.kind === "group" ? `g:${item.status}` : `r:${item.status}:${item.value}:${layout}`;
    },
    [items, layout],
  );

  const virtualizer = useWindowVirtualizer({
    count: items.length,
    estimateSize: (i) => {
      const item = items[i];
      if (!item || item.kind === "group") return GROUP_HEIGHT;
      if (wide) return ROW_ESTIMATE.wide;
      return item.status === "conflict" ? ROW_ESTIMATE.narrowConflict : ROW_ESTIMATE.narrow;
    },
    getItemKey,
    overscan: 10,
    scrollMargin,
  });
  const virtualItems = virtualizer.getVirtualItems();

  const neededKey = [
    ...new Set(
      virtualItems
        .map((v) => items[v.index])
        .filter((item): item is Item => item?.kind === "row")
        .map((item) => `${item.status}:${Math.floor(item.value / GROUP_PAGE_SIZE)}`),
    ),
  ]
    .sort()
    .join(",");
  useEffect(() => setNeeded(neededKey), [neededKey, setNeeded]);

  return (
    <Paper sx={{ overflow: "hidden" }}>
      <Box ref={listRef} role="list" aria-label={t.files.listLabel} sx={{ height: virtualizer.getTotalSize(), position: "relative" }}>
        {virtualItems.map((v) => {
          const item = items[v.index];
          const position = {
            position: "absolute" as const,
            top: 0,
            left: 0,
            width: "100%",
            transform: `translateY(${v.start - virtualizer.options.scrollMargin}px)`,
          };
          if (item.kind === "group") {
            const meta = t.fileStatus[item.status];
            const expanded = isOpen(item.status);
            return (
              <Box
                key={v.key}
                data-index={v.index}
                ref={virtualizer.measureElement}
                role="listitem"
                style={position}
                sx={{ borderTop: v.index === 0 ? 0 : 1, borderColor: "divider", bgcolor: colors.surface }}
              >
                <ButtonBase
                  onClick={() => toggle(item.status)}
                  aria-expanded={expanded}
                  title={meta.description}
                  sx={{ width: "100%", height: GROUP_HEIGHT, justifyContent: "flex-start", gap: 1.25, px: 2, "&:hover": { bgcolor: "action.hover" } }}
                >
                  <ExpandMoreIcon fontSize="small" sx={{ color: "text.secondary", transition: "transform 160ms cubic-bezier(0.16,1,0.3,1)", transform: expanded ? "none" : "rotate(-90deg)" }} />
                  <Box aria-hidden sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: STATUS_DOT[item.status], flex: "none" }} />
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {meta.label}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                    {formatNumber(item.value)}
                  </Typography>
                </ButtonBase>
              </Box>
            );
          }
          const row = getRow(item.status, item.value);
          return (
            <Box
              key={v.key}
              data-index={v.index}
              ref={virtualizer.measureElement}
              role="listitem"
              style={position}
              sx={{
                minHeight: wide ? ROW_ESTIMATE.wide : undefined,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                py: { xs: 1.25, md: 1 },
                pl: { xs: 2, md: 5.5 },
                pr: 2,
                borderTop: 1,
                borderColor: colors.rowDivider,
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              {row ? (
                <FileRow row={row} stacked={!wide} busy={busyName === row.name} locked={locked || (busyName !== null && busyName !== row.name)} onAction={onAction} />
              ) : (
                <SkeletonRow />
              )}
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
}
