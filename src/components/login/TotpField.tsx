"use client";

import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useT } from "@/i18n/client";

interface TotpFieldProps {
  value: string;
  onChange: (code: string) => void;
  disabled: boolean;
}

/** Second step of the login: the code from the authenticator app. */
export default function TotpField({ value, onChange, disabled }: TotpFieldProps) {
  const { login: { form: t } } = useT();

  return (
    <>
      <Typography variant="body2" color="text.secondary">{t.totpPrompt}</Typography>
      <TextField
        placeholder={t.totpCode}
        name="totp"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        autoFocus
        fullWidth
        margin="dense"
        autoComplete="one-time-code"
        slotProps={{
          htmlInput: { "aria-label": t.totpCode, inputMode: "numeric", pattern: "[0-9]*", maxLength: 10 },
        }}
      />
    </>
  );
}
