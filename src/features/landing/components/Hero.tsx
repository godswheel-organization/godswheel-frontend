import { Fragment } from "react";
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

// The opening, in order: the eyebrow, the headline a word at a time, then the line, the buttons and the note. Each
// rises out of a slight blur (globals.css, rise). Plain CSS, so it plays from the first paint, before any script.
// Delays carry motion-safe: too, or the animation shorthand (in that variant, so later) resets them to 0.
const WORD_START_MS = 120;
const WORD_STEP_MS = 75;
const enter = "motion-safe:animate-rise";

export default function Hero({ featuredSermon, signedIn = false }: HeroProps) {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden">
      {/* The glow breathes, very slowly. */}
      <div aria-hidden className="bg-brand-glow absolute inset-x-0 top-0 h-[36rem] origin-top motion-safe:animate-breathe" />

      <Container className="relative grid items-center gap-14 py-12 sm:py-16 lg:grid-cols-[1.05fr_1fr] lg:gap-20 lg:py-24">
        <div className="landing-scroll-fade text-left">
          <p className={`text-xs font-semibold uppercase tracking-[0.2em] text-brand-500 ${enter}`}>{HERO_COPY.eyebrow}</p>
          <h1
            id="hero-title"
            className="mt-4 font-serif text-[2.125rem] leading-[1.1] text-foreground sm:text-6xl lg:text-7xl"
          >
            {/* Read as one heading: the words are only split to be staggered. */}
            {HERO_COPY.title.split(" ").map((word, index) => (
              <Fragment key={index}>
                {index > 0 && " "}
                <span className={`inline-block ${enter}`} style={{ animationDelay: `${WORD_START_MS + index * WORD_STEP_MS}ms` }}>
                  {word}
                </span>
              </Fragment>
            ))}
          </h1>
          <p className={`mt-5 max-w-lg text-base text-muted sm:text-lg ${enter} motion-safe:[animation-delay:480ms]`}>{HERO_COPY.description}</p>

          {/* The wrapper rises, not the buttons: a finished animation would hold their hover lift. */}
          <div className={`mt-8 flex flex-col gap-3 sm:flex-row ${enter} motion-safe:[animation-delay:600ms]`}>
            <Button
              href={ROUTES.sermons}
              size="lg"
              className={`group ${PHONE_SIZE}`}
              endIcon={<ArrowRight className="size-5 transition-transform duration-500 ease-out-expo group-hover:translate-x-1" />}
            >
              {HERO_COPY.primaryCta}
            </Button>
            <HeroAccountButton signedInHint={signedIn} className={PHONE_SIZE} />
          </div>
          <p className={`mt-4 text-center text-sm text-muted sm:text-left ${enter} motion-safe:[animation-delay:720ms]`}>{HERO_COPY.note}</p>
        </div>

        {featuredSermon && <HeroPreview sermon={featuredSermon} />}
      </Container>
    </section>
  );
}
