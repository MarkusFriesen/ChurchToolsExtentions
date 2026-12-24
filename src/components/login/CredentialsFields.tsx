"use client";

import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import TextField from "@mui/material/TextField";
import type { Credentials } from "@/hooks/useLogin";
import { useT } from "@/i18n/client";
import PasswordField from "./PasswordField";

/** First step of the login: user name and password. */
export default function CredentialsFields({ values, disabled }: { values: Credentials; disabled: boolean }) {
  const { login: { form: t } } = useT();

  return (
    <>
      <TextField
        placeholder={t.username}
        name="username"
        autoComplete="username"
        value={values.username}
        onChange={(e) => values.setUsername(e.target.value)}
        disabled={disabled}
        autoFocus
        fullWidth
        margin="dense"
        slotProps={{ htmlInput: { "aria-label": t.username } }}
      />
      <PasswordField value={values.password} onChange={values.setPassword} disabled={disabled} />
      <FormControlLabel
        sx={{ mt: 0.5 }}
        control={(
          <Checkbox
            checked={values.rememberMe}
            onChange={(e) => values.setRememberMe(e.target.checked)}
            disabled={disabled}
          />
        )}
        label={t.stayLoggedIn}
      />
    </>
  );
}
