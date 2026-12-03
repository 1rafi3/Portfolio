"use client";

import { useState } from "react";
import { Menu, X } from "lucide-react";

interface IAdminMobileNavProps {
  children: React.ReactNode;
}

export function AdminMobileNav({ children }: IAdminMobileNavProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open dashboard navigation"
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-border/70 bg-muted/40 text-foreground transition-colors hover:bg-muted lg:hidden"
      >
        <Menu className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full w-72 flex-col border-r border-border bg-background p-5 shadow-2xl">
            <div className="mb-6 flex items-center justify-between border-b border-border/60 pb-4">
              <span className="font-mono text-sm font-bold text-foreground">
                Admin Navigation
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close dashboard navigation"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto" onClick={() => setOpen(false)}>
              {children}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
