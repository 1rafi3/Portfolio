"use client";

import { Button } from "@/components/ui/button";

export default function GlobalSiteSettingsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="glass-panel rounded-2xl p-6 text-center">
      <h1 className="text-lg font-semibold text-foreground">Unable to load site settings</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Settings could not be loaded. Please try again.
      </p>
      <Button type="button" className="mt-4" onClick={reset}>
        Try again
      </Button>
    </section>
  );
}
