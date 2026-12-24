"use client";

import { useState } from "react";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import { useT } from "@/i18n/client";

interface PasswordFieldProps {
  value: string;
  onChange: (password: string) => void;
  disabled: boolean;
}

/** The password, readable on request. */
export default function PasswordField({ value, onChange, disabled }: PasswordFieldProps) {
  const { login: { form: t } } = useT();
  const [shown, setShown] = useState(false);
  const toggle = (
    <InputAdornment position="end">
      <IconButton
        edge="end"
        aria-label={shown ? t.hidePassword : t.showPassword}
        onClick={() => setShown((v) => !v)}
        onMouseDown={(e) => e.preventDefault()}
      >
        {shown ? <VisibilityOff /> : <Visibility />}
      </IconButton>
    </InputAdornment>
  );

  return (
    <TextField
      placeholder={t.password}
      name="password"
      type={shown ? "text" : "password"}
      autoComplete="current-password"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      fullWidth
      margin="dense"
      slotProps={{ htmlInput: { "aria-label": t.password }, input: { endAdornment: toggle } }}
    />
  );
}
