import { describe, expect, it } from "vitest";
import { DEFAULT_REDIRECT, safeRedirectPath } from "./safeRedirect";

const ORIGIN = "https://www.degdegai.com";

describe("safeRedirectPath", () => {
  it.each(["/dashboard", "/admin/hazards", "/alerts?status=open&page=2", "/advisories#top", "/"])("keeps %s", (path) => {
    expect(safeRedirectPath(path)).toBe(path);
  });

  it.each([
    "https://evil.com",
    "//evil.com",
    "///evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "/.//evil.com",
    "/x/..//evil.com",
    "@evil.com",
    ".evil.com",
    ":80@evil.com",
    "javascript:alert(1)",
    " /dashboard",
    "dashboard",
    "",
    null,
    undefined,
    ["/dashboard", "//evil.com"],
  ])("sends %j to the dashboard", (value) => {
    const path = safeRedirectPath(value);
    expect(path).toBe(DEFAULT_REDIRECT);
    expect(new URL(`${ORIGIN}${path}`).origin).toBe(ORIGIN);
    expect(new URL(path, ORIGIN).origin).toBe(ORIGIN);
  });

  it("keeps an encoded slash as part of a path on this site", () => {
    expect(new URL(safeRedirectPath("/%2F/evil.com"), ORIGIN).origin).toBe(ORIGIN);
  });
});
