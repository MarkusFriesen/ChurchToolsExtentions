import { getBranding } from '@/lib/server/branding';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Public church branding (name + logo URL). */
export async function GET(): Promise<Response> {
  const { churchName, churchShortName } = await getBranding();
  return Response.json(
    { churchName, churchShortName, logoUrl: '/api/branding/logo' },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
