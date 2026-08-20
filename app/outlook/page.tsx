import { redirect } from "next/navigation";
import { getCurrentUser, hasRole } from "@/lib/auth/session";
import { OutlookShell } from "@/components/outlook/OutlookShell";
import { AccessDenied } from "@/components/AccessDenied";
import { NotConfigured } from "@/components/NotConfigured";
import { listOutlooks } from "./actions";

export const dynamic = "force-dynamic";

export default async function OutlookPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return <NotConfigured missingVar="NEXT_PUBLIC_SUPABASE_URL" />;
  }

  const user = await getCurrentUser();
  if (!user) redirect("/login?redirect=/outlook");
  if (!hasRole(user, ["health_officer", "admin"])) return <AccessDenied />;

  const outlooks = await listOutlooks();

  return <OutlookShell initialOutlooks={outlooks} user={user} />;
}
