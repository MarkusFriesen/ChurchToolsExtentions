// State of the live sync, as shown to the user.

export type LiveSyncStatus = "off" | "connecting" | "live" | "offline";

export interface LiveSyncState {
  status: LiveSyncStatus;
  /** How many of the other devices are connected directly. */
  direct: number;
  /** Counts the connections made to the server: what this device sees is reported again after each. */
  connection: number;
}
