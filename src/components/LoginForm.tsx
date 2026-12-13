"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Link from "@mui/material/Link";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import { login, submitTotp } from "@/lib/client/api";
import { branding } from "@/lib/branding";
import { useT } from "@/i18n/client";

export default function LoginForm({
  returnPath,
  churchToolsUrl,
  churchName,
  hasLogo,
}: {
  /** Path of this app to open after the login (checked on the server). */
  returnPath: string;
  churchToolsUrl: string | null;
  churchName: string;
  /** Decided on the server, so a missing logo never renders a broken image (even before hydration). */
  hasLogo: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [logoFailed, setLogoFailed] = useState(!hasLogo);
  const [step, setStep] = useState<"credentials" | "totp">("credentials");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    // The button stays enabled (like ChurchTools); missing input is reported on submit instead.
    if (step === "credentials" ? !username.trim() || !password : !code.trim()) {
      setError(
        step === "credentials"
          ? t.login.errors.missingCredentials
          : t.login.errors.missingCode,
      );
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (step === "credentials") {
        const result = await login(username.trim(), password, rememberMe);
        if (result.status === "totp") {
          setPassword("");
          setStep("totp");
          setLoading(false);
          return;
        }
      } else {
        await submitTotp(code.trim());
      }
      // Keep the loading state until the navigation has happened.
      router.replace(returnPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  }

  function backToCredentials() {
    setStep("credentials");
    setCode("");
    setError(null);
  }

  const submitDisabled = loading;

  return (
    <Box sx={{ width: "100%", maxWidth: 400 }}>
      <Typography
        variant="overline"
        component="p"
        sx={{
          textAlign: "center",
          color: "text.secondary",
          letterSpacing: "0.08em",
          fontWeight: 600,
          m: 0,
          mb: 1.5,
        }}
      >
        {branding.appName}
      </Typography>

      <Box
        sx={{
          bgcolor: "#ffffff",
          border: "1px solid #e5e7eb",
          borderRadius: "8px",
          boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
          overflow: "hidden",
        }}
      >
        {/* ChurchTools header */}
        <Box sx={{ p: 2.5, display: "flex", justifyContent: "center" }}>
          <Image
            src="/churchtools-logo.png"
            alt="ChurchTools"
            width={250}
            height={41}
            priority
            style={{ width: 250, maxWidth: "100%", height: "auto" }}
          />
        </Box>
        <Divider />

        <Box sx={{ p: { xs: 2.5, sm: 3 } }}>
          {/* Church identity */}
          {!logoFailed && (
            <Box
              sx={{
                width: 64,
                height: 64,
                mx: "auto",
                mb: 1.5,
                border: "1px solid #e5e7eb",
                borderRadius: "8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                p: 0.75,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/api/branding/logo"
                alt={churchName}
                onError={() => setLogoFailed(true)}
                style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
              />
            </Box>
          )}
          <Typography
            variant="subtitle1"
            component="h1"
            sx={{ textAlign: "center", fontWeight: 700, lineHeight: 1.3, mb: 2.5 }}
          >
            {churchName}
          </Typography>

          <Box component="form" onSubmit={handleSubmit} noValidate>
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            {step === "credentials" ? (
              <>
                <TextField
                  placeholder={t.login.form.username}
                  name="username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={loading}
                  autoFocus
                  fullWidth
                  margin="dense"
                  slotProps={{
                    htmlInput: { "aria-label": t.login.form.username },
                  }}
                />
                <TextField
                  placeholder={t.login.form.password}
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  fullWidth
                  margin="dense"
                  slotProps={{
                    htmlInput: { "aria-label": t.login.form.password },
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            edge="end"
                            aria-label={
                              showPassword ? t.login.form.hidePassword : t.login.form.showPassword
                            }
                            onClick={() => setShowPassword((v) => !v)}
                            onMouseDown={(e) => e.preventDefault()}
                          >
                            {showPassword ? <VisibilityOff /> : <Visibility />}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                <FormControlLabel
                  sx={{ mt: 0.5 }}
                  control={
                    <Checkbox
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      disabled={loading}
                    />
                  }
                  label={t.login.form.stayLoggedIn}
                />
              </>
            ) : (
              <>
                <Typography variant="body2" color="text.secondary">
                  {t.login.form.totpPrompt}
                </Typography>
                <TextField
                  placeholder={t.login.form.totpCode}
                  name="totp"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  disabled={loading}
                  autoFocus
                  fullWidth
                  margin="dense"
                  autoComplete="one-time-code"
                  slotProps={{
                    htmlInput: {
                      "aria-label": t.login.form.totpCode,
                      inputMode: "numeric",
                      pattern: "[0-9]*",
                      maxLength: 10,
                    },
                  }}
                />
              </>
            )}

            <Button
              type="submit"
              variant="contained"
              fullWidth
              size="large"
              disabled={submitDisabled}
              sx={{ mt: 2 }}
              startIcon={loading ? <CircularProgress size={18} color="inherit" /> : null}
            >
              {step === "credentials" ? t.login.form.submit : t.login.form.confirm}
            </Button>

            {step === "totp" && (
              <Button fullWidth sx={{ mt: 1 }} onClick={backToCredentials} disabled={loading}>
                {t.common.back}
              </Button>
            )}
          </Box>

          {churchToolsUrl && step === "credentials" && (
            <>
              <Box sx={{ textAlign: "center", mt: 2 }}>
                <Link
                  href={`${churchToolsUrl}/?q=forgotpassword`}
                  target="_blank"
                  rel="noopener noreferrer"
                  variant="body2"
                >
                  {t.login.form.forgotPassword}
                </Link>
              </Box>
              <Divider sx={{ my: 2.5, color: "text.secondary", fontSize: "0.875rem" }}>
                {t.login.form.noAccount}
              </Divider>
              <Button
                component="a"
                href={`${churchToolsUrl}/register`}
                target="_blank"
                rel="noopener noreferrer"
                variant="outlined"
                fullWidth
                size="large"
              >
                {t.login.form.register}
              </Button>
            </>
          )}
        </Box>
      </Box>

      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ display: "block", mt: 2, textAlign: "center" }}
      >
        {t.login.form.privacyNote}
      </Typography>
    </Box>
  );
}
