"use client";

import { useId, useState } from "react";
import { ImagePlus } from "lucide-react";
import { IMAGE_ACCEPT, imageSize, MIN_THUMBNAIL_PX, squareThumbnail } from "../../lib/files";
import { Card } from "../ui/Card";
import { smallButton } from "../ui/styles";

// The sermon's artwork: square, cropped to the middle. Without one, listeners see the category's icon. Without
// onChange it's shown read-only, with the note.
export default function ThumbnailCard({ value, onChange, note: readOnlyNote }: { value: string | null; onChange?: (dataUrl: string | null) => void; note?: string }) {
  const inputId = useId();
  const [note, setNote] = useState<string | null>(null);

  if (!onChange) {
    return (
      <Card aria-labelledby="thumb-title" className="flex flex-col gap-4 p-5">
        <h2 id="thumb-title" className="text-base font-semibold text-foreground">
          Thumbnail
        </h2>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element -- the API's storage address
          <img src={value} alt="Current thumbnail" className="aspect-square w-full max-w-60 rounded-xl border border-border object-cover" />
        ) : (
          <p className="text-sm text-muted">No thumbnail. Listeners see the category&rsquo;s icon.</p>
        )}
        {readOnlyNote && <p className="text-xs text-muted">{readOnlyNote}</p>}
      </Card>
    );
  }

  const pick = async (file: File) => {
    setNote(null);
    try {
      const { width, height } = await imageSize(file);
      if (Math.min(width, height) < MIN_THUMBNAIL_PX) setNote(`This image is ${width} × ${height} px. It may look soft on large screens.`);
      onChange(await squareThumbnail(file));
    } catch {
      setNote("Couldn't read that image. Try a JPEG or PNG.");
    }
  };

  const input = (
    <input
      id={inputId}
      type="file"
      accept={IMAGE_ACCEPT}
      className="sr-only"
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void pick(file);
      }}
    />
  );

  return (
    <Card aria-labelledby="thumb-title" className="flex flex-col gap-4 p-5">
      <h2 id="thumb-title" className="text-base font-semibold text-foreground">
        Thumbnail <span className="font-normal text-muted">(optional)</span>
      </h2>
      {value ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a data URL from this browser */}
          <img src={value} alt="Current thumbnail" className="aspect-square w-full max-w-60 rounded-xl border border-border object-cover" />
          <div className="flex flex-wrap gap-2.5">
            <label htmlFor={inputId} className={`${smallButton} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-brand-500`}>
              Replace
              {input}
            </label>
            <button type="button" className={smallButton} onClick={() => onChange(null)}>
              Remove
            </button>
          </div>
        </>
      ) : (
        <label
          htmlFor={inputId}
          className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border-2 border-dashed border-gray-300 px-4 py-7 text-center transition hover:border-brand-300 hover:bg-brand-25 has-focus-visible:border-brand-500"
        >
          <ImagePlus className="size-7 text-brand-500" strokeWidth={1.5} aria-hidden />
          <span className="text-sm font-semibold text-foreground">Upload a thumbnail</span>
          <span className="text-xs text-muted">Square, at least 1000 × 1000 px</span>
          {input}
        </label>
      )}
      {note && <p className="text-xs text-warning-700">{note}</p>}
    </Card>
  );
}
