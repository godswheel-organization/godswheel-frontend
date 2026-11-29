"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils/cn";
import Button from "@/shared/ui/button/Button";
import { useSession } from "../hooks/useSession";

const pill = "rounded-full px-5 py-2.5";

interface SiteHeaderActionsProps {
  // What the server saw: the "signed in" cookie (see lib/api/auth/accessToken.ts). Until the browser has checked
  // the session, the header is drawn from it, so neither guests nor signed-in visitors see an empty gap first.
  signedInHint?: boolean;
}

// The landing page header's buttons. Guests get Sign in (plus Create account from md up); a signed-in visitor
// sees that they're signed in, with a way back into the app.
export default function SiteHeaderActions({ signedInHint = false }: SiteHeaderActionsProps) {
  const { session, isLoading } = useSession();

  // Signed in, by the check or (while it runs) by the cookie. The name isn't known until the check finishes, so
  // the avatar fills in its initials then.
  if (session || (isLoading && signedInHint)) {
    const initials = session ? `${session.firstName.charAt(0)}${session.lastName.charAt(0)}`.toUpperCase() : "";
    return (
      <div className="flex items-center gap-3">
        <Link
          href={ROUTES.home}
          aria-label={session ? `Signed in as ${session.firstName} ${session.lastName}. Open GodsWheel` : "Signed in. Open GodsWheel"}
          className="flex items-center gap-2 rounded-full border border-border py-1 pl-1 pr-4 text-sm font-medium text-foreground transition hover:bg-surface"
        >
          <span className="flex size-8 items-center justify-center rounded-full bg-brand-500 text-xs font-semibold text-on-brand">
            {initials}
          </span>
          Signed in
        </Link>
        <Button
          href={ROUTES.home}
          size="sm"
          endIcon={<ArrowRight className="size-4" aria-hidden />}
          className={cn(pill, "hidden md:inline-flex")}
        >
          Open app
        </Button>
      </div>
    );
  }

  // No cookie: almost certainly a guest, so the buttons show at once. (A session saved before the cookie existed
  // gets it on this first visit; that once, "Sign in" shows until the check finishes.)
  return (
    <div className="flex items-center gap-3">
      <Button href={ROUTES.signIn} variant="outline" size="sm" className={pill}>
        Sign in
      </Button>
      <Button href={ROUTES.signUp} size="sm" className={cn(pill, "hidden md:inline-flex")}>
        Create account
      </Button>
    </div>
  );
}
