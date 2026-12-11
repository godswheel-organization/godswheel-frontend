import { Play } from "lucide-react";
import PlaySermonButton from "@/features/player/components/PlaySermonButton";
import SermonArtwork from "@/features/sermons/components/SermonArtwork";
import { formatSermonMeta } from "@/features/sermons/lib/formatSermon";
import type { Sermon } from "@/features/sermons/types";
import { ROUTES } from "@/lib/routes";
import Button from "@/shared/ui/button/Button";
import { HOME_COPY } from "../content";
import { primaryCategory } from "@/features/sermons/lib/categories";

// Two half-width buttons must each fit one line on a 360px phone.
const PHONE_FIT = "whitespace-nowrap rounded-xl px-3 py-2.5 text-sm sm:rounded-2xl sm:px-7 sm:py-4 sm:text-base";

interface FeaturedSermonCardProps {
  sermon: Sermon;
  // Above the title; "Latest sermon" by default.
  label?: string;
}

// Phones: a compact card with a small cover. From md up: a wide hero card with the cover alongside.
export default function FeaturedSermonCard({ sermon, label = HOME_COPY.latestLabel }: FeaturedSermonCardProps) {
  return (
    <section
      aria-labelledby="featured-sermon-title"
      className="relative overflow-hidden rounded-3xl border border-border bg-surface p-4 sm:p-6 md:grid md:grid-cols-[minmax(0,1fr)_16rem] md:items-center md:gap-8 md:p-8 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div aria-hidden className="bg-brand-glow absolute inset-0 opacity-60" />

      <div className="relative">
        <div className="flex items-start gap-3 sm:gap-4">
          <SermonArtwork category={primaryCategory(sermon)?.slug} className="size-16 shrink-0 sm:size-20 md:hidden" iconClassName="size-6 sm:size-7" />
          <div className="min-w-0 sm:pt-1">
            <p className="text-[12px] text-muted sm:text-sm">{label}</p>
            {/* Two lines at most, then "…": the full title shows on hover, and screen readers read it whole. */}
            <h2
              id="featured-sermon-title"
              title={sermon.title}
              className="mt-0.5 line-clamp-2 text-[15px] font-semibold leading-snug text-foreground sm:mt-1 sm:text-xl md:font-serif md:text-3xl"
            >
              {sermon.title}
            </h2>
            <p className="mt-0.5 text-[12px] text-muted sm:mt-1 sm:text-base">{sermon.preacher}</p>
            <p className="mt-1 hidden text-sm text-gray-400 md:block">{formatSermonMeta(sermon)}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:mt-6 sm:gap-3 md:mt-8 md:flex">
          <PlaySermonButton
            sermon={sermon}
            size="lg"
            className={PHONE_FIT}
            startIcon={<Play className="size-4 fill-current sm:size-5" aria-hidden />}
          >
            {HOME_COPY.listenNow}
          </PlaySermonButton>
          <Button href={ROUTES.sermons} variant="secondary" size="lg" className={PHONE_FIT}>
            {HOME_COPY.browseDirectory}
          </Button>
        </div>
      </div>

      <SermonArtwork category={primaryCategory(sermon)?.slug} className="relative hidden aspect-square w-full rounded-2xl md:flex" iconClassName="size-16" />
    </section>
  );
}
