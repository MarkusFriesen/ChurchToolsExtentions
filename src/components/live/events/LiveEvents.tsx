"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import CloudOffOutlinedIcon from "@mui/icons-material/CloudOffOutlined";
import FilterListIcon from "@mui/icons-material/FilterList";
import { useLiveEvents } from "@/hooks/live/useLiveEvents";
import { useOfflineCopies } from "@/hooks/live/useOfflineCopies";
import { DEFAULT_FILTER, filterSummary } from "@/lib/client/eventFilter";
import { useI18n } from "@/i18n/client";
import InstallHint from "../pwa/InstallHint";
import UpdateReady from "../pwa/UpdateReady";
import EventFilterDialog from "./EventFilterDialog";
import EventRow from "./EventRow";
import HubLink from "./HubLink";
import PrepareOffline from "./PrepareOffline";

/** The upcoming services to open in the song view. */
export default function LiveEvents() {
  const { t: { live: { events: t } }, dateLocale } = useI18n();
  const { list, filter, setFilter, error, offline, loading, showSaved, savedIds } = useLiveEvents();
  const { stateOf: offlineStateOf, hubLink } = useOfflineCopies();
  const [filterOpen, setFilterOpen] = useState(false);

  let intro = t.intro;
  if (offline) intro = t.introOffline;
  else if (showSaved && list.length > 0) intro = loading ? t.introLoading : t.introSaved;

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", mb: 0.5 }}>
        <Typography variant="h5" component="h2" sx={{ flex: 1, fontSize: { xs: "1.3rem", sm: "1.5rem" } }}>
          Live
        </Typography>
        {hubLink && <HubLink hubLink={hubLink} />}
        {filter && !offline && (
          <Button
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
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        {intro}
      </Typography>

      <UpdateReady />
      <InstallHint />

      {offline && (
        <Alert severity="info" icon={<CloudOffOutlinedIcon />} sx={{ mb: 2 }}>
          {t.offline}
        </Alert>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {!loading && !(error && showSaved) && list.length === 0 && (
        <Typography color="text.secondary" sx={{ py: 2 }}>
          {offline ? t.emptyOffline : t.empty(filter?.weeks ?? DEFAULT_FILTER.weeks)}
        </Typography>
      )}

      <Box component="nav" aria-label={t.listLabel} sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
        {list.map(({ event, songs }) => {
          const state = offline ? null : offlineStateOf(event.id);
          return (
            <Box key={event.id} sx={{ display: "flex", flexDirection: "column" }}>
              <EventRow event={event} songs={songs} saved={savedIds.has(event.id)} />
              {state && <PrepareOffline {...state} />}
            </Box>
          );
        })}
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
