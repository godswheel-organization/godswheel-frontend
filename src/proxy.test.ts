// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "./proxy";

const request = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined);

describe("proxy", () => {
  it("sets a nonce-based content security policy on every page", () => {
    const response = proxy(request("/"));
    const policy = response.headers.get("content-security-policy");

    expect(response.headers.get("location")).toBeNull();
    expect(policy).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(policy).toContain("connect-src 'self' http://localhost:8081");
  });

  it("issues a fresh nonce per request", () => {
    const nonceOf = (response: Response) =>
      response.headers.get("content-security-policy")?.match(/'nonce-([^']+)'/)?.[1];

    expect(nonceOf(proxy(request("/")))).not.toBe(nonceOf(proxy(request("/"))));
  });

  it("sends anyone without an admin session to the admin sign-in page, and back afterwards", () => {
    const response = proxy(request("/admin/sermons?status=draft"));
    const location = new URL(response.headers.get("location")!);
    expect(location.pathname).toBe("/admin/sign-in");
    expect(location.searchParams.get("redirectTo")).toBe("/admin/sermons?status=draft");

    // The sign-in page itself, and an admin's own visits, go through.
    expect(proxy(request("/admin/sign-in")).headers.get("location")).toBeNull();
    expect(proxy(request("/admin", "godswheel_admin=1")).headers.get("location")).toBeNull();
    // A listener session is no admin session.
    expect(proxy(request("/admin", "session=1")).headers.get("location")).toContain("/admin/sign-in");
    // Nor is a page that only starts with the same letters.
    expect(proxy(request("/administer")).headers.get("location")).toBeNull();
  });
});
