import Link from "next/link";
import { Landmark } from "lucide-react";
import PassageChips from "@/features/bible/components/PassageChips";
import SaveSermonButton from "@/features/library/components/SaveSermonButton";
import SermonNoteCard from "@/features/notes/components/SermonNoteCard";
import SermonPlayButton from "@/features/player/components/SermonPlayButton";
import { ROUTES } from "@/lib/routes";
import PageHeader from "@/shared/layouts/PageHeader";
import Chip from "@/shared/ui/chip/Chip";
import ChipRow from "@/shared/ui/chip/ChipRow";
import Container from "@/shared/ui/container/Container";
import { formatSermonMeta } from "../../lib/formatSermon";
import type { Sermon } from "../../types";
import SermonArtwork from "../SermonArtwork";
import ShareSermonButton from "./ShareSermonButton";
import { primaryCategory, sermonCategories } from "../../lib/categories";

interface SermonDetailProps {
  sermon: Sermon;
}

// Phones: one column, as designed. From md up: the cover on the left (staying in view), details on the right.
export default function SermonDetail({ sermon }: SermonDetailProps) {
  const categories = sermonCategories(sermon);

  return (
    <Container className="py-4 md:py-8">
      <PageHeader
        title="Sermon detail"
        backHref={ROUTES.sermons}
        variant="compact"
        titleAs="p"
        action={<ShareSermonButton sermon={sermon} />}
      />

      <div className="mt-6 md:mt-8 md:grid md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:items-start md:gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-14">
        <SermonArtwork
          category={primaryCategory(sermon)?.slug}
          className="aspect-16/10 w-full rounded-2xl md:sticky md:top-8 md:aspect-square"
          iconClassName="size-12 md:size-16"
        />

        <div className="mt-6 md:mt-0">
          <h1 className="text-lg font-bold leading-snug text-foreground sm:text-xl md:font-serif md:text-3xl md:font-normal md:leading-tight">
            {sermon.title}
          </h1>
          <p className="mt-3 text-base text-foreground">{sermon.preacher}</p>
          <p className="mt-2 text-sm text-muted">{formatSermonMeta(sermon, { withDate: true })}</p>

          <div className="mt-6 flex items-center gap-3 md:max-w-md">
            {/* A little smaller on phones: 48px tall, the full 56px from sm up. */}
            <SermonPlayButton sermon={sermon} className="flex-1 rounded-xl py-3 sm:rounded-2xl sm:py-4" />
            <SaveSermonButton
              sermon={sermon}
              className="size-12 rounded-xl border border-border hover:bg-surface sm:size-14 sm:rounded-2xl"
              iconClassName="size-5 sm:size-6"
            />
          </div>

          {/* With the actions above: writing a note is something you do with this sermon, and here it's in view. */}
          <SermonNoteCard sermon={sermon} className="mt-4 md:max-w-md" />

          {sermon.description && (
            <section aria-labelledby="description-title" className="mt-8">
              <h2 id="description-title" className="text-lg font-semibold text-foreground sm:text-xl">
                Description
              </h2>
              <p className="mt-3 max-w-prose text-[0.9375rem] leading-relaxed text-muted sm:text-base">{sermon.description}</p>
            </section>
          )}

          {/* Each opens in the in-app Bible. */}
          <PassageChips
            references={[sermon.scripture, ...(sermon.scriptureRefs ?? [])].filter((ref): ref is string => Boolean(ref))}
            className="mt-6"
          />

          <ChipRow label="Categories" className="mt-4">
            {categories.map((category) => (
              <li key={category.slug}>
                <Chip href={ROUTES.sermonsByCategory(category.slug)}>{category.name}</Chip>
              </li>
            ))}
          </ChipRow>

          {/* The ministry or church it comes from. */}
          {sermon.source && (
            <section aria-labelledby="source-title" className="mt-6 flex items-start gap-3">
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-muted">
                <Landmark className="size-4" />
              </span>
              <div className="min-w-0">
                <h2 id="source-title" className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Source
                </h2>
                {/* Two lines at most; the whole name on hover. */}
                <p title={sermon.source} className="mt-0.5 line-clamp-2 break-words text-sm text-foreground">
                  {sermon.source}
                </p>
              </div>
            </section>
          )}

          <Link
            href={ROUTES.reportSermon(sermon.id)}
            className="mt-6 inline-block text-sm text-foreground underline underline-offset-4 transition hover:text-brand-300"
          >
            Report an issue with this sermon
          </Link>
        </div>
      </div>
    </Container>
  );
}
