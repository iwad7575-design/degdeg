/**
 * Seeds a realistic demo scenario for grant-reviewer walkthroughs (MS8):
 *  - Flood warning on 3 Shabelle-basin woredas, with AWD/cholera (FL-01) and
 *    malaria (FL-02) health risks.
 *  - Drought warning on 4 southern woredas (Liben/Afder/Dollo/Dawa zones),
 *    with SAM/MAM (DR-01) and unsafe-water AWD (DR-02) health risks.
 *  - One already-approved sample advisory (all 3 formats x 2 languages) for
 *    the first flood woreda, generated via the real AI pipeline
 *    (lib/ai/advisory.ts) so it's genuine grounded output, not canned copy.
 *
 * Hazard/health-risk rows are inserted directly (source: 'demo') rather than
 * through the live interpret/anticipate AI stages, so the demo is
 * deterministic and free to rehearse without AI cost or latency — but the
 * cited rule codes and lead-time windows are the real ones from
 * docs/impact-rules-v1.md, so the data stays honest about what the pipeline
 * actually grounds against (rule 1).
 *
 * Regions aren't hardcoded by id/name, since the exact HDX naming in your
 * seeded `regions` table can vary — woredas are picked by matching their
 * parent zone name against known Shabelle/southern-zone names. Override with
 * --flood/--drought if the auto-match picks the wrong ones or can't find
 * enough.
 *
 * Safely re-runnable: always clears its own previously-seeded rows first
 * (hazard_states where source='demo', their health_risks, and advisories
 * approved under the fixed demo approver name below) before reseeding —
 * never touches real ai/manual data.
 *
 * Usage:
 *   npm run seed:demo
 *   npm run seed:demo -- --flood="Kelafo,Mustahil,Ferfer" \
 *                         --drought="Dolo Ado,Dolo Bay,Filtu,Hargele"
 */

import { createAdminClient } from "../lib/supabase/admin";
import { generateAdvisory, type AdvisoryFormat, type AdvisoryLang } from "../lib/ai/advisory";
import { AI_MODEL } from "../lib/ai/client";
import { countHeldWarnings } from "../lib/heldAssessments";

type AdminClient = ReturnType<typeof createAdminClient>;

const DEMO_APPROVER_NAME = "Amina Yusuf, Regional Health Bureau (Demo)";
const DEMO_SOURCE = "demo";

const FLOOD_ZONE_MATCH = ["shabelle"];
// Southern/pastoralist zones prone to drought. Spelling varies by HDX
// vintage (Liben/Liban, Dollo/Doolo/Dawa/Daawa) — list every variant seen.
const DROUGHT_ZONE_MATCH = ["liben", "liban", "afder", "dollo", "doolo", "dawa", "daawa"];

type WoredaRow = { id: string; name_en: string; name_so: string; parentName: string | null };

type FloodRiskSpec = {
  code: "FL-01" | "FL-02";
  disease: string;
  weeks: [number, number];
  rationale: string;
};

type DroughtRiskSpec = {
  code: "DR-01" | "DR-02";
  disease: string;
  weeks: [number, number];
  rationale: string;
};

const FLOOD_RISKS: FloodRiskSpec[] = [
  {
    code: "FL-01",
    disease: "AWD / cholera outbreak risk",
    weeks: [1, 3],
    rationale:
      "Flooding is expected to contaminate shallow wells and berkads with fecal matter and force crowding at the few remaining safe water points — the classic post-flood AWD/cholera pathway.",
  },
  {
    code: "FL-02",
    disease: "Malaria upsurge",
    weeks: [4, 7],
    rationale:
      "Standing water left behind as floodwater recedes is expected to create new Anopheles breeding sites in an area of unstable transmission, with epidemic potential over the following weeks.",
  },
];

