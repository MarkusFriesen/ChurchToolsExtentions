"use client";

import { useState } from "react";
import type { Confirmation } from "@/components/settings/ConfirmDialog";
import type { ToastContent } from "@/components/settings/Toast";
import { saveFile } from "@/lib/client/api";
import type { RowAction } from "@/lib/client/rowActions";
import {
  downloadStoredFile, FileExistsError, pullSongFile, pushSongFile, uploadToStore,
} from "@/lib/client/syncApi";
import { errorMessage } from "@/lib/errorMessage";
import type { SongFileRow, UploadResult } from "@/lib/syncTypes";
import { useT } from "@/i18n/client";

interface Options {
  /** A file has changed; `row`: its new state, if it is known already. */
  onChanged: (row: SongFileRow | null) => void;
  onUploaded: (name: string) => void;
}

/** What can be done with single files: load, upload, save. Asks before anything is overwritten. */
export function useSongFileActions({ onChanged, onUploaded }: Options) {
  const { settings: { page: p } } = useT();
  const [busyName, setBusyName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [toast, setToast] = useState<ToastContent | null>(null);

  const showError = (err: unknown) => setToast({ severity: "error", text: errorMessage(err) });

  async function run(row: SongFileRow, work: () => Promise<void>) {
    setBusyName(row.name);
    try {
      await work();
    } catch (err) {
      showError(err);
    } finally {
      setBusyName(null);
    }
  }

  function changed(updated: SongFileRow | null, text: string) {
    onChanged(updated);
    setToast({ severity: "success", text });
  }

  function pull(row: SongFileRow) {
    const work = () => run(row, async () => changed(await pullSongFile(row.name), p.pulled(row.name)));
    if (row.status !== "local-changed" && row.status !== "conflict") {
      void work();
      return;
    }
    setConfirmation({
      title: p.overwriteLocal.title,
      text: p.overwriteLocal.text(row.name),
      confirmLabel: p.overwriteLocal.confirm,
      run: work,
    });
  }

  function push(row: SongFileRow) {
    const target = [
      row.songName && p.push.targetSong(row.songName),
      row.arrangementName && p.push.targetArrangement(row.arrangementName),
    ].filter(Boolean).join(", ");
    const replaces = p.push.replace(row.name, target) + (row.status === "conflict" ? p.push.conflictLoss : "");
    setConfirmation({
      title: p.push.title,
      text: row.status === "local-only" ? p.push.create(row.name, target) : replaces,
      confirmLabel: p.push.confirm,
      run: () => run(row, async () => changed(await pushSongFile(row.name), p.pushed(row.name))),
    });
  }

  function onAction(row: SongFileRow, action: RowAction) {
    if (action === "pull") pull(row);
    else if (action === "push") push(row);
    else void run(row, async () => saveFile(await downloadStoredFile(row.name), row.name));
  }

  function uploaded(result: UploadResult) {
    setToast({ severity: "success", text: p.uploaded(result.name, result.replaced) });
    onUploaded(result.name);
  }

  async function replaceStored(file: File) {
    try {
      uploaded(await uploadToStore(file, true));
    } catch (err) {
      showError(err);
    }
  }

  async function upload(file: File) {
    setUploading(true);
    try {
      uploaded(await uploadToStore(file, false));
    } catch (err) {
      if (err instanceof FileExistsError) {
        setConfirmation({
          title: p.replaceFile.title,
          text: p.replaceFile.text(err.message, file.name),
          confirmLabel: p.replaceFile.confirm,
          run: () => replaceStored(file),
        });
      } else {
        showError(err);
      }
    } finally {
      setUploading(false);
    }
  }

  return {
    /** Name of the file something is being done with. */
    busyName,
    uploading, upload, onAction, confirmation, toast,
    closeConfirmation: () => setConfirmation(null),
    closeToast: () => setToast(null),
  };
}
