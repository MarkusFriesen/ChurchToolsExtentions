/**
 * Where to go after logging in: `next` if it is a path of this app (never another site), else "/".
 * Used by the login page, so the Live section (e.g. the installed app) comes back to Live after a login.
 */
export function safeReturnPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  if (next.startsWith("/login") || next.startsWith("/api/")) return "/";
  return next;
}
