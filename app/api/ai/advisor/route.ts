import { NextResponse } from "next/server";
import { z } from "zod";
import { answerAdvisorQuestion } from "@/lib/ai/advisor";

const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1),
});

const requestSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z.array(chatMessageSchema).max(20).optional(),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((issue) => issue.message).join(" ") },
      { status: 400 },
    );
  }

  try {
    const result = await answerAdvisorQuestion(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    console.error("Advisor request failed:", err);
    // Never the provider's own message: this route is public. The cause is in ai_logs.
    return NextResponse.json({ error: "temporarily_unavailable" }, { status: 503 });
  }
}
