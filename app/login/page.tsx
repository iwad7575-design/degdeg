import { LoginForm } from "@/components/auth/LoginForm";
import { safeRedirectPath } from "@/lib/auth/safeRedirect";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[]; error?: string | string[] }>;
}) {
  const { redirect, error } = await searchParams;
  return <LoginForm redirectTo={safeRedirectPath(redirect)} inviteLinkFailed={error === "invite"} />;
}
