export function NotConfigured({ missingVar }: { missingVar: string }) {
  return (
    <div className="flex h-dvh items-center justify-center p-6">
      <div className="max-w-md rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        <p className="font-medium text-foreground">Supabase isn&apos;t configured yet</p>
        <p className="mt-2">
          Set <code className="rounded bg-muted px-1 py-0.5">{missingVar}</code> in{" "}
          <code className="rounded bg-muted px-1 py-0.5">.env.local</code> and run the
          migrations, then reload.
        </p>
      </div>
    </div>
  );
}
