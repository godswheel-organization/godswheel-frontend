"use client";

import { useSession } from "@/features/auth/hooks/useSession";
import { ROUTES } from "@/lib/routes";
import Button from "@/shared/ui/button/Button";
import { HERO_COPY } from "../content";

interface HeroAccountButtonProps {
  // What the server saw: the "signed in" cookie (see accessToken.ts). Shown until the browser has checked, so a
  // signed-in visitor gets "Get started" from the first paint instead of a flash of "Create account".
  signedInHint: boolean;
  className?: string;
}

// The hero's second button: "Create account" for guests, "Get started" (into the app) once signed in.
export default function HeroAccountButton({ signedInHint, className }: HeroAccountButtonProps) {
  const { isSignedIn, isLoading } = useSession();
  const signedIn = isLoading ? signedInHint : isSignedIn;
  return (
    <Button href={signedIn ? ROUTES.home : ROUTES.signUp} size="lg" variant="secondary" className={className}>
      {signedIn ? HERO_COPY.signedInCta : HERO_COPY.secondaryCta}
    </Button>
  );
}
