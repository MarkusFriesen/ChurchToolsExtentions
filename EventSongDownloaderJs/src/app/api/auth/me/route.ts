import { getCurrentUser } from '@/lib/server/auth';
import { json, jsonError } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  return user ? json({ user }) : jsonError(401, 'unauthenticated');
}
