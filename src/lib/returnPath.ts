/** Only used to resolve the path; `.invalid` never exists. */
const BASE = "http://app.invalid";

/**
 * Where to go after logging in: `next` if it is a path of this app (never another site), else "/".
 * Used by the login page, so the Live section (e.g. the installed app) comes back to Live after a login.
 *
 * Resolved like the browser does it, which ignores tabs and line breaks and reads "\" as "/": what looks like a path
 * can be another site.
 */
export function safeReturnPath(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return "/";
  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return "/";
  }
  const path = `${url.pathname}${url.search}${url.hash}`;
  // "/.//site" resolves to the path "//site", which would again be another site
  if (url.origin !== BASE || path.startsWith("//")) return "/";
  if (path.startsWith("/login") || path.startsWith("/api/")) return "/";
  return path;
}
