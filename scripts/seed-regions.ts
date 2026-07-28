/**
 * Seeds public.regions with the Somali Region's zone (admin2) and woreda
 * (admin3) boundaries from HDX's Ethiopia COD-AB dataset.
 *
 * HDX has no single stable/guessable download URL for this — grab the three
 * admin-level GeoJSON files yourself from the dataset page:
 *   https://data.humdata.org/dataset/cod-ab-eth
 * ("Ethiopia - Subnational Administrative Boundaries", admin levels 1-3),
 * then point this script at them (local file path or http(s) URL, either
 * works) via flags or env vars.
 *
 * Usage:
 *   npm run seed:regions -- \
 *     --adm1=./data/eth_adm1.geojson \
 *     --adm2=./data/eth_adm2.geojson \
 *     --adm3=./data/eth_adm3.geojson \
 *     [--reset]
 *
 * --reset clears existing regions (and cascades to hazard_states,
 * health_risks, advisories, ground_reports) before reseeding. Without it,
 * the script refuses to run if regions already has rows.
 */

import { createClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";

type GeoJsonFeature = {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: Record<string, unknown>;
};

type GeoJsonFeatureCollection = {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
};

const SOMALI_REGION_NAME_EN = "Somali";
const SOMALI_REGION_NAME_SO = "Gobolka Soomaalida";

// HDX's COD-AB schema has shifted field-name conventions over the years;
// try the current iTOS/OCHA convention first, then older variants, then the
// lowercase "v04" convention (adm1_name/adm1_pcode) seen in 2025+ exports.
const NAME_KEYS = {
  adm1: ["ADM1_EN", "admin1Name_en", "ADM1_NAME", "adm1_name"],
  adm2: ["ADM2_EN", "admin2Name_en", "ADM2_NAME", "adm2_name"],
  adm3: ["ADM3_EN", "admin3Name_en", "ADM3_NAME", "adm3_name"],
};

const PCODE_KEYS = {
  adm1: ["ADM1_PCODE", "admin1Pcode", "adm1_pcode"],
  adm2: ["ADM2_PCODE", "admin2Pcode", "adm2_pcode"],
  adm3: ["ADM3_PCODE", "admin3Pcode", "adm3_pcode"],
};

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

function requireSource(name: "adm1" | "adm2" | "adm3", envVar: string): string {
  const value = arg(name) ?? process.env[envVar];
  if (!value) {
    throw new Error(
      `Missing --${name}=<path-or-url> (or set ${envVar}). See the usage comment at the top of this script.`,
    );
  }
  return value;
}

async function loadGeoJson(source: string): Promise<GeoJsonFeatureCollection> {
  const isUrl = /^https?:\/\//i.test(source);
  const text = isUrl ? await (await fetch(source)).text() : await readFile(source, "utf8");
  return JSON.parse(text);
}

function pick(props: Record<string, unknown>, candidates: string[]): string | undefined {
  for (const key of candidates) {
    const value = props[key];
    if (typeof value === "string" && value.trim().length > 0) return value.trim();
  }
  return undefined;
}

async function main() {
  const reset = process.argv.includes("--reset");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment, e.g. run via `tsx --env-file=.env.local`.",
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { count: existing, error: countErr } = await supabase
    .from("regions")
    .select("id", { count: "exact", head: true });
  if (countErr) throw countErr;

  if (existing && existing > 0 && !reset) {
    throw new Error(`regions already has ${existing} row(s). Re-run with --reset to clear and reseed.`);
  }

  if (reset) {
    console.log("Clearing existing regions (and cascading dependents)...");
    const { error } = await supabase.from("regions").delete().not("id", "is", null);
    if (error) throw error;
  }

  const adm1Source = requireSource("adm1", "HDX_ADM1_SOURCE");
  const adm2Source = requireSource("adm2", "HDX_ADM2_SOURCE");
  const adm3Source = requireSource("adm3", "HDX_ADM3_SOURCE");

  console.log("Loading admin boundary GeoJSON...");
  const [adm1, adm2, adm3] = await Promise.all([
    loadGeoJson(adm1Source),
    loadGeoJson(adm2Source),
    loadGeoJson(adm3Source),
  ]);

  const somaliFeature = adm1.features.find(
    (f) => pick(f.properties, NAME_KEYS.adm1)?.toLowerCase() === SOMALI_REGION_NAME_EN.toLowerCase(),
  );
  if (!somaliFeature) {
    throw new Error(
      `Could not find an ADM1 feature named "${SOMALI_REGION_NAME_EN}" in ${adm1Source}. ` +
        `Check the field names in this script's NAME_KEYS.adm1 against your file's properties.`,
    );
  }
  const somaliPcode = pick(somaliFeature.properties, PCODE_KEYS.adm1);

  console.log(`Inserting region: ${SOMALI_REGION_NAME_EN}`);
  const { data: regionId, error: regionErr } = await supabase.rpc("upsert_region_geom", {
    p_name_so: SOMALI_REGION_NAME_SO,
    p_name_en: SOMALI_REGION_NAME_EN,
    p_level: "region",
    p_parent_id: null,
    p_geojson: somaliFeature.geometry,
  });
  if (regionErr) throw regionErr;

  const inSomali = (props: Record<string, unknown>) => {
    const parentPcode = pick(props, PCODE_KEYS.adm1);
    const parentName = pick(props, NAME_KEYS.adm1);
    return somaliPcode
      ? parentPcode === somaliPcode
      : parentName?.toLowerCase() === SOMALI_REGION_NAME_EN.toLowerCase();
  };

  const somaliZones = adm2.features.filter((f) => inSomali(f.properties));
  console.log(`Inserting ${somaliZones.length} zones...`);

  const zoneIdByPcode = new Map<string, string>();
  for (const zone of somaliZones) {
    const nameEn = pick(zone.properties, NAME_KEYS.adm2);
    const pcode = pick(zone.properties, PCODE_KEYS.adm2);
    if (!nameEn || !pcode) {
      console.warn("Skipping zone with missing name/pcode:", zone.properties);
      continue;
    }
    const { data: zoneId, error } = await supabase.rpc("upsert_region_geom", {
      // HDX has no Somali-language field at this level — using English as a
      // placeholder until a human translates zone/woreda names.
      p_name_so: nameEn,
      p_name_en: nameEn,
      p_level: "zone",
      p_parent_id: regionId,
      p_geojson: zone.geometry,
    });
    if (error) throw error;
    zoneIdByPcode.set(pcode, zoneId as string);
  }

  const somaliWoredas = adm3.features.filter((f) => inSomali(f.properties));
  console.log(`Inserting ${somaliWoredas.length} woredas...`);

  let insertedWoredas = 0;
  for (const woreda of somaliWoredas) {
    const nameEn = pick(woreda.properties, NAME_KEYS.adm3);
    const pcode = pick(woreda.properties, PCODE_KEYS.adm3);
    if (!nameEn || !pcode) {
      console.warn("Skipping woreda with missing name/pcode:", woreda.properties);
      continue;
    }
    // COD-AB pcodes are hierarchical prefixes: an ADM3_PCODE starts with its
    // parent ADM2_PCODE. More robust than name-matching across data vintages.
    const parentPcode = [...zoneIdByPcode.keys()].find((zp) => pcode.startsWith(zp));
    const parentId = parentPcode ? zoneIdByPcode.get(parentPcode) : undefined;
    if (!parentId) {
      console.warn(`No matching zone for woreda ${nameEn} (${pcode}); skipping.`);
      continue;
    }
    const { error } = await supabase.rpc("upsert_region_geom", {
      p_name_so: nameEn,
      p_name_en: nameEn,
      p_level: "woreda",
      p_parent_id: parentId,
      p_geojson: woreda.geometry,
    });
    if (error) throw error;
    insertedWoredas++;
  }

  console.log(`Done: 1 region, ${zoneIdByPcode.size} zones, ${insertedWoredas} woredas.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
