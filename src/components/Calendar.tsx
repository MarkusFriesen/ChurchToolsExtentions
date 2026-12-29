"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import { DateCalendar } from "@mui/x-date-pickers/DateCalendar";
import { dayKey } from "@/lib/client/dates";
import { tourMark } from "@/lib/client/tourSteps";
import { colors } from "@/theme";

interface CalendarProps {
  value: Date;
  /** Local days (`YYYY-MM-DD`) of the visible month that have events. */
  daysWithEvents: Set<string>;
  loading: boolean;
  error: string | null;
  onSelectDay: (day: Date) => void;
  onMonthChange: (month: Date) => void;
}

export default function Calendar({
  value,
  daysWithEvents,
  loading,
  error,
  onSelectDay,
  onMonthChange,
}: CalendarProps) {
  return (
    <Paper {...tourMark("calendar")} sx={{ overflow: "hidden", bgcolor: colors.surfaceContainer }}>
      <Box sx={{ height: 4 }}>{loading && <LinearProgress />}</Box>
      {error && (
        <Alert severity="error" sx={{ m: 1 }}>
          {error}
        </Alert>
      )}
      <DateCalendar
        value={value}
        onChange={(day) => {
          if (day) onSelectDay(day);
        }}
        onMonthChange={onMonthChange}
        shouldDisableDate={(day) => loading || !daysWithEvents.has(dayKey(day))}
        sx={{
          width: "100%",
          maxWidth: 360,
          mx: "auto",
          "& .MuiPickersDay-root.Mui-selected": {
            backgroundColor: colors.primary,
            color: "#fff",
          },
          "& .MuiPickersDay-root:not(.Mui-disabled):not(.Mui-selected)": {
            fontWeight: 700,
            color: colors.primary,
          },
        }}
      />
    </Paper>
  );
}
