import { isAxiosError } from 'axios';
import type { ApiError } from '@/lib/types';
import { ConfigError } from './config';
import { describeError, getCtErrorMessage, getStatus } from './churchtools';
import { noteRateLimit } from './ctCache';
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
  constructor(
    readonly status: number,
    readonly text: ServerText,
  ) {
    super(renderText(text, messages.en.server));
    this.name = 'HttpError';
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

/** Parses the body as a JSON object (requires the JSON content type). */
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  requireJson(request);
  let body: unknown;
  try {
    body = await request.json();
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
    if (isAxiosError(err) || getStatus(err) !== undefined) {
      return jsonError(502, getCtErrorMessage(err) ?? 'ChurchTools request failed');
    }
    return jsonError(500, 'Internal server error');
  }
}
