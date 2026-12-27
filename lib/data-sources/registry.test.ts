import { describe, expect, it, vi } from "vitest";
import type { NormalizedSignal } from "./types";

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function source(id: string, ageDays: number) {
  const signal = { sourceId: id, periodStart: daysAgo(ageDays), periodEnd: daysAgo(ageDays) } as NormalizedSignal;
  return { id, displayName: id, fetchSignals: async () => ({ signals: [signal] }) };
}

vi.mock("./openMeteo", () => ({ openMeteoSource: source("open-meteo", 0) }));
vi.mock("./icpac", () => ({ icpacSource: source("icpac-cdi", 77) }));
vi.mock("./chirpsObserved", () => ({ chirpsObservedSource: source("chirps-rainfall", 32) }));
vi.mock("./ndviObserved", () => ({ ndviObservedSource: source("ndvi-eviirs", 7) }));
vi.mock("./glofasObserved", () => ({ glofasObservedSource: source("glofas-discharge", 18) }));

const { fetchAllSignals } = await import("./registry");

describe("fetchAllSignals", () => {
  it("keeps readings past their age limit out of signals and reports them as expired", async () => {
    const { signals, outcomes } = await fetchAllSignals([{ region_id: "r", lat: 0, lon: 0 }]);
    expect(signals.map((s) => s.sourceId)).toEqual(["open-meteo", "icpac-cdi", "ndvi-eviirs"]);
    const expired = outcomes.flatMap((o) => (o.status === "ok" ? o.expired.map((s) => s.sourceId) : []));
    expect(expired).toEqual(["chirps-rainfall", "glofas-discharge"]);
  });
});
