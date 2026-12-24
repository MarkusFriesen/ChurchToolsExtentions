"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { login, submitTotp } from "@/lib/client/api";
import { errorMessage } from "@/lib/errorMessage";
import { useT } from "@/i18n/client";

/** The login in one or two steps: user name and password, then the code if the account has two-factor login. */
export function useLogin(returnPath: string) {
  const { login: { errors } } = useT();
  const router = useRouter();
  const [step, setStep] = useState<"credentials" | "totp">("credentials");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** What is missing in the form. The button stays enabled (like ChurchTools); this is reported on submit instead. */
  function missingInput(): string | null {
    if (step === "credentials") return username.trim() && password ? null : errors.missingCredentials;
    return code.trim() ? null : errors.missingCode;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const missing = missingInput();
    setError(missing);
    if (missing) return;
    setLoading(true);
    try {
      if (step === "totp") {
        await submitTotp(code.trim());
      } else if ((await login(username.trim(), password, rememberMe)).status === "totp") {
        setPassword("");
        setStep("totp");
        setLoading(false);
        return;
      }
      // Keep the loading state until the navigation has happened.
      router.replace(returnPath);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  }

  function backToCredentials() {
    setStep("credentials");
    setCode("");
    setError(null);
  }

  return {
    step, loading, error, onSubmit, backToCredentials,
    credentials: { username, setUsername, password, setPassword, rememberMe, setRememberMe },
    code, setCode,
  };
}

export type Credentials = ReturnType<typeof useLogin>["credentials"];
