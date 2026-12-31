"use client";

import { useState, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import CloudOffOutlinedIcon from "@mui/icons-material/CloudOffOutlined";
import FilterListIcon from "@mui/icons-material/FilterList";
import type { EventListState, ListedEvent } from "@/hooks/useEventList";
import { DEFAULT_FILTER, filterSummary } from "@/lib/client/eventFilter";
import { tourMark } from "@/lib/client/tourSteps";
import { useI18n } from "@/i18n/client";
import EventFilterDialog from "./EventFilterDialog";

interface EventListProps {
  title: string;
  state: EventListState;
  /** What the entries are: links to other pages, or parts of this one. */
  component: "nav" | "section";
  /** Next to the title. */
  action?: ReactNode;
  /** Why the list is empty, if the filter has nothing to do with it. */
  emptyText?: string;
  /** Between the title and the list. */
  notices?: ReactNode;
  /** One entry (EventTile). */
  children: (item: ListedEvent) => ReactNode;
}

/** The upcoming events with songs and the filter for them: the same on the download page and in Live. */
export default function EventList({ title, state, component, action, emptyText, notices, children }: EventListProps) {
  const { t: { events: t, common }, dateLocale } = useI18n();
  const { list, filter, canFilter, setFilter, error, retry, offline, loading, showSaved } = state;
  const [filterOpen, setFilterOpen] = useState(false);
  const empty = !loading && !(error && showSaved) && list.length === 0;

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", mb: 2 }}>
        <Typography variant="h5" component="h2" sx={{ flex: 1, fontSize: { xs: "1.3rem", sm: "1.5rem" } }}>
          {title}
        </Typography>
        {action}
        {filter && canFilter && (
          <Button
            {...tourMark("filter")}
            variant="outlined"
            startIcon={<FilterListIcon />}
            onClick={() => setFilterOpen(true)}
            aria-haspopup="dialog"
            aria-label={t.filterLabel(filterSummary(filter, t, dateLocale))}
          >
            {filterSummary(filter, t, dateLocale)}
          </Button>
        )}
      </Box>
      {notices}

      {offline && (
        <Alert severity="info" icon={<CloudOffOutlinedIcon />} sx={{ mb: 2 }}>
          {t.offline}
        </Alert>
      )}
      {error && (
        <Alert
          severity="error"
          action={<Button color="inherit" size="small" onClick={retry}>{common.retry}</Button>}
          sx={{ mb: 2 }}
        >
          {error}
        </Alert>
      )}
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {empty && (
        <Box sx={{ py: 2 }}>
          <Typography color="text.secondary">
            {offline ? t.emptyOffline : emptyText ?? t.empty(filter?.weeks ?? DEFAULT_FILTER.weeks)}
          </Typography>
          {canFilter && !emptyText && (
            <Button variant="outlined" startIcon={<FilterListIcon />} onClick={() => setFilterOpen(true)} sx={{ mt: 1.5 }}>
              {t.changeFilter}
            </Button>
          )}
        </Box>
      )}

      <Box
        {...(loading ? undefined : tourMark("events"))}
        component={component}
        aria-label={t.listLabel}
        sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
      >
        {list.map(children)}
      </Box>

      {filter && (
        <EventFilterDialog
          open={filterOpen}
          filter={filter}
          onChange={setFilter}
          onClose={() => setFilterOpen(false)}
        />
      )}
    </Box>
  );
}
