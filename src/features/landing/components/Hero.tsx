import { ArrowRight } from "lucide-react";
import type { Sermon } from "@/features/sermons/types";
import { ROUTES } from "@/lib/routes";
import Button from "@/shared/ui/button/Button";
import Container from "@/shared/ui/container/Container";
import { HERO_COPY } from "../content";
import HeroAccountButton from "./HeroAccountButton";
import HeroPreview from "./HeroPreview";

interface HeroProps {
  // The player still beside the copy; left out when no sermon could be loaded.
  featuredSermon?: Sermon;
  // Whether the request carried the "signed in" cookie; the second button starts from it.
  signedIn?: boolean;
}

// The large buttons, a little shorter and smaller on phones.
const PHONE_SIZE = "py-3 text-[0.9375rem] sm:py-4 sm:text-base";

export default function Hero({ featuredSermon, signedIn = false }: HeroProps) {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      <div aria-hidden className="bg-brand-glow absolute inset-x-0 top-0 h-[36rem]" />

      <Container className="relative grid items-center gap-14 py-12 sm:py-16 lg:grid-cols-[1.05fr_1fr] lg:gap-20 lg:py-24">
        <div className="text-left">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-500">{HERO_COPY.eyebrow}</p>
          <h1
            id="hero-title"
            className="mt-4 font-serif text-[2.125rem] leading-[1.1] text-foreground sm:text-6xl lg:text-7xl"
          >
            {HERO_COPY.title}
          </h1>
          <p className="mt-5 max-w-lg text-base text-muted sm:text-lg">{HERO_COPY.description}</p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button href={ROUTES.sermons} size="lg" className={PHONE_SIZE} endIcon={<ArrowRight className="size-5" />}>
              {HERO_COPY.primaryCta}
            </Button>
            <HeroAccountButton signedInHint={signedIn} className={PHONE_SIZE} />
          </div>
          <p className="mt-4 text-center text-sm text-muted sm:text-left">{HERO_COPY.note}</p>
        </div>

        {featuredSermon && <HeroPreview sermon={featuredSermon} />}
      </Container>
    </section>
  );
}
