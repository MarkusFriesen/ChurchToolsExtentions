import type { SongFileRow } from "@/lib/syncTypes";

/** What can be done with a file: load it from ChurchTools, upload it there, save it on this device. */
export type RowAction = "pull" | "push" | "download";

/** The obvious next step of a file (a conflict has two ways out), or none. */
function nextStep({ status, canPush }: SongFileRow): RowAction[] {
  switch (status) {
    case "conflict":
      // without the edit right a conflict has one way out: load the ChurchTools version
      return canPush ? ["pull", "push"] : ["pull"];
    case "remote-newer":
    case "remote-only":
      return ["pull"];
    case "local-changed":
    case "local-only":
      return canPush ? ["push"] : [];
    default:
      return [];
  }
}

/** The actions of a file: `primary` get a button, `more` are in the menu. */
export function actionsOf(row: SongFileRow): { primary: RowAction[]; more: RowAction[] } {
  const primary = nextStep(row);
  const more: RowAction[] = [];
  if (row.local !== null) more.push("download");
  if (row.remote !== null && !primary.includes("pull")) more.push("pull");
  if (row.canPush && !primary.includes("push")) more.push("push");
  return { primary, more };
}
