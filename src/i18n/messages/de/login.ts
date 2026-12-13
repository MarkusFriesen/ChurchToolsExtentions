import type { login as en } from "../en/login";

export const login: typeof en = {
  form: {
    username: "E-Mail-Adresse oder Benutzername",
    password: "Passwort",
    showPassword: "Passwort anzeigen",
    hidePassword: "Passwort verbergen",
    stayLoggedIn: "Eingeloggt bleiben",
    totpPrompt: "Bitte gib den Code aus deiner Authenticator-App ein.",
    totpCode: "2FA-Code",
    submit: "Einloggen",
    confirm: "Bestätigen",
    forgotPassword: "Passwort vergessen?",
    noAccount: "Noch kein Konto?",
    register: "Registrieren",
    privacyNote: "Deine ChurchTools-Zugangsdaten werden nur zur Anmeldung verwendet und nicht gespeichert.",
  },
  errors: {
    missingCredentials: "Bitte E-Mail-Adresse/Benutzername und Passwort eingeben.",
    missingCode: "Bitte den 2FA-Code eingeben.",
  },
};
