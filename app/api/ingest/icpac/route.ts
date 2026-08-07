import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWoredaCentroids } from "@/lib/data-sources/openMeteo";
import { ingestIcpacCdi } from "@/lib/data-sources/icpac";

export const maxDuration = 120;

/**
 * Separate, once-daily cron -- deliberately NOT part of the 11 zone-scoped
 * app/api/ingest/forecast crons. The CDI is one ~82MB raster covering every
 * woreda at once (not a per-woreda API call like Open-Meteo), so fetching
 * it 11x/day (once per zone) would be wasteful and risks the per-zone
 * route's own 300s budget. ingestIcpacCdi() is idempotent by dekad --
 * running this daily costs nothing extra on the many days between actual
 * ICPAC publishes, since it skips the download entirely once a dekad is
 * already cached (see lib/data-sources/icpac.ts).
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  const supabase = createAdminClient();
  const woredas = await getWoredaCentroids(supabase);

  try {
    const result = await ingestIcpacCdi(
      woredas.map((w) => ({ region_id: w.region_id, lat: w.lat, lon: w.lon })),
    );
    return NextResponse.json({ regionsRequested: woredas.length, result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
