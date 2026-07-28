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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Advisor request failed" },
      { status: 500 },
    );
  }
}
