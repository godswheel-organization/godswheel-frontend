"use client";

import { useEffect, useId, useState } from "react";
import { FileAudio, Upload } from "lucide-react";
import { isApiId } from "@/features/sermons/lib/apiSermon";
import { API_BASE_URL } from "@/lib/api/auth/apiBase";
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
}

// The recording: a preview player, its file name and length, and (in the editor) a way to replace it.
export default function AudioCard({ sermonId, hasAudio, fileName, durationSeconds, onReplace, error }: AudioCardProps) {
  const inputId = useId();
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [catalogueUrl, setCatalogueUrl] = useState<string | null>(null);

  // Only a catalogue sermon (one with no file name of ours) plays from the API's own audio address; one uploaded here
  // has an id of the same shape, but the API has never heard of it.
  const fromCatalogue = hasAudio && !fileName && isApiId(sermonId);

  useEffect(() => {
    if (!fromCatalogue || localUrl) return;
    let cancelled = false;
    fetch(`${API_BASE_URL}/sermons/${encodeURIComponent(sermonId)}/audio`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { data?: { url?: string } } | null) => {
        if (!cancelled && body?.data?.url) setCatalogueUrl(body.data.url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sermonId, fromCatalogue, localUrl]);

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
              <span className="text-sm text-muted">{fromCatalogue ? "Preview loads from the catalogue…" : "No preview: until the API takes uploads, the recording stays on the computer it was chosen on."}</span>
            </div>
          )}
          <p className="text-sm text-muted">
            <span className="font-medium text-foreground">{fileName ?? "From the catalogue"}</span>
            {" · "}
            {formatClock(durationSeconds)}
          </p>
        </>
      ) : (
        <p className="text-sm text-muted">
          No recording yet.{onReplace && " Every sermon needs one, drafts included."}
        </p>
      )}
      {error && <p className="text-sm text-error-600">{error}</p>}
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
