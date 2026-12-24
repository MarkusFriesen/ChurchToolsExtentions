import { remoteDiffers } from '../manifestEntry';
import * as store from '../store';
import type { RemoteFile, StoredSyncJob } from '../store';
import { warn } from './report';

/** Decides which files a job downloads. */

/** A ChurchTools file and the name it gets in the store. */
interface Candidate {
  localName: string;
  remote: RemoteFile;
}

/** `verify`: there is a local file the manifest does not know. */
type WorkMode = 'add' | 'update' | 'verify';

export interface WorkItem extends Candidate {
  mode: WorkMode;
}

/** Picks the files to sync (configured extensions, first file per name wins) and warns about duplicates. */
export function selectCandidates(job: StoredSyncJob, files: RemoteFile[], extensions: readonly string[]): Candidate[] {
  const matching = files.filter((f) => store.matchesExtension(f.name, extensions));
  job.filesMatched = matching.length;
  const firstByName = new Map<string, RemoteFile>();
  const candidates: Candidate[] = [];
  for (const remote of matching) {
    const localName = store.toLocalName(remote.name);
    if (!localName) {
      warn(job, (m) => m.warnInvalidFileName(remote.name, remote.songName));
      continue;
    }
    const key = localName.toLowerCase();
    const first = firstByName.get(key);
    if (first) {
      warn(job, (m) => m.warnDuplicateFileName(first, remote));
      continue;
    }
    firstByName.set(key, remote);
    candidates.push({ localName, remote });
  }
  return candidates;
}

export async function planDownloads(job: StoredSyncJob, candidates: Candidate[]): Promise<WorkItem[]> {
  const manifest = await store.getManifestEntries();
  const work: WorkItem[] = [];
  for (const { localName, remote } of candidates) {
    const local = await store.statLocalFile(localName);
    const entry = manifest[localName];
    if (local && entry && !remoteDiffers(entry, remote)) {
      job.unchanged++; // like the C# tool: present and same modifiedDate => skip
      continue;
    }
    if (local && entry && !(await store.isUnchangedSinceSync(local, entry))) {
      job.skippedLocalChanges++;
      warn(job, (m) => m.warnChangedBothSides(localName));
      continue;
    }
    work.push({ localName, remote, mode: !local ? 'add' : entry ? 'update' : 'verify' });
  }
  return work;
}
