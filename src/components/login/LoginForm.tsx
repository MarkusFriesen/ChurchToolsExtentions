"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import { useLogin } from "@/hooks/useLogin";
import { useT } from "@/i18n/client";
import AccountLinks from "./AccountLinks";
import CredentialsFields from "./CredentialsFields";
import TotpField from "./TotpField";

interface LoginFormProps {
  /** Path of this app to open after the login (checked on the server). */
  returnPath: string;
  churchToolsUrl: string | null;
}

/** Login with the ChurchTools account. */
export default function LoginForm({ returnPath, churchToolsUrl }: LoginFormProps) {
  const { common, login: { form: t } } = useT();
  const { step, loading, error, onSubmit, backToCredentials, credentials, code, setCode } = useLogin(returnPath);

  return (
    <>
      <Box component="form" onSubmit={onSubmit} noValidate>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {step === "credentials"
          ? <CredentialsFields values={credentials} disabled={loading} />
          : <TotpField value={code} onChange={setCode} disabled={loading} />}
        <Button
          type="submit"
          variant="contained"
          fullWidth
          size="large"
          disabled={loading}
          sx={{ mt: 2 }}
          startIcon={loading ? <CircularProgress size={18} color="inherit" /> : null}
        >
          {step === "credentials" ? t.submit : t.confirm}
        </Button>
        {step === "totp" && (
          <Button fullWidth sx={{ mt: 1 }} onClick={backToCredentials} disabled={loading}>{common.back}</Button>
        )}
      </Box>
      {churchToolsUrl && step === "credentials" && <AccountLinks churchToolsUrl={churchToolsUrl} />}
    </>
  );
}
