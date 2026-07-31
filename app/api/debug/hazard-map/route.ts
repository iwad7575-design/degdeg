import { NextResponse } from "next/server";

/**
 * TEMPORARY diagnostic endpoint for the HazardMap "no colored markers" bug.
 * Receives client-side debug payloads and console.logs them server-side so
 * they're visible via `vercel logs`, without needing browser devtools access.
 * Remove this route (and the debugLog calls in HazardMap.tsx) once resolved.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  console.log("[HazardMap debug]", JSON.stringify(body));
  return NextResponse.json({ ok: true });
}
