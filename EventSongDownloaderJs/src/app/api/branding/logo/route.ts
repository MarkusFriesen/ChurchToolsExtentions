import { getLogo } from '@/lib/server/branding';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Public church logo (ChurchTools instance logo or CHURCH_LOGO_URL). */
export async function GET(): Promise<Response> {
  const logo = await getLogo();
  if (!logo) {
    return Response.json({ error: 'No logo' }, { status: 404, headers: { 'Cache-Control': 'public, max-age=60' } });
  }
  const headers: Record<string, string> = {
    'Content-Type': logo.contentType,
    'Content-Length': String(logo.bytes.byteLength),
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  };
  if (logo.contentType === 'image/svg+xml') {
    headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'";
  }
  return new Response(logo.bytes as BodyInit, { status: 200, headers });
}
