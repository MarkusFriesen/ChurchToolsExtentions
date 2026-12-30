import type { Agenda } from '@/lib/types';
import { json, jsonError } from '@/lib/server/http';
import { withSource } from '@/lib/server/source';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withSource(async (source) => {
    const agenda = await source.getAgenda(parseEventId(id));
    return agenda ? json<Agenda>(agenda.value) : jsonError(404, 'No agenda');
  });
}
