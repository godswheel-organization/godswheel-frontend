import type { Metadata } from "next";
import FeaturedSermonCard from "@/features/home/components/FeaturedSermonCard";
import ForYourListening from "@/features/home/components/ForYourListening";
import { HOME_COPY } from "@/features/home/content";
import { getHome } from "@/features/home/server/getHome";
import CategoryChips from "@/features/sermons/components/CategoryChips";
import { getCategories } from "@/features/sermons/server/getCategories";
import { getLatestSermons } from "@/features/sermons/server/getSermon";
import { ROUTES } from "@/lib/routes";
import Container from "@/shared/ui/container/Container";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Home",
  description: "Pick up where you left off, and find sermons chosen for your listening.",
  path: ROUTES.home,
});

export default async function HomePage() {
  // What the admins chose (Home & Curation). Without it (the API down), the newest sermon leads and the next six follow.
  const [categories, latest, home] = await Promise.all([getCategories(), getLatestSermons(7), getHome()]);
  const featured = home.lead ?? latest[0];
  const picks = home.picks.length > 0 ? home.picks : latest.filter((sermon) => sermon.id !== featured?.id).slice(0, 6);
  // "Latest sermon" only when it is: admins can choose an older one.
  const label = featured && latest[0] && featured.id !== latest[0].id ? HOME_COPY.featuredLabel : HOME_COPY.latestLabel;

  return (
    <Container className="flex flex-col gap-8 py-6 md:gap-10 md:py-10">
      <h1 className="sr-only">Home</h1>
      {featured && <FeaturedSermonCard sermon={featured} label={label} />}
      {categories.length > 0 && (
        <CategoryChips categories={categories} hrefFor={(slug) => (slug ? ROUTES.sermonsByCategory(slug) : ROUTES.sermons)} />
      )}
      {picks.length > 0 && <ForYourListening sermons={picks} />}
    </Container>
  );
}
