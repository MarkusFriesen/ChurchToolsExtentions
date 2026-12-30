import type { SessionUser } from '@/lib/types';
import { withChurchTools } from '../auth';
import { churchToolsSource } from './churchtools/source';
import type { ChurchSource } from './types';

export type { ChurchSource } from './types';

/** Wraps a route handler that needs a logged-in user: it gets the church's source as this user sees it. */
export function withSource(handler: (source: ChurchSource, user: SessionUser) => Promise<Response>): Promise<Response> {
  return withChurchTools((ctx) => handler(churchToolsSource(ctx), ctx.user));
}
