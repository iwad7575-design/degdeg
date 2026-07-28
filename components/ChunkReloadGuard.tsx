"use client";

import { useEffect } from "react";

const RELOAD_FLAG = "chunk-reload-once";
const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|Loading chunk|Importing a module script failed|dynamically imported module|non-JavaScript MIME type/i;

/**
 * A production redeploy content-hashes new JS chunks, invalidating the
 * chunk URLs a tab already has open. Next.js's dynamic imports (e.g. the
 * ssr:false HazardMap chunk) then 404 against the *new* deployment, which
 * falls through to the HTML error page -- the browser reports this as a
 * MIME-type mismatch ("non-JavaScript MIME type of text/html"), not a
 * recoverable client-side error. A one-time reload fetches the current
 * deployment's HTML/chunk manifest and fixes it.
 *
 * Guarded by sessionStorage so a genuinely broken deployment doesn't
 * reload-loop forever; the flag clears after a few seconds of a clean
 * load so a *later* redeploy (same tab, still open) can still recover.
 */
export function ChunkReloadGuard() {
  useEffect(() => {
    function reloadOnce(message: string) {
      if (!CHUNK_ERROR_PATTERN.test(message)) return;
      if (sessionStorage.getItem(RELOAD_FLAG)) return;
      sessionStorage.setItem(RELOAD_FLAG, "1");
      window.location.reload();
    }

    function onError(event: ErrorEvent) {
      reloadOnce(event.message ?? "");
    }
    function onRejection(event: PromiseRejectionEvent) {
      const reason = event.reason;
      reloadOnce(typeof reason === "string" ? reason : (reason?.message ?? String(reason)));
    }

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    const clearGuard = setTimeout(() => sessionStorage.removeItem(RELOAD_FLAG), 5000);

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      clearTimeout(clearGuard);
    };
  }, []);

  return null;
}