const DROUGHT_RISKS: DroughtRiskSpec[] = [
  {
    code: "DR-01",
    disease: "SAM / MAM admissions surge",
    weeks: [5, 11],
    rationale:
      "Sustained poor rainfall over the past two dekads is driving food insecurity and a milk deficit for pastoralist households; child wasting admissions typically lag household stress by 1-3 months.",
  },
  {
    code: "DR-02",
    disease: "AWD from unsafe water",
    weeks: [3, 7],
    rationale:
      "Water scarcity is forcing households toward unprotected sources and crowding at the remaining collection points, with hygiene water rationed below safe levels.",
  },
];

function parseListArg(flag: string): string[] | null {
  const prefix = `--${flag}=`;
  const arg = process.argv.find((a) => a.startsWith(prefix));
  if (!arg) return null;
  return arg
    .slice(prefix.length)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function addWeeks(date: Date, weeks: number): Date {
  return addDays(date, weeks * 7);
}

function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function buildForecast(pattern: "flood" | "drought", startDate: Date) {
  const precipitation_sum =
    pattern === "flood"
      ? [8, 12, 18, 42, 58, 38, 22, 12, 8, 15, 20, 12, 8, 4]
      : [0, 0, 1, 0, 2, 0, 0, 1, 0, 0, 0, 2, 0, 1];
  const temperature_2m_max =
    pattern === "flood"
      ? [29, 28, 27, 26, 25, 26, 27, 28, 29, 30, 29, 28, 27, 28]
      : [34, 35, 36, 35, 37, 36, 35, 34, 36, 37, 38, 36, 35, 34];
  const temperature_2m_min = temperature_2m_max.map((t) => t - 10);
  const time = precipitation_sum.map((_, i) => toDateString(addDays(startDate, i)));

  return {
    latitude: 6.5,
    longitude: 44.0,
    daily: { time, precipitation_sum, temperature_2m_max, temperature_2m_min },
  };
}

async function fetchWoredasWithZone(supabase: AdminClient): Promise<WoredaRow[]> {
  const { data: regions, error } = await supabase
    .from("regions")
    .select("id, name_en, name_so, level, parent_id")
    .in("level", ["woreda", "zone"]);
  if (error) throw new Error(`Failed to load regions: ${error.message}`);
  if (!regions || regions.length === 0) {
    throw new Error("No regions found. Run `npm run seed:regions` first.");
  }

  const zoneNameById = new Map<string, string>(
    regions.filter((r) => r.level === "zone").map((z) => [z.id as string, z.name_en as string]),
  );

  const woredas = regions
    .filter((r) => r.level === "woreda")
    .map((w) => ({
      id: w.id as string,
      name_en: w.name_en as string,
      name_so: w.name_so as string,
      parentName: w.parent_id ? (zoneNameById.get(w.parent_id as string) ?? null) : null,
    }));

  if (woredas.length === 0) {
    throw new Error("No woredas found. Run `npm run seed:regions` first.");
  }
  return woredas;
}

function selectByZone(woredas: WoredaRow[], zoneMatches: string[], count: number): WoredaRow[] {
  return woredas
    .filter((w) => zoneMatches.some((z) => w.parentName?.toLowerCase().includes(z)))
    .slice(0, count);
}

function selectByName(woredas: WoredaRow[], names: string[]): WoredaRow[] {
  return names.map((name) => {
    const found = woredas.find((w) => w.name_en.toLowerCase() === name.toLowerCase());
    if (!found) {
      const available = woredas.map((w) => w.name_en).join(", ");
      throw new Error(`Woreda "${name}" not found by name_en. Available: ${available}`);
    }
    return found;
  });
}

function requireCount(
  found: WoredaRow[],
  needed: number,
  label: string,
  flag: string,
  allWoredas: WoredaRow[],
) {
  if (found.length >= needed) return;
  const zonesFound = [...new Set(allWoredas.map((w) => w.parentName).filter(Boolean))];
  throw new Error(
    `Could only find ${found.length} ${label} woreda(s) (need ${needed}). ` +
      `Zones present in your regions table: ${zonesFound.join(", ")}. ` +
      `Override with: npm run seed:demo -- --${flag}="Name1,Name2,..."`,
  );
}

async function clearPriorDemoData(supabase: AdminClient, regionIds: string[]) {
  const { data: priorHazards, error: findErr } = await supabase
    .from("hazard_states")
    .select("id")
    .eq("source", DEMO_SOURCE)
    .in("region_id", regionIds);
  if (findErr) throw new Error(`Failed to look up prior demo data: ${findErr.message}`);

  const priorHazardIds = (priorHazards ?? []).map((h) => h.id as string);
  if (priorHazardIds.length > 0) {
    const { error: riskDeleteErr } = await supabase
      .from("health_risks")
      .delete()
      .in("derived_from_hazard_id", priorHazardIds);
    if (riskDeleteErr) throw new Error(`Failed to clear prior demo health_risks: ${riskDeleteErr.message}`);

    const { error: hazardDeleteErr } = await supabase
      .from("hazard_states")
      .delete()
      .in("id", priorHazardIds);
    if (hazardDeleteErr) throw new Error(`Failed to clear prior demo hazard_states: ${hazardDeleteErr.message}`);
  }

  const { error: advisoryDeleteErr } = await supabase
    .from("advisories")
    .delete()
    .eq("approved_by_name", DEMO_APPROVER_NAME)
    .in("region_id", regionIds);
  if (advisoryDeleteErr) throw new Error(`Failed to clear prior demo advisories: ${advisoryDeleteErr.message}`);
}

async function seedWoreda(
  supabase: AdminClient,
  woreda: WoredaRow,
  hazard: "flood" | "drought",
  reasoning: string,
  risks: (FloodRiskSpec | DroughtRiskSpec)[],
): Promise<string> {
  const validFrom = new Date();
  const validTo = addDays(validFrom, 14);
  const rawData = buildForecast(hazard, validFrom);

  const { data: hazardState, error: hazardErr } = await supabase
    .from("hazard_states")
    .insert({
      region_id: woreda.id,
      hazard,
      level: "warning",
      source: DEMO_SOURCE,
      confidence: "high",
      reasoning,
      valid_from: validFrom.toISOString(),
      valid_to: validTo.toISOString(),
      raw_data: rawData,
      needs_review: false,
    })
    .select("id")
    .single();
  if (hazardErr || !hazardState) {
    throw new Error(`Failed to seed hazard state for ${woreda.name_en}: ${hazardErr?.message}`);
  }

  const rows = risks.map((r) => ({
    region_id: woreda.id,
    disease: r.disease,
    risk_level: "warning",
    window_start: toDateString(addWeeks(validFrom, r.weeks[0])),
    window_end: toDateString(addWeeks(validFrom, r.weeks[1])),
    derived_from_hazard_id: hazardState.id as string,
    rationale: r.rationale,
    cited_rule_codes: [r.code],
    needs_review: false,
  }));

  const { error: riskErr } = await supabase.from("health_risks").insert(rows);
  if (riskErr) throw new Error(`Failed to seed health risks for ${woreda.name_en}: ${riskErr.message}`);

  console.log(`  Seeded ${hazard} warning + ${rows.length} health risk(s) for ${woreda.name_en}.`);
  return hazardState.id as string;
}

async function seedSampleAdvisory(supabase: AdminClient, woreda: WoredaRow) {
  const [hazardRes, riskRes, heldWarnings] = await Promise.all([
    supabase
      .from("latest_hazard_states")
      .select("hazard, level, confidence, reasoning, valid_from, valid_to")
      .eq("region_id", woreda.id)
      .eq("needs_review", false),
    supabase
      .from("latest_health_risks")
      .select("disease, risk_level, window_start, window_end, rationale")
      .eq("region_id", woreda.id)
      .eq("needs_review", false),
    countHeldWarnings([woreda.id]),
  ]);
  if (hazardRes.error) throw new Error(hazardRes.error.message);
  if (riskRes.error) throw new Error(riskRes.error.message);
  if (heldWarnings === null) throw new Error("Could not check for warnings awaiting review.");

  const result = await generateAdvisory({
    regionId: woreda.id,
    regionName: woreda.name_en,
    hazardFacts: hazardRes.data as never,
    healthRiskFacts: riskRes.data as never,
    actionFacts: [],
    heldWarnings,
  });

  if (result.status === "escalated") {
    throw new Error(
      "Advisory generation was escalated for review (failed schema validation twice) — no sample advisory inserted this run.",
    );
  }

  const formats: AdvisoryFormat[] = ["whatsapp", "radio", "memo"];
  const langs: AdvisoryLang[] = ["so", "en"];
  const now = new Date().toISOString();
  const rows = formats.flatMap((audience) =>
    langs.map((lang) => ({
      region_id: woreda.id,
      lang,
      audience,
      content: result.content[audience][lang],
      generated_by: AI_MODEL,
      approved_by_name: DEMO_APPROVER_NAME,
      published_at: now,
    })),
  );

  const { error } = await supabase.from("advisories").insert(rows);
  if (error) throw new Error(`Failed to insert sample advisory: ${error.message}`);

  console.log(
    `  Sample advisory published for ${woreda.name_en} (${formats.length} formats x ${langs.length} langs, approved as "${DEMO_APPROVER_NAME}").`,
  );
}

async function main() {
  const supabase = createAdminClient();
  const woredas = await fetchWoredasWithZone(supabase);

  const floodOverride = parseListArg("flood");
  const droughtOverride = parseListArg("drought");

  const floodWoredas = floodOverride
    ? selectByName(woredas, floodOverride)
    : selectByZone(woredas, FLOOD_ZONE_MATCH, 3);
  const droughtWoredas = droughtOverride
    ? selectByName(woredas, droughtOverride)
    : selectByZone(woredas, DROUGHT_ZONE_MATCH, 4);

  if (!floodOverride) requireCount(floodWoredas, 3, "Shabelle-basin", "flood", woredas);
  if (!droughtOverride) requireCount(droughtWoredas, 4, "southern", "drought", woredas);

  console.log(`Flood woredas: ${floodWoredas.map((w) => w.name_en).join(", ")}`);
  console.log(`Drought woredas: ${droughtWoredas.map((w) => w.name_en).join(", ")}`);

  console.log("Clearing any previously-seeded demo data...");
  await clearPriorDemoData(
    supabase,
    [...floodWoredas, ...droughtWoredas].map((w) => w.id),
  );

  console.log("Seeding flood scenario...");
  for (const woreda of floodWoredas) {
    const totalMm = buildForecast("flood", new Date()).daily.precipitation_sum.reduce(
      (a, b) => a + b,
      0,
    );
    await seedWoreda(
      supabase,
      woreda,
      "flood",
      `14-day forecast totals ${totalMm}mm of rainfall with a multi-day peak exceeding 40mm/day — consistent with riverine flood risk along the Shabelle basin.`,
      FLOOD_RISKS,
    );
  }

  console.log("Seeding drought scenario...");
  for (const woreda of droughtWoredas) {
    await seedWoreda(
      supabase,
      woreda,
      "drought",
      "14-day forecast shows near-zero rainfall continuing a sustained dry spell across at least the past two dekads, with elevated daytime temperatures compounding water stress.",
      DROUGHT_RISKS,
    );
  }

  console.log("Generating one sample advisory via the real AI pipeline...");
  try {
    await seedSampleAdvisory(supabase, floodWoredas[0]);
  } catch (err) {
    console.warn(`  ! Skipped sample advisory: ${err instanceof Error ? err.message : String(err)}`);
    console.warn(
      "    (Dashboard demo data was still seeded successfully — this only affects the one sample advisory. " +
        "Make sure OPENAI_API_KEY is set, then re-run `npm run seed:demo`.)",
    );
  }

  console.log("Demo scenario seeded.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
