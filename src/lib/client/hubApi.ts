// Songs Hub on its own computer: its settings, and turning it off.

import type { HubAddresses, HubSaved, HubSettings, LauncherAnswers } from "@/lib/hubSettings";
import { requestJson } from "./api";

const send = (method: "PUT" | "POST", body: object = {}): RequestInit => ({ method, body: JSON.stringify(body) });

export const saveHubAddresses = (addresses: HubAddresses) =>
  requestJson<HubSaved>("/api/hub/settings", send("PUT", addresses));

export const setAutostart = (on: boolean) =>
  requestJson<LauncherAnswers["autostart"]>("/api/hub/settings/autostart", send("PUT", { on }));

export const restartClickTrack = () => requestJson<object>("/api/hub/settings/restart", send("POST"));

export const turnOffHub = () => requestJson<object>("/api/hub/off", send("POST"));

const RETRY_MS = 400;

/** Waits until the hub runs again with its new settings; `run` is the one before (HubSettings.run). */
export async function waitForRestart(run: number): Promise<void> {
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    const now = await requestJson<HubSettings>("/api/hub/settings").catch(() => null);
    if (now && now.run !== run) return;
  }
}
