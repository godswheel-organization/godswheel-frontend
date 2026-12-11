"use client";

import { useSession } from "@/features/auth/hooks/useSession";
import { ROUTES } from "@/lib/routes";
import Button from "@/shared/ui/button/Button";
import Container from "@/shared/ui/container/Container";
import Reveal from "@/shared/ui/reveal/Reveal";
import { CLOSING_COPY } from "../content";

// The large buttons, a little shorter and smaller on phones.
const PHONE_SIZE = "py-3 text-[0.9375rem] sm:py-4 sm:text-base";

interface ClosingCtaProps {
  // What the server saw: the "signed in" cookie (see lib/api/auth/accessToken.ts), used until the browser has
  // checked the session so a signed-in visitor never sees the sign-up version first.
  signedInHint?: boolean;
}

// The landing page's last section. Guests are asked to create an account or sign in; someone signed in is
// pointed back into the app instead.
export default function ClosingCta({ signedInHint = false }: ClosingCtaProps) {
  const { isSignedIn, isLoading } = useSession();
  const signedIn = isLoading ? signedInHint : isSignedIn;
  const copy = signedIn ? CLOSING_COPY.signedIn : CLOSING_COPY;
  const primaryHref = signedIn ? ROUTES.home : ROUTES.signUp;
  const secondaryHref = signedIn ? ROUTES.library : ROUTES.signIn;

  return (
    <section aria-labelledby="closing-title" className="py-14 sm:py-20">
      <Container>
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl border border-border bg-surface px-6 py-14 text-center sm:px-12 sm:py-20">
            {/* The glow drifts slowly side to side (wider than the card, so its edges never show). */}
            <div aria-hidden className="bg-brand-glow absolute inset-y-0 -inset-x-[12%] motion-safe:animate-drift" />
            <div className="relative mx-auto max-w-xl">
              <h2 id="closing-title" className="font-serif text-[1.625rem] leading-tight text-foreground sm:text-5xl">
                {CLOSING_COPY.title}
              </h2>
              <p className="mt-4 text-base text-muted sm:text-lg">{copy.description}</p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Button href={primaryHref} size="lg" className={PHONE_SIZE}>
                  {copy.primaryCta}
                </Button>
                <Button href={secondaryHref} size="lg" variant="outline" className={PHONE_SIZE}>
                  {copy.secondaryCta}
                </Button>
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
