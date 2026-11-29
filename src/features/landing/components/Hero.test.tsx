import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sermons } from "@/features/sermons/mocks/sermons";
import { ROUTES } from "@/lib/routes";
import { HERO_COPY } from "../content";
import Hero from "./Hero";

// Who's signed in, set per test.
const session = vi.hoisted(() => ({ isSignedIn: false, isLoading: false }));
vi.mock("@/features/auth/hooks/useSession", () => ({
  useSession: () => ({ session: undefined, isSignedIn: session.isSignedIn, isLoading: session.isLoading }),
}));

describe("Hero", () => {
  beforeEach(() => {
    session.isSignedIn = false;
    session.isLoading = false;
  });

  it("leads with the headline and both calls to action", () => {
    render(<Hero featuredSermon={sermons[0]} />);

    expect(screen.getByRole("heading", { level: 1, name: HERO_COPY.title })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: HERO_COPY.primaryCta })).toHaveAttribute("href", ROUTES.sermons);
    expect(screen.getByRole("link", { name: HERO_COPY.secondaryCta })).toHaveAttribute("href", ROUTES.signUp);
  });

  it("offers Get started instead of Create account once signed in", () => {
    session.isSignedIn = true;
    render(<Hero featuredSermon={sermons[0]} />);

    expect(screen.getByRole("link", { name: HERO_COPY.signedInCta })).toHaveAttribute("href", ROUTES.home);
    expect(screen.queryByRole("link", { name: HERO_COPY.secondaryCta })).not.toBeInTheDocument();
  });

  it("trusts the server's signed-in cookie until the browser has checked", () => {
    session.isLoading = true;
    render(<Hero featuredSermon={sermons[0]} signedIn />);

    expect(screen.getByRole("link", { name: HERO_COPY.signedInCta })).toHaveAttribute("href", ROUTES.home);
  });

  it("leaves the player preview out when no sermon could be loaded", () => {
    render(<Hero />);

    expect(screen.getByRole("heading", { level: 1, name: HERO_COPY.title })).toBeInTheDocument();
    expect(screen.queryByText("Now playing")).not.toBeInTheDocument();
  });

  it("previews the featured sermon", () => {
    render(<Hero featuredSermon={sermons[0]} />);

    expect(screen.getByText(sermons[0].title)).toBeInTheDocument();
    expect(screen.getByText(sermons[0].preacher)).toBeInTheDocument();
  });
});
