"use client";

import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import {
  ALL_DAYS, dayName, DEFAULT_FILTER, WEEK_CHOICES, WEEKDAY_ORDER, type EventFilter,
} from "@/lib/client/eventFilter";
import { useI18n } from "@/i18n/client";

interface EventFilterDialogProps {
  open: boolean;
  filter: EventFilter;
  onChange: (filter: EventFilter) => void;
  onClose: () => void;
}

/** Which weekdays and how many weeks ahead the Live list shows. */
export default function EventFilterDialog({ open, filter, onChange, onClose }: EventFilterDialogProps) {
  const { t: { live: { events: t } }, dateLocale } = useI18n();

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth aria-labelledby="filter-title">
      <DialogTitle id="filter-title">{t.filter.title}</DialogTitle>
      <DialogContent>
        <Typography variant="subtitle2" component="h3" id="filter-days" sx={{ mb: 1 }}>
          {t.filter.weekdays}
        </Typography>
        <ToggleButtonGroup
          aria-labelledby="filter-days"
          value={filter.days}
          onChange={(_, days: number[]) => { if (days.length) onChange({ ...filter, days }); }}
          size="small"
          fullWidth
          color="primary"
        >
          {WEEKDAY_ORDER.map((d) => (
            <ToggleButton key={d} value={d} aria-label={dayName(d, "EEEE", dateLocale)} sx={{ px: 0 }}>
              {dayName(d, "EEEEEE", dateLocale)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Button
          size="small"
          onClick={() => onChange({ ...filter, days: ALL_DAYS })}
          disabled={filter.days.length === 7}
          sx={{ mt: 0.5 }}
        >
          {t.filter.allDays}
        </Button>
        <Typography variant="subtitle2" component="h3" id="filter-weeks" sx={{ mt: 2, mb: 1 }}>
          {t.filter.weeksAhead}
        </Typography>
        <ToggleButtonGroup
          aria-labelledby="filter-weeks"
          value={filter.weeks}
          exclusive
          onChange={(_, w: number | null) => { if (w) onChange({ ...filter, weeks: w }); }}
          size="small"
          fullWidth
          color="primary"
        >
          {WEEK_CHOICES.map((w) => <ToggleButton key={w} value={w}>{w}</ToggleButton>)}
        </ToggleButtonGroup>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={() => onChange(DEFAULT_FILTER)}>{t.filter.reset}</Button>
        <Button variant="contained" onClick={onClose}>{t.filter.done}</Button>
      </DialogActions>
    </Dialog>
  );
}
