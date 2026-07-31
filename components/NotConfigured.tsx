import { Settings } from "lucide-react";

export function NotConfigured({ missingVar }: { missingVar: string }) {
  return (
    <div className="flex h-dvh items-center justify-center p-6">
      <div className="flex max-w-md flex-col items-center gap-2 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        <Settings className="mb-1 h-6 w-6 text-muted-foreground" aria-hidden />
        <p className="font-heading font-medium text-foreground">Supabase isn&apos;t configured yet</p>
        <p>
          Set <code className="rounded bg-muted px-1 py-0.5">{missingVar}</code> in{" "}
          <code className="rounded bg-muted px-1 py-0.5">.env.local</code> and run the
          migrations, then reload.
        </p>
      </div>
    </div>
  );
}
