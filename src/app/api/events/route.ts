import type { CtEvent } from '@/lib/types';
import { withChurchTools } from '@/lib/server/auth';
import { json } from '@/lib/server/http';
import { toCtEvent } from '@/lib/server/mappers';
import { readEvents } from '@/lib/server/serviceData';
import { parseDateRange } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  return withChurchTools(async (churchTools) => {
    const { from, to } = parseDateRange(new URL(request.url).searchParams);
    const events = await readEvents(churchTools, from, to);
    return json<CtEvent[]>(events.map(toCtEvent));
  });
}
