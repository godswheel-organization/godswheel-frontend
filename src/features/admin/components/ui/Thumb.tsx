"use client";

import { useState } from "react";
import { cn } from "@/lib/utils/cn";

// Soft tints for sermons without artwork, picked from the id so each keeps its colour.
const TINTS = ["#fbe4e4", "#fdf1d6", "#e0e9fb", "#e8e4fa", "#e1f3e6", "#fdeede", "#f2f4f7"];

function tintOf(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TINTS[hash % TINTS.length];
}

// A sermon's artwork, or its tint while it has none (or it won't load).
export default function Thumb({ id, src, className }: { id: string; src?: string | null; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return src && failed !== src ? (
    // Data URLs and any https host (the API's storage): next/image would need each host listed.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" onError={() => setFailed(src)} className={cn("size-11 shrink-0 rounded-[10px] object-cover", className)} />
  ) : (
    <span aria-hidden className={cn("block size-11 shrink-0 rounded-[10px]", className)} style={{ background: tintOf(id) }} />
  );
}
