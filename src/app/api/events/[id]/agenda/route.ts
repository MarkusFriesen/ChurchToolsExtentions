import type { Agenda } from '@/lib/types';
import { withChurchTools } from '@/lib/server/auth';
import { getStatus } from '@/lib/server/churchtools';
import { HttpError, json, jsonError } from '@/lib/server/http';
import { toAgenda } from '@/lib/server/mappers';
import { readAgenda, readEvent } from '@/lib/server/serviceData';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withChurchTools(async (churchTools) => {
    const eventId = parseEventId(id);
    try {
      const agenda = await readAgenda(churchTools, eventId, await readEvent(churchTools, eventId));
      return json<Agenda>(toAgenda(agenda.value));
    } catch (err) {
      if (!(err instanceof HttpError) && getStatus(err) === 404) return jsonError(404, 'No agenda');
      throw err;
    }
  });
}
