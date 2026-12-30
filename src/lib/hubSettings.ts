// What the hub's settings page shows and changes, and what the hub and the launcher of Songs Hub (hub/launcher) say to
// each other for it. The hub only passes questions on: the launcher checks them again and does the work.

export interface HubAddresses {
  churchTools: string;
  /** Empty: the church has none. */
  clickTrackOnline: string;
}

export type AddressProblem = 'missing' | 'invalid' | 'notHttps' | 'notPlain' | 'notChurchTools' | 'noClickTrack';
export type AddressProblems = Partial<Record<keyof HubAddresses, AddressProblem>>;

/** `portTaken`, `ended`: the launcher tries again by itself, less and less often. `absent`: not installed. */
export type HubServerState = 'starting' | 'running' | 'portTaken' | 'ended' | 'stopped' | 'absent';
export interface HubServer {
  id: 'hub' | 'clickTrack';
  state: HubServerState;
  port: number;
}

export interface HubSettings {
  /** Names this run of the hub: another one after a restart. */
  run: number;
  addresses: HubAddresses;
  servers: HubServer[];
  /** Whether Songs Hub starts when the person signs in to the computer; null: it cannot be told or changed here. */
  autostart: boolean | null;
}

/** What came of saving: what is wrong with the addresses, or whether the hub restarts with them now. */
export type HubSaved = { problems: AddressProblems } | { restarts: boolean };

/** The questions of the hub, each with its answer. */
export interface LauncherAnswers {
  /** `askAutostart`: no installer has asked the person (macOS), so the hub's page does, once. */
  mustAskAutostart: { askAutostart: boolean };
  settings: HubSettings;
  save: HubSaved;
  startClickTrack: { ok: true };
  autostart: { autostart: boolean | null };
  quit: { ok: true };
}

export type LauncherQuestion =
  /** `startClickTrack`: now, if it is down, and not when the launcher tries again by itself. */
  | { ask: 'mustAskAutostart' | 'settings' | 'startClickTrack' | 'quit' }
  | { ask: 'save'; addresses: HubAddresses }
  | { ask: 'autostart'; on: boolean };
