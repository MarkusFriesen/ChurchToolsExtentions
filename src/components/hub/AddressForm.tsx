"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import { useAddressForm } from "@/hooks/hub/useAddressForm";
import { useT } from "@/i18n/client";
import { tourMark } from "@/lib/client/tourSteps";
import type { HubAddresses } from "@/lib/hubSettings";

const FIELDS = [["churchTools", "hub-church-tools"], ["clickTrackOnline", "hub-click-track"]] as const;

/** The addresses of the church's ChurchTools and ClickTrack. */
export default function AddressForm({ saved, run }: { saved: HubAddresses; run: number }) {
  const { hub: { settings: t }, common } = useT();
  const { values, change, problems, error, state, onSubmit } = useAddressForm(saved, run);
  const busy = state !== "idle";
  return (
    <Paper component="form" onSubmit={onSubmit} noValidate variant="outlined" sx={{ p: 3 }}>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {FIELDS.map(([name, mark]) => {
        const problem = problems[name];
        return (
          <Box key={name} {...tourMark(mark)} sx={{ mb: 2 }}>
            <TextField
              label={t[name]}
              name={name}
              value={values[name]}
              onChange={(e) => change(name, e.target.value)}
              error={problem !== undefined}
              helperText={problem && t.problems[problem]}
              disabled={busy}
              fullWidth
              autoComplete="off"
              slotProps={{ htmlInput: { inputMode: "url", maxLength: 300, autoCapitalize: "none", spellCheck: false } }}
            />
          </Box>
        );
      })}
      <Button
        type="submit"
        variant="contained"
        disabled={busy}
        startIcon={busy ? <CircularProgress size={18} color="inherit" /> : null}
      >
        {state === "restarting" ? t.restarting : common.save}
      </Button>
    </Paper>
  );
}
