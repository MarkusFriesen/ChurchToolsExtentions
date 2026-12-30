import {
  getClickTrackOnlineUrl, getConfig, getCueSecret, getFreeShowUrl, getHubCueOrigins, hasChurchTools, isHubMode,
} from '../config';
import { joinUrl, lanAddresses } from './network';
import { pairingCode } from './pairing';
import { watchPeers } from './peer';

/** Says whether FreeShow gets the cues. The iPads do not need it: a wrong address does not stop the hub. */
function logFreeShow(): void {
  const url = getFreeShowUrl();
  if (url) console.log(`[hub] FreeShow at ${url} gets the click cues.`);
  else if (process.env.HUB_FREESHOW_URL?.trim()) {
    console.error('[hub] HUB_FREESHOW_URL is ignored, FreeShow stays off: it must be an address of this computer with a '
      + 'port and nothing else, like http://localhost:5506.');
  }
}

/** Prepares hub mode when the server starts (src/instrumentation.ts); does nothing without it. */
export function startHub(): void {
  if (process.env.NEXT_PHASE === 'phase-production-build') return;
  if (!isHubMode()) {
    const mode = process.env.HUB_MODE?.trim();
    if (mode) console.warn(`[hub] HUB_MODE=${mode} is unknown and ignored; the only value is "offline".`);
    return;
  }
  let code: string;
  try {
    getConfig();
    getCueSecret();
    getHubCueOrigins();
    code = pairingCode();
  } catch (err) {
    // better now than when the band is waiting
    console.error(`[hub] cannot start: ${err instanceof Error ? err.message : 'unknown error'}`);
    process.exit(1);
  }
  watchPeers();
  const port = process.env.PORT || '3000';
  console.log(`[hub] Offline hub: open http://localhost:${port}/hub on this computer. Pairing code: ${code}`);
  for (const { address, adapter } of lanAddresses()) console.log(`[hub]   ${joinUrl(address, port, code)}  (${adapter})`);
  logFreeShow();
  if (process.env.CLICKTRACK_ONLINE_URL?.trim() && !getClickTrackOnlineUrl()) {
    console.error('[hub] CLICKTRACK_ONLINE_URL is ignored, no click tracks are fetched: it must be an address like '
      + 'https://click.example.org.');
  }
  if (process.env.CHURCHTOOLS_URL?.trim() && !hasChurchTools()) {
    console.error('[hub] CHURCHTOOLS_URL is ignored, nobody can sign in: it must be an address like https://mychurch.church.tools.');
  }
}
