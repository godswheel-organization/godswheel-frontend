"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import toast from "react-hot-toast";
import { useCreateSermonMutation } from "../../api/adminApi";
import { audioContentType, AUDIO_MAX_BYTES, readAudioDuration, titleFromFileName, UNKNOWN_LENGTH } from "../../lib/files";
import { plural } from "../../lib/format";
import type { AdminScripture } from "../../types";
import { adminErrorMessage } from "../ui/states";
import BulkUploadDialog from "./BulkUploadDialog";
import BulkUploadTray from "./BulkUploadTray";

export const TITLE_MAX = 160;
export const DESCRIPTION_MAX = 600;

export interface Row {
  id: string;
  file: File;
  title: string;
  // undefined while it's being read from the file.
  duration?: number | null;
  // Each sermon's own: no two recordings share a description or passage, and each is filed under its own categories
  // (the first is the main one).
  description: string;
  scriptures: AdminScripture[];
  categoryIds: string[];
  state: "waiting" | "saving" | "done" | "failed";
  // While saving: how much of the recording has gone up, 0 to 1.
  progress?: number;
  // What's missing or wrong, found before anything is created.
  problems?: RowProblems;
  // Why the API turned it down.
  error?: string;
}

export type RowProblems = Partial<Record<"title" | "description" | "scriptures" | "categoryIds" | "duration", string>>;

// What the admin can change on one file.
export type RowChange = Partial<Pick<Row, "title" | "description" | "scriptures" | "categoryIds">>;

// What every file in the batch gets: a batch is usually one speaker.
export interface Shared {
  speakerId: string | null;
  language: string;
  source: string;
}

export type SharedProblems = Partial<Record<"speakerId", string>>;

const NO_SHARED: Shared = { speakerId: null, language: "English", source: "" };

// Everything but the source is required, as in the single upload.
function rowProblems(row: Row): RowProblems | undefined {
  const problems: RowProblems = {};
  const title = row.title.trim();
  if (!title) problems.title = "Give it a title.";
  else if (title.length > TITLE_MAX) problems.title = `Keep the title under ${TITLE_MAX} characters.`;
  if (!row.description.trim()) problems.description = "Write a description.";
  if (row.categoryIds.length === 0) problems.categoryIds = "Choose at least one category.";
  if (row.scriptures.length === 0) problems.scriptures = "Add at least one passage.";
  if (row.duration === null) problems.duration = UNKNOWN_LENGTH;
  return Object.keys(problems).length ? problems : undefined;
}

function sharedProblems(shared: Shared): SharedProblems {
  const problems: SharedProblems = {};
  if (!shared.speakerId) problems.speakerId = "Choose the speaker.";
  return problems;
}

const isAudio = (file: File) => audioContentType(file) !== null;
const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
export const isPending = (row: Row) => row.state === "waiting" || row.state === "failed";

// The whole batch's progress, 0 to 1: finished files count whole, the one going up by how much of it has gone.
export function batchProgress(rows: Row[]): number {
  if (rows.length === 0) return 0;
  const sum = rows.reduce((total, row) => total + (row.state === "done" || row.state === "failed" ? 1 : row.state === "saving" ? (row.progress ?? 0) : 0), 0);
  return sum / rows.length;
}

// open: the dialog. minimized: a small panel in the corner while the admin carries on elsewhere.
export type BulkView = "closed" | "open" | "minimized";

interface BulkUploadValue {
  view: BulkView;
  rows: Row[];
  shared: Shared;
  sharedErrors: SharedProblems;
  running: boolean;
  finished: boolean;
  // Opens the dialog, or brings back the batch already under way.
  open: () => void;
  minimize: () => void;
  // Closes and forgets the batch. Not while it's uploading.
  discard: () => void;
  addFiles: (files: File[]) => void;
  changeRow: (id: string, change: RowChange) => void;
  removeRow: (id: string) => void;
  changeShared: (change: Partial<Shared>) => void;
  start: () => Promise<void>;
}

const BulkUploadContext = createContext<BulkUploadValue | null>(null);

export function useBulkUpload(): BulkUploadValue {
  const value = useContext(BulkUploadContext);
  if (!value) throw new Error("useBulkUpload needs a BulkUploadProvider");
  return value;
}

