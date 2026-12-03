import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldAlert, ShieldCheck } from "lucide-react";

import { isDatabaseConfigured } from "@/db";
import { getProfileSettingsData } from "@/db/queries";
import { getAuthenticatedAdmin } from "@/lib/auth/session";
import { isAuthSecretConfigured } from "@/lib/auth/session-config";
import { LoginForm } from "@/components/admin/LoginForm";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Sign In",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminLoginPage() {
  const existingAdmin = await getAuthenticatedAdmin();
  if (existingAdmin) {
    redirect("/dashboard");
  }

  const [profile, dbConfigured, authConfigured] = await Promise.all([
    getProfileSettingsData().catch(() => null),
    Promise.resolve(isDatabaseConfigured()),
    Promise.resolve(isAuthSecretConfigured()),
  ]);

  const serviceReady = dbConfigured && authConfigured;
  const brandName = profile?.brand.shortName ?? "Portfolio";

  return (
    <main className="relative flex min-h-screen flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to {brandName}</span>
        </Link>

        <ThemeToggle />
      </div>

      <section
        aria-labelledby="admin-login-heading"
        className="mx-auto my-8 w-full max-w-md"
      >
        <div className="glass-panel rounded-2xl p-6 sm:p-8">
          <div className="mb-6 space-y-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[color:var(--cyan-accent)]/30 bg-[color:var(--cyan-accent)]/10 text-[color:var(--cyan-accent)]">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="text-xs font-mono uppercase tracking-widest text-[color:var(--cyan-accent)]">
              Private Access
            </p>
            <h1
              id="admin-login-heading"
              className="text-2xl font-bold tracking-tight text-foreground"
            >
              Admin Sign In
            </h1>
            <p className="text-sm text-muted-foreground">
              Sign in with your owner credentials to access the management dashboard.
            </p>
          </div>

          {!serviceReady && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-300 light:text-amber-800"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Authentication setup incomplete</p>
                <p className="mt-0.5 opacity-90">
                  Configure <code>DATABASE_URL</code> and <code>AUTH_SECRET</code> in your
                  server environment and run <code>npm run admin:bootstrap</code>.
                </p>
              </div>
            </div>
          )}

          <LoginForm disabled={!serviceReady} />
        </div>
      </section>

      <footer className="mx-auto w-full max-w-5xl text-center text-xs text-muted-foreground">
        Protected server-side session authentication
      </footer>
    </main>
  );
}
