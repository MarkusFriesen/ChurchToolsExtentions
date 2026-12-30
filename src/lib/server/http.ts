import { isAxiosError } from 'axios';
import type { ApiError } from '@/lib/types';
import { ConfigError } from './config';
import { describeError, getCtErrorMessage, getStatus } from './errors';
import { noteRateLimit } from './ctCache';
import { readLimited } from './readLimited';
import { messages, type Messages } from '@/i18n/messages';
import { getMessages } from '@/i18n/server';

/**
 * Text of an error the user sees: a function of the server texts, answered in the request's language
 * (`(m) => m.invalidFileUrl`). A plain string is passed through as is (technical errors, English).
 */
export type ServerText = string | ((m: Messages['server']) => string);

/** A server text in the given language. */
export function renderText(text: ServerText, m: Messages['server']): string {
  return typeof text === 'string' ? text : text(m);
}

/** An error that maps directly to an HTTP response. Its `message` is the English text (for logs). */
export class HttpError extends Error {
  readonly status: number;
  readonly text: ServerText;

  constructor(status: number, text: ServerText) {
    super(renderText(text, messages.en.server));
    this.name = 'HttpError';
    this.status = status;
    this.text = text;
  }

  /** The text in the language of the current request. */
  async localized(): Promise<string> {
    if (typeof this.text === 'string') return this.text;
    try {
      return renderText(this.text, (await getMessages()).server);
    } catch {
      return this.message; // outside of a request
    }
  }
}

const NO_STORE = { 'Cache-Control': 'no-store' };

export function json<T>(data: T, status = 200): Response {
  return Response.json(data, { status, headers: NO_STORE });
}

export function jsonError(status: number, error: string): Response {
  return json<ApiError>({ error }, status);
}

/** Mutating routes must send application/json (cheap CSRF protection next to sameSite=lax). */
export function requireJson(request: Request): void {
  const type = request.headers.get('content-type') ?? '';
  if (!/^application\/json\s*(;|$)/i.test(type)) {
    throw new HttpError(415, 'Content-Type must be application/json');
  }
}

/**
 * CSRF protection for multipart requests (they cannot be limited to `application/json`):
 * the browser's `Origin` must be this app's host, and `Sec-Fetch-Site` (if sent) same-origin.
 */
export function requireSameOrigin(request: Request): void {
  const forbidden = () => new HttpError(403, (m) => m.foreignOrigin);
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') throw forbidden();
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || request.headers.get('host');
  if (!origin || !host) throw forbidden();
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw forbidden();
  }
  if (originHost.toLowerCase() !== host.toLowerCase()) throw forbidden();
}

/**
 * Whether a page of this app sent the request, or no page at all: browsers name the origin of every POST and, with
 * `Sec-Fetch-Site`, where any other request comes from. Another port of the same host is another origin.
 */
export function isOwnPage(headers: Headers): boolean {
  const site = headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = headers.get('origin');
  if (origin === null) return true;
  return URL.canParse(origin) && new URL(origin).host === headers.get('host')?.toLowerCase();
}

/** Enough for every request of the app except saving a chord sheet. */
const MAX_JSON_BYTES = 256 * 1024;

/** Parses the body as a JSON object (requires the JSON content type); 413 if it is larger than `maxBytes`. */
export async function readJsonObject(
  request: Request,
  maxBytes = MAX_JSON_BYTES,
): Promise<Record<string, unknown>> {
  requireJson(request);
  const bytes = await readLimited(request, maxBytes);
  if (!bytes) throw new HttpError(413, 'Request body is too large');
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'Body must be a JSON object');
  }
  return body as Record<string, unknown>;
}

/** Runs a route body and converts thrown errors into JSON error responses. */
export async function handleRoute(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) return jsonError(err.status, await err.localized());
    if (err instanceof ConfigError) {
      console.error(`[api] ${err.message}`);
      return jsonError(500, 'Server is not configured correctly');
    }
    // Only log a sanitized description: axios errors carry request config incl. credentials.
    console.error(`[api] ${describeError(err)}`);
    if (getStatus(err) === 429) {
      noteRateLimit();
      return jsonError(429, await new HttpError(429, (m) => m.churchToolsBusy).localized());
    }
    if (isAxiosError(err) && !err.response) {
      return jsonError(502, await new HttpError(502, (m) => m.churchToolsUnreachable).localized());
    }
    if (isAxiosError(err) || getStatus(err) !== undefined) {
      return jsonError(502, getCtErrorMessage(err) ?? 'ChurchTools request failed');
    }
    return jsonError(500, 'Internal server error');
  }
}
