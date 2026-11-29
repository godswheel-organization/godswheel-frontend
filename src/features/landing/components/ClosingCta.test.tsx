import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ROUTES } from "@/lib/routes";
import { CLOSING_COPY } from "../content";
import ClosingCta from "./ClosingCta";

// Who's signed in, set per test.
const session = vi.hoisted(() => ({ isSignedIn: false, isLoading: false }));
vi.mock("@/features/auth/hooks/useSession", () => ({
  useSession: () => ({ session: undefined, isSignedIn: session.isSignedIn, isLoading: session.isLoading }),
}));

describe("ClosingCta", () => {
  beforeEach(() => {
    session.isSignedIn = false;
    session.isLoading = false;
  });

  it("asks guests to create an account or sign in", () => {
    render(<ClosingCta />);

    expect(screen.getByText(CLOSING_COPY.description)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: CLOSING_COPY.primaryCta })).toHaveAttribute("href", ROUTES.signUp);
    expect(screen.getByRole("link", { name: CLOSING_COPY.secondaryCta })).toHaveAttribute("href", ROUTES.signIn);
  });

  it("points someone signed in back into the app", () => {
    session.isSignedIn = true;
    render(<ClosingCta />);

    expect(screen.getByText(CLOSING_COPY.signedIn.description)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: CLOSING_COPY.signedIn.primaryCta })).toHaveAttribute("href", ROUTES.home);
    expect(screen.getByRole("link", { name: CLOSING_COPY.signedIn.secondaryCta })).toHaveAttribute("href", ROUTES.library);
    expect(screen.queryByRole("link", { name: CLOSING_COPY.secondaryCta })).not.toBeInTheDocument();
  });

  it("trusts the server's signed-in cookie until the browser has checked", () => {
    session.isLoading = true;
    render(<ClosingCta signedInHint />);

    expect(screen.getByRole("link", { name: CLOSING_COPY.signedIn.primaryCta })).toHaveAttribute("href", ROUTES.home);
  });
});
