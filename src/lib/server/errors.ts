/** Reads the errors of requests to ChurchTools (axios errors, and the refusals kept by ctCache.ts). */

interface CtErrorLike {
  status?: number;
  code?: string;
  message?: string;
  response?: { status?: number; data?: { message?: unknown; translatedMessage?: unknown } };
}

export function getStatus(err: unknown): number | undefined {
  const e = err as CtErrorLike | null | undefined;
  return e?.response?.status ?? e?.status;
}

/** The (translated) error message ChurchTools returned, if any. */
export function getCtErrorMessage(err: unknown): string | undefined {
  const data = (err as CtErrorLike | null | undefined)?.response?.data;
  for (const candidate of [data?.translatedMessage, data?.message]) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate.trim().slice(0, 300);
  }
  return undefined;
}

/** Log-safe description. Never serialize the error itself: axios errors contain request bodies and cookies. */
export function describeError(err: unknown): string {
  const e = err as CtErrorLike | null | undefined;
  const parts = [e?.code, getStatus(err) !== undefined ? `status ${getStatus(err)}` : undefined, e?.message].filter(Boolean);
  return parts.length ? parts.join(' - ') : 'unknown error';
}
