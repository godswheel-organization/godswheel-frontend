import type { Metadata } from "next";
import { cookies } from "next/headers";
import SiteHeaderActions from "@/features/auth/components/SiteHeaderActions";
import ClosingCta from "@/features/landing/components/ClosingCta";
import FeaturedSermons from "@/features/landing/components/FeaturedSermons";
import Hero from "@/features/landing/components/Hero";
import HowItWorks from "@/features/landing/components/HowItWorks";
import MissionStatement from "@/features/landing/components/MissionStatement";
import TopicGrid from "@/features/landing/components/TopicGrid";
import { LANDING_NAV } from "@/features/landing/content";
import { getHome } from "@/features/home/server/getHome";
import { getLatestSermons } from "@/features/sermons/server/getSermon";
import SiteFooter from "@/shared/layouts/SiteFooter";
import SiteHeader from "@/shared/layouts/SiteHeader";
import InstallGuideOnArrival from "@/shared/pwa/install/InstallGuideOnArrival";
import { env } from "@/lib/env";
import { ROUTES } from "@/lib/routes";
import JsonLd from "@/lib/seo/JsonLd";
import { BASE_OPEN_GRAPH } from "@/lib/seo/metadata";
import { absoluteUrl, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/seo/site";

export const metadata: Metadata = {
  // The brand leads here, rather than following the page name as on other pages.
  title: { absolute: `${SITE_NAME} · ${SITE_TAGLINE}` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: ROUTES.landing },
  openGraph: { ...BASE_OPEN_GRAPH, title: `${SITE_NAME} · ${SITE_TAGLINE}`, description: SITE_DESCRIPTION, url: ROUTES.landing },
};

// Tells search engines what the site is and how to search it (which can show a search box in results).
const SITE_JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESCRIPTION,
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${absoluteUrl(ROUTES.search)}?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  },
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
    logo: absoluteUrl("/icons/pwa/icon-512x512.png"),
  },
];

export default async function Home() {
  // The hero's player has Home's lead sermon (the newest, unless admins chose another); the Latest section the four
  // newest.
  const [latest, home, cookieStore] = await Promise.all([getLatestSermons(4), getHome(), cookies()]);
  // Signed in on this browser (the hint cookie; the session itself is in localStorage): the header, hero and
  // closing section are drawn signed in from the first paint.
  const signedIn = cookieStore.has(env.NEXT_PUBLIC_SESSION_COOKIE_NAME);

  return (
    <div className="flex min-h-screen flex-col">
      <JsonLd data={SITE_JSON_LD} />
      {/* A few seconds in, shows first-time visitors how to put GodsWheel on their home screen. */}
      <InstallGuideOnArrival />
      <SiteHeader nav={LANDING_NAV} actions={<SiteHeaderActions signedInHint={signedIn} />} />
      <main className="flex-1">
        <Hero featuredSermon={home.lead ?? latest[0]} signedIn={signedIn} />
        <TopicGrid />
        {latest.length > 0 && <FeaturedSermons sermons={latest} />}
        <HowItWorks />
        <MissionStatement />
        <ClosingCta signedInHint={signedIn} />
      </main>
      <SiteFooter />
    </div>
  );
}
