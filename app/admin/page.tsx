import { redirect } from "next/navigation";

/** /admin has no page of its own. /admin/hazards does the sign-in and role checks. */
export default function AdminPage() {
  redirect("/admin/hazards");
}