// Several recordings at once. Kept above the admin pages (in the shell), so a batch keeps uploading while the admin
// minimizes it and moves between pages; only closing or reloading the tab stops it (the browser asks first).
export default function BulkUploadProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<BulkView>("closed");
  const [rows, setRows] = useState<Row[]>([]);
  const [shared, setShared] = useState<Shared>(NO_SHARED);
  const [sharedErrors, setSharedErrors] = useState<SharedProblems>({});
  const [running, setRunning] = useState(false);
  const [createSermon] = useCreateSermonMutation();
  // The latest rows, for addFiles's duplicate check without re-creating it on every change.
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const finished = rows.length > 0 && !running && rows.every((row) => row.state === "done" || row.state === "failed");

  // Closing or reloading the tab mid-batch would lose the rest of it.
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const update = useCallback((id: string, change: Partial<Row>) => setRows((current) => current.map((row) => (row.id === id ? { ...row, ...change } : row))), []);

  const addFiles = useCallback(
    (files: File[]) => {
      const usable = files.filter(isAudio);
      const audio = usable.filter((file) => file.size <= AUDIO_MAX_BYTES);
      const fresh = audio.filter((file, index) => !rowsRef.current.some((row) => sameFile(row.file, file)) && audio.findIndex((other) => sameFile(other, file)) === index);
      const notAudio = files.length - usable.length;
      const tooBig = usable.length - audio.length;
      const repeated = audio.length - fresh.length;
      if (notAudio) toast.error(`Skipped ${plural(notAudio, "file")} that ${notAudio === 1 ? "isn't" : "aren't"} MP3, M4A or WAV`);
      if (tooBig) toast.error(`Skipped ${plural(tooBig, "file")} over 150 MB`);
      if (repeated) toast(`Skipped ${plural(repeated, "file")} already in the list`);
      if (fresh.length === 0) return;

      // Files added later start with the last file's categories, since a batch is often one series. Each can be changed.
      const lastCategories = rowsRef.current.findLast(isPending)?.categoryIds ?? [];
      const added: Row[] = fresh.map((file) => ({
        id: crypto.randomUUID(),
        file,
        title: titleFromFileName(file.name),
        description: "",
        scriptures: [],
        categoryIds: lastCategories,
        state: "waiting",
      }));
      setRows((current) => [...current, ...added]);
      // Lengths are read straight away, so they show before anything is created.
      for (const row of added) void readAudioDuration(row.file).then((duration) => update(row.id, { duration }));
    },
    [update]
  );

  const changeRow = useCallback(
    (id: string, change: RowChange) =>
      setRows((current) =>
        current.map((row) => {
          if (row.id !== id) return row;
          // A fixed field's problem goes once it's changed.
          const fixed = Object.keys(change);
          const problems = Object.fromEntries(Object.entries(row.problems ?? {}).filter(([key]) => !fixed.includes(key)));
          return { ...row, ...change, problems: Object.keys(problems).length ? problems : undefined, error: undefined };
        })
      ),
    []
  );

  const removeRow = useCallback((id: string) => setRows((current) => current.filter((row) => row.id !== id)), []);

  const changeShared = useCallback((change: Partial<Shared>) => {
    setShared((current) => ({ ...current, ...change }));
    setSharedErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in change))));
  }, []);

  const start = useCallback(async () => {
    // Lengths still being read are waited for: every upload needs one.
    const todo = await Promise.all(
      rowsRef.current.filter(isPending).map(async (row) => (row.duration === undefined ? { ...row, duration: await readAudioDuration(row.file) } : row))
    );
    // Everything is checked first, so a batch doesn't stop halfway on one file.
    const forAll = sharedProblems(shared);
    setSharedErrors(forAll);
    let invalid = Object.keys(forAll).length > 0;
    for (const row of todo) {
      const problems = rowProblems(row);
      if (problems) invalid = true;
      update(row.id, { problems, duration: row.duration });
    }
    if (invalid) {
      // The fields to fix are in the dialog.
      setView("open");
      toast.error("Some fields need another look.");
      return;
    }

    setRunning(true);
    let made = 0;
    let missed = 0;
    for (const row of todo) {
      update(row.id, { state: "saving", progress: 0, error: undefined });
      const duration = row.duration ?? null;
      // Whole percents only: the browser reports far more often than the bar can show.
      let shown = 0;
      try {
        await createSermon({
          input: {
            title: row.title.trim(),
            speakerId: shared.speakerId,
            categoryIds: row.categoryIds,
            durationSeconds: duration,
            thumbnailUrl: null,
            description: row.description.trim(),
            language: shared.language,
            source: shared.source.trim(),
            scriptures: row.scriptures,
            audioFileName: row.file.name,
            hasAudio: true,
            status: "draft",
            publishedAt: null,
          },
          audio: row.file,
          onProgress: (fraction) => {
            const percent = Math.floor(fraction * 100);
            if (percent === shown) return;
            shown = percent;
            update(row.id, { progress: percent / 100 });
          },
        }).unwrap();
        made++;
        update(row.id, { state: "done", duration, progress: 1 });
      } catch (error) {
        missed++;
        update(row.id, { state: "failed", duration, progress: undefined, error: adminErrorMessage(error) });
      }
    }
    setRunning(false);
    if (made) toast.success(`${plural(made, "draft")} uploaded. They show in the list once the server has processed them.`, { duration: 6000 });
    if (missed) toast.error(`${plural(missed, "file")} couldn't be added. Open the upload to retry ${missed === 1 ? "it" : "them"}.`);
  }, [createSermon, shared, update]);

  const discard = useCallback(() => {
    if (running) return;
    setView("closed");
    setRows([]);
    setShared(NO_SHARED);
    setSharedErrors({});
  }, [running]);

  const value = useMemo<BulkUploadValue>(
    () => ({
      view,
      rows,
      shared,
      sharedErrors,
      running,
      finished,
      open: () => setView("open"),
      minimize: () => setView("minimized"),
      discard,
      addFiles,
      changeRow,
      removeRow,
      changeShared,
      start,
    }),
    [view, rows, shared, sharedErrors, running, finished, discard, addFiles, changeRow, removeRow, changeShared, start]
  );

  return (
    <BulkUploadContext.Provider value={value}>
      {children}
      <BulkUploadDialog />
      <BulkUploadTray />
    </BulkUploadContext.Provider>
  );
}
