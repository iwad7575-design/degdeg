import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Where the link in an invitation email lands. Supabase's own link returns the
 * session in a form this site can't read, so the invited person would arrive
 * signed out. The invitation email template must link here with `token_hash`
 * (docs/deploy.md, "Inviting people").
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");

  if (tokenHash && searchParams.get("type") === "invite") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: "invite", token_hash: tokenHash });
    if (!error) return NextResponse.redirect(`${origin}/dashboard`);
  }

  return NextResponse.redirect(`${origin}/login?error=invite`);
}
