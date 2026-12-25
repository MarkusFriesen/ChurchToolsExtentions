/** Called by Next.js once, before the server takes requests. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startHub } = await import('./lib/server/hub/start');
    startHub();
  }
}
