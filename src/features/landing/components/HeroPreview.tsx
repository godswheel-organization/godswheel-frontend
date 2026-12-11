import { BookOpen, Bookmark, Play, SkipBack, SkipForward } from "lucide-react";
import SermonArtwork from "@/features/sermons/components/SermonArtwork";
import { formatPlaybackTime } from "@/features/sermons/lib/formatSermon";
import type { Sermon } from "@/features/sermons/types";
import { primaryCategory } from "@/features/sermons/lib/categories";

interface HeroPreviewProps {
  sermon: Sermon;
}

// How far through the sermon the illustrative progress bar sits.
const PREVIEW_PROGRESS = 0.4;

// The two notes beside the player.
const NOTE = "flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm text-foreground shadow-theme-lg";

// The equaliser beside "Now playing": each bar's height while still (reduced motion), and where it starts in the loop.
const EQ_BARS = [
  { height: "h-2", delay: "motion-safe:[animation-delay:-0.2s]" },
  { height: "h-3", delay: "motion-safe:[animation-delay:-0.65s]" },
  { height: "h-2.5", delay: "motion-safe:[animation-delay:-0.95s]" },
];

// The player, to show what listening looks like. Not interactive: the controls are decoration. It settles in just
// after the headline starts, then the progress fills and the two notes slide in from the sides and float.
export default function HeroPreview({ sermon }: HeroPreviewProps) {
  const totalSeconds = sermon.durationSeconds ?? 0;

  return (
    <figure className="landing-scroll-drift relative mx-auto w-full max-w-md lg:max-w-none">
      <div
        aria-hidden
        className="absolute -inset-6 rounded-[2.5rem] bg-brand-500/10 blur-3xl"
      />

      <div className="relative rounded-3xl border border-border bg-surface/80 p-5 shadow-theme-xl backdrop-blur motion-safe:animate-settle motion-safe:[animation-delay:260ms] sm:p-6">
        <div className="flex items-center justify-between text-xs font-medium text-muted">
          <span className="inline-flex items-center gap-2">
            <span aria-hidden className="flex h-3 items-end gap-[3px]">
              {EQ_BARS.map(({ height, delay }, index) => (
                <span key={index} className={`w-[3px] origin-bottom rounded-full bg-brand-500 ${height} motion-safe:h-3 motion-safe:animate-eq ${delay}`} />
              ))}
            </span>
            Now playing
          </span>
          <span>{primaryCategory(sermon)?.name}</span>
        </div>

        <SermonArtwork
          category={primaryCategory(sermon)?.slug}
          className="mt-4 aspect-video w-full rounded-2xl sm:aspect-4/3"
          iconClassName="size-16"
        />

        <figcaption className="mt-5">
          {/* Two lines at most, then "…" (the full title on hover). */}
          <p
            title={sermon.title}
            className="line-clamp-2 font-serif text-[18px] text-foreground sm:text-2xl"
          >
            {sermon.title}
          </p>
          <p className="mt-1 text-sm text-muted">{sermon.preacher}</p>
        </figcaption>

        <div aria-hidden className="mt-5">
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-raised">
            <div
              className="h-full origin-left rounded-full bg-brand-500 motion-safe:animate-fill motion-safe:[animation-delay:900ms]"
              style={{ width: `${PREVIEW_PROGRESS * 100}%` }}
            />
          </div>
          {totalSeconds > 0 && (
            <div className="mt-2 flex justify-between text-xs text-gray-400">
              <span>{formatPlaybackTime(totalSeconds * PREVIEW_PROGRESS)}</span>
              <span>{formatPlaybackTime(totalSeconds)}</span>
            </div>
          )}

          <div className="mt-4 flex items-center justify-center gap-8 text-muted">
            <SkipBack className="size-5" />
            <span className="flex size-14 items-center justify-center rounded-full bg-brand-500 text-brand-950 shadow-theme-lg">
              <Play className="size-6 translate-x-0.5 fill-current" />
            </span>
            <SkipForward className="size-5" />
          </div>
        </div>
      </div>

      {/* Each note: the outer element slides in, the inner one floats (out of step with the other). */}
      {sermon.scripture && (
        <div
          aria-hidden
          className="absolute -left-4 top-24 hidden motion-safe:animate-slide-from-left motion-safe:[animation-delay:1100ms] sm:block lg:-left-10"
        >
          <div className={`${NOTE} motion-safe:animate-float`}>
            <BookOpen className="size-4 text-brand-500" />
            {sermon.scripture}
          </div>
        </div>
      )}
      <div
        aria-hidden
        className="absolute -right-4 top-[42%] hidden motion-safe:animate-slide-from-right motion-safe:[animation-delay:1300ms] sm:block lg:-right-8"
      >
        <div className={`${NOTE} motion-safe:animate-float motion-safe:[animation-delay:-3.5s] motion-safe:[animation-duration:8s]`}>
          <Bookmark className="size-4 fill-current text-brand-500" />
          Saved to library
        </div>
      </div>
    </figure>
  );
}
