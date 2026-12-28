import { expect, it, vi } from "vitest";

vi.mock("@/lib/ai/advisor", () => ({
  answerAdvisorQuestion: vi.fn().mockRejectedValue(new Error("429 You have no credits remaining.")),
}));

it("never passes the provider's error on to the public", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { POST } = await import("./route");
  const response = await POST(new Request("http://localhost/api/ai/advisor", { method: "POST", body: JSON.stringify({ message: "Hi" }) }));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "temporarily_unavailable" });
});
