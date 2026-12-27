export const DEFAULT_REDIRECT = "/dashboard";

const PLACEHOLDER_ORIGIN = "http://same-origin.invalid";

/**
 * Where to send someone after sign-in. The value comes from the address bar, so
 * a link in an email can hold anything. Only a path on this site is accepted:
 * "//evil.com", "/\evil.com", "@evil.com" and ".evil.com" all lead to another
 * domain once joined to our own, and get the dashboard instead.
 */
export function safeRedirectPath(value: string | string[] | null | undefined): string {
  if (typeof value !== "string" || !value.startsWith("/")) return DEFAULT_REDIRECT;
  // Browsers read a backslash as a slash and drop tabs and line breaks.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return DEFAULT_REDIRECT;
  let url: URL;
  try {
    url = new URL(value, PLACEHOLDER_ORIGIN);
  } catch {
    return DEFAULT_REDIRECT;
  }
  // The second check is for "/.//evil.com", which only becomes "//evil.com" here.
  if (url.origin !== PLACEHOLDER_ORIGIN || url.pathname.startsWith("//")) return DEFAULT_REDIRECT;
  return `${url.pathname}${url.search}${url.hash}`;
}
