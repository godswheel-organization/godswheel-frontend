import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { categoryStyle } from "@/features/sermons/lib/categories";
import { getCategories } from "@/features/sermons/server/getCategories";
import { ROUTES } from "@/lib/routes";
import Container from "@/shared/ui/container/Container";
import Reveal from "@/shared/ui/reveal/Reveal";
import SectionHeading from "@/shared/ui/section-heading/SectionHeading";
import { SECTION_IDS, TOPICS_COPY } from "../content";
import CategoryGridToggle from "./CategoryGridToggle";

// The landing page's categories, from the API's live list (rendered on the server, so they're in the HTML for
// search engines). A few rows show at first (four on phones, two on desktop) with "See more" for the rest. If the API
// can't be reached, a single link to the full directory stands in.
export default async function TopicGrid() {
  const categories = await getCategories();

  return (
    <section id={SECTION_IDS.topics} aria-labelledby="topics-title" className="scroll-mt-24 py-14 sm:py-20">
      <Container>
        <Reveal>
          <SectionHeading id="topics-title" eyebrow={TOPICS_COPY.eyebrow} title={TOPICS_COPY.title} />
        </Reveal>

        {categories.length > 0 ? (
          <CategoryGridToggle
            className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
            items={categories.map((category, index) => {
              const { icon: Icon } = categoryStyle(category.slug);
              return {
                key: category.slug,
                content: (
                  // In a quick cascade; the hover lift is on the link, so Reveal's transition doesn't hold it.
                  <Reveal delayMs={Math.min(index, 9) * 55} className="h-full">
                    <Link
                      href={ROUTES.sermonsByCategory(category.slug)}
                      className="group flex h-full flex-col gap-4 rounded-2xl border border-border bg-surface/40 p-4 transition duration-500 ease-out-expo hover:-translate-y-1 hover:border-brand-500/50 hover:bg-surface hover:shadow-[0_18px_40px_-24px_var(--color-brand-500)] motion-reduce:hover:translate-y-0"
                    >
                      <span className="flex size-11 items-center justify-center rounded-xl bg-brand-500/10 text-brand-500 transition duration-500 ease-out-expo group-hover:scale-105 group-hover:bg-brand-500 group-hover:text-brand-950 motion-reduce:group-hover:scale-100">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span className="text-[0.9375rem] font-medium text-foreground sm:text-base">{category.name}</span>
                    </Link>
                  </Reveal>
                ),
              };
            })}
          />
        ) : (
          <Link
            href={ROUTES.sermons}
            className="mt-8 inline-flex items-center gap-2 font-medium text-brand-500 underline-offset-4 hover:underline"
          >
            Browse all sermons
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </Container>
    </section>
  );
}
