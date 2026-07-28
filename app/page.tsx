import { LandingPage } from "@/components/landing/LandingPage";
import { getCurrentUser } from "@/lib/auth/session";

export const metadata = {
  title: "Degdeg — AI Climate-Health Early Warning | Somali Region, Ethiopia",
  description:
    "Degdeg turns open climate forecasts into anticipated health impacts and plain-Somali advisories for the Somali Region of Ethiopia. A SHIFA product.",
};

export default async function HomePage() {
  // Deliberately resilient to a not-yet-configured Supabase project: the
  // landing page is a static pitch and should render even before the demo
  // is live. Just treat the visitor as signed out rather than showing
  // NotConfigured.
  const user = process.env.NEXT_PUBLIC_SUPABASE_URL ? await getCurrentUser() : null;
  return <LandingPage user={user} />;
}
