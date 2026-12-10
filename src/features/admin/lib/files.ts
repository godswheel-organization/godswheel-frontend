// Reading the files an admin picks, in the browser, before they're uploaded to the API.

// How long a recording plays, read from the file (or its address) itself; null if the browser can't tell.
export function readAudioDuration(source: File | string): Promise<number | null> {
  return new Promise((resolve) => {
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    const audio = new Audio();
    const finish = (value: number | null) => {
      if (typeof source !== "string") URL.revokeObjectURL(url);
      resolve(value);
    };
    audio.preload = "metadata";
    audio.onloadedmetadata = () => finish(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null);
    audio.onerror = () => finish(null);
    audio.src = url;
  });
}

// "the-baptism-of-jesus_final.mp3" → "The baptism of jesus final": a starting title to edit.
export function titleFromFileName(name: string): string {
  const words = name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "Untitled sermon";
}

// A square crop of an image, scaled down to `size` pixels and saved as a JPEG data URL (small enough to keep).
export async function squareThumbnail(file: File, size = 640): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

// The original image's size, to warn about small artwork.
export async function imageSize(file: File): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
}

// A data URL (the cropped thumbnail) as a file to upload.
export async function blobFromDataUrl(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}

// What the API takes: MP3, M4A and WAV up to 150 MB; JPEG, PNG and WebP up to 5 MB.
export const AUDIO_ACCEPT = "audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,.mp3,.m4a,.wav";
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
export const AUDIO_MAX_BYTES = 157_286_400;
export const THUMBNAIL_MAX_BYTES = 5_242_880;

export type AudioContentType = "audio/mpeg" | "audio/mp4" | "audio/wav";

const AUDIO_BY_EXTENSION: Record<string, AudioContentType> = { mp3: "audio/mpeg", m4a: "audio/mp4", mp4: "audio/mp4", wav: "audio/wav" };
const AUDIO_BY_MIME: Record<string, AudioContentType> = {
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/mp4": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
};

// The type the API is told for an audio file, or null if it doesn't take that kind.
export function audioContentType(file: Pick<File, "name" | "type">): AudioContentType | null {
  const extension = file.name.match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
  return (extension && AUDIO_BY_EXTENSION[extension]) || AUDIO_BY_MIME[file.type.toLowerCase()] || null;
}

// Every upload needs its length, read in the browser (the API doesn't work it out).
export const UNKNOWN_LENGTH = "Couldn't read this recording's length, so it can't be uploaded. Try saving it again as an MP3.";

// Why the API would turn this recording down, or null if it's fine.
export function audioProblem(file: Pick<File, "name" | "type" | "size">): string | null {
  if (!audioContentType(file)) return "Use an MP3, M4A or WAV file.";
  if (file.size > AUDIO_MAX_BYTES) return "The recording is over 150 MB. Use a smaller file.";
  return null;
}
export const MIN_THUMBNAIL_PX = 1000;
