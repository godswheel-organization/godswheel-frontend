"use client";

import { useEffect, useId, useState } from "react";
import { FileAudio, Upload } from "lucide-react";
import { isApiId } from "@/features/sermons/lib/apiSermon";
import { API_BASE_URL } from "@/lib/api/auth/apiBase";
import { getAdminAccessToken } from "../../lib/adminSession";
import { AUDIO_ACCEPT, readAudioDuration } from "../../lib/files";
import { formatClock } from "../../lib/format";
import { Card } from "../ui/Card";
import { smallButton } from "../ui/styles";

interface AudioCardProps {
  sermonId?: string;
  hasAudio: boolean;
  fileName: string | null;
  durationSeconds: number | null;
  // Leave out for a read-only card (the sermon's page).
  onReplace?: (file: File, durationSeconds: number | null) => void;
  error?: string;
  // Shown under a card that can't replace the recording.
  note?: string;
  // Called with a saved recording's length when the sermon has none yet (read from the audio itself).
  onDuration?: (seconds: number) => void;
}

// The recording: a preview player, its file name and length, and (in the editor) a way to replace it.
export default function AudioCard({ sermonId, hasAudio, fileName, durationSeconds, onReplace, error, note, onDuration }: AudioCardProps) {
  const inputId = useId();
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [catalogueUrl, setCatalogueUrl] = useState<string | null>(null);
  const [readDuration, setReadDuration] = useState<number | null>(null);

  // A saved sermon plays from the API's audio address (with the admin's token, so drafts play too); a file just chosen
  // plays from this browser.
  const fromCatalogue = hasAudio && !fileName && isApiId(sermonId);

  useEffect(() => {
    if (!fromCatalogue || localUrl) return;
    let cancelled = false;
    const token = getAdminAccessToken();
    fetch(`${API_BASE_URL}/sermons/${encodeURIComponent(sermonId)}/audio`, { headers: token ? { Authorization: `Bearer ${token}` } : undefined })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { data?: { url?: string } } | null) => {
        if (!cancelled && body?.data?.url) setCatalogueUrl(body.data.url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sermonId, fromCatalogue, localUrl]);

  // A saved sermon with no length yet: it's read from the recording, shown here and passed on to be saved.
  useEffect(() => {
    if (!catalogueUrl || durationSeconds) return;
    let cancelled = false;
    void readAudioDuration(catalogueUrl).then((seconds) => {
      if (cancelled || !seconds) return;
      setReadDuration(seconds);
      onDuration?.(seconds);
    });
    return () => {
      cancelled = true;
    };
    // onDuration is left out: a new function each render shouldn't read the file again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogueUrl, durationSeconds]);

  useEffect(() => () => void (localUrl && URL.revokeObjectURL(localUrl)), [localUrl]);

  const src = localUrl ?? catalogueUrl;

  return (
    <Card aria-labelledby="audio-title" className="flex flex-col gap-4 p-5">
      <h2 id="audio-title" className="text-base font-semibold text-foreground">
        Audio
      </h2>
      {hasAudio ? (
        <>
          {src ? (
            // Native controls: keyboard and screen-reader friendly, and nothing downloads until play.
            <audio controls preload="none" src={src} className="w-full">
              <track kind="captions" />
            </audio>
          ) : (
            <div className="flex items-center gap-3 rounded-xl bg-gray-50 p-3">
              <FileAudio className="size-5 text-brand-500" aria-hidden />
              <span className="text-sm text-muted">{fromCatalogue ? "Loading the preview…" : "No preview available."}</span>
            </div>
          )}
          <p className="text-sm text-muted">
            <span className="font-medium text-foreground">{fileName ?? "Recording"}</span>
            {" · "}
            {formatClock(durationSeconds ?? readDuration)}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted">
          No recording yet.{onReplace && " Every sermon needs one, drafts included."}
        </p>
      )}
      {error && <p className="text-sm text-error-600">{error}</p>}
      {note && !onReplace && <p className="text-xs text-muted">{note}</p>}
      {onReplace && (
        <label htmlFor={inputId} className={`${smallButton} cursor-pointer self-start has-focus-visible:outline-2 has-focus-visible:outline-brand-500`}>
          <Upload className="size-4" aria-hidden />
          {hasAudio ? "Replace audio" : "Choose audio"}
          <input
            id={inputId}
            type="file"
            accept={AUDIO_ACCEPT}
            className="sr-only"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              setLocalUrl(URL.createObjectURL(file));
              onReplace(file, await readAudioDuration(file));
            }}
          />
        </label>
      )}
    </Card>
  );
}
