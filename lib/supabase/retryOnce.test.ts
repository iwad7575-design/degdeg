import { afterEach, describe, expect, it, vi } from "vitest";
import { retryOnce } from "./retryOnce";

const timeout = { data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
const good = { data: [1], error: null };

afterEach(() => vi.restoreAllMocks());

describe("retryOnce", () => {
  it.each([
    ["does not retry a success", [good], 1, null],
    ["recovers when only the first try fails", [timeout, good], 2, null],
    ["returns the error, after exactly two tries, when both fail", [timeout, timeout, good], 2, "57014"],
  ])("%s", async (_name, results, calls, code) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const query = vi.fn();
    results.forEach((r) => query.mockResolvedValueOnce(r));
    const result = await retryOnce("test", query);
    expect(query).toHaveBeenCalledTimes(calls);
    expect(result.error?.code ?? null).toBe(code);
  });

  it("gives each try its own signal, so React cannot answer the retry from the first response", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const signals: AbortSignal[] = [];
    await retryOnce("test", async (signal) => {
      signals.push(signal);
      return timeout;
    });
    expect(signals[0]).toBeInstanceOf(AbortSignal);
    expect(signals[1]).toBeInstanceOf(AbortSignal);
    expect(signals[0]).not.toBe(signals[1]);
  });
});
