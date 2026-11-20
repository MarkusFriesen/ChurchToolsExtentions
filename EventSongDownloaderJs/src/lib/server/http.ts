import { isAxiosError } from 'axios';
import type { ApiError } from '@/lib/types';
import { ConfigError } from './config';
import { describeError, getCtErrorMessage, getStatus } from './churchtools';

/** An error that maps directly to an HTTP response. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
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
    if (err instanceof HttpError) return jsonError(err.status, err.message);
    if (err instanceof ConfigError) {
      console.error(`[api] ${err.message}`);
      return jsonError(500, 'Server is not configured correctly');
    }
    // Only log a sanitized description: axios errors carry request config incl. credentials.
    console.error(`[api] ${describeError(err)}`);
    if (isAxiosError(err) || getStatus(err) !== undefined) {
      return jsonError(502, getCtErrorMessage(err) ?? 'ChurchTools request failed');
    }
    return jsonError(500, 'Internal server error');
  }
}
