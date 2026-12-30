// The address of the offline hub at church, as the normal app shows it to its devices (HUB_LINK_URL).

/**
 * The address as it may be linked and drawn as a QR code: only its origin, http or https, without a user name.
 * null: none, or not one of those. Also checks what a device has saved, before it becomes a link.
 */
export function parseHubLink(raw: unknown): string | null {
  const text = typeof raw === 'string' ? raw.trim() : '';
  const url = text && URL.canParse(text) ? new URL(text) : null;
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password) return null;
  return url.origin;
}

/** Where the link leads: the hub's event list, which asks a new device for the pairing code first. */
export const hubLiveUrl = (hubLink: string): string => `${hubLink}/live`;
