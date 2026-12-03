"use client";

import { Button } from "@/components/ui/button";

export default function ContactInboxError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="glass-panel rounded-2xl p-6 text-center">
      <h1 className="text-lg font-semibold text-foreground">Unable to load contact inbox</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The inbox could not be loaded. Please try again.
      </p>
      <Button type="button" className="mt-4" onClick={reset}>
        Try again
      </Button>
    </section>
  );
}
