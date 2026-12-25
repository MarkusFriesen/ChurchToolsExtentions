"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useT } from "@/i18n/client";

interface JoinCardProps {
  /** Path of this app to open after joining (checked on the server). */
  returnPath: string;
  problem: "code" | "attempts" | null;
}

/** The login page of the offline hub: asks for the pairing code instead of a ChurchTools account. */
export default function JoinCard({ returnPath, problem }: JoinCardProps) {
  const { hub: { join: t } } = useT();
  return (
    <Paper component="form" action="/hub/join" method="get" variant="outlined" sx={{ p: 3, width: "100%", maxWidth: 400 }}>
      <Typography variant="h5" component="h1" sx={{ mb: 1 }}>{t.title}</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>{t.intro}</Typography>
      {problem && (
        <Alert severity="error" sx={{ mb: 2 }}>{problem === "code" ? t.wrongCode : t.tooManyAttempts}</Alert>
      )}
      <Box component="input" type="hidden" name="next" value={returnPath} />
      <TextField
        label={t.code}
        name="code"
        required
        autoFocus
        fullWidth
        autoComplete="off"
        slotProps={{
          htmlInput: { maxLength: 40, autoCapitalize: "characters", autoCorrect: "off", spellCheck: false },
        }}
      />
      <Button type="submit" variant="contained" size="large" fullWidth sx={{ mt: 2 }}>{t.submit}</Button>
    </Paper>
  );
}
