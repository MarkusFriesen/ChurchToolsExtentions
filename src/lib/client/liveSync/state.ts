// State of the live sync, as shown to the user.

export type LiveSyncStatus = "off" | "connecting" | "live" | "offline";

export interface LiveSyncState {
  status: LiveSyncStatus;
  /** The server's stream is there (or broke only just now). The cues of the click track come only this way. */
  server: boolean;
  /** How many of the other devices are connected directly. */
  direct: number;
  /** Counts the connections made to the server: what this device sees is reported again after each. */
  connection: number;
}
