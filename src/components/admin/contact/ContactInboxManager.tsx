"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Mail, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { IAdminContactMessageList } from "@/lib/cms/contact-inbox-service";

interface IContactInboxManagerProps {
  data: IAdminContactMessageList;
  showDeletedNotice?: boolean;
}

const STATUS_LABELS: Record<string, string> = {
  unread: "Unread",
  read: "Read",
  replied: "Replied",
  archived: "Archived",
  spam: "Spam",
};

function formatUtcDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(iso));
}

export function ContactInboxManager({
  data,
  showDeletedNotice = false,
}: IContactInboxManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [searchValue, setSearchValue] = useState(data.filters.q);
  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  function pushQuery(next: { q?: string; status?: string; page?: number }) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("deleted");
    if (next.q !== undefined) {
      if (next.q.trim()) params.set("q", next.q.trim());
      else params.delete("q");
    }
    if (next.status !== undefined) {
      if (next.status === "all") params.delete("status");
      else params.set("status", next.status);
    }
    if (next.page !== undefined) {
      if (next.page <= 1) params.delete("page");
      else params.set("page", String(next.page));
    }
    const query = params.toString();
    router.push(query ? `/dashboard/messages?${query}` : "/dashboard/messages");
  }

  function handleSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    pushQuery({ q: searchValue, page: 1 });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--cyan-accent)]">
          Portfolio CMS
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Contact Inbox
        </h1>
        <p className="text-sm text-muted-foreground">
          Search and manage messages submitted through the public contact form.
        </p>
      </header>

      {showDeletedNotice && (
        <p
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300"
        >
          Contact message deleted.
        </p>
      )}

      <section className="glass-panel space-y-4 rounded-2xl p-4 sm:p-5" aria-label="Inbox filters">
        <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row">
          <label className="sr-only" htmlFor="contact-search">
            Search messages
          </label>
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="contact-search"
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
              placeholder="Search name, email, subject or message"
              className="pl-9"
              maxLength={120}
            />
          </div>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="contact-status">
              Filter by status
            </label>
            <select
              id="contact-status"
              value={data.filters.status}
              onChange={(event) => pushQuery({ status: event.target.value, page: 1 })}
              className="h-10 min-w-32 rounded border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <option value="all">All statuses</option>
              <option value="unread">Unread</option>
              <option value="read">Read</option>
              <option value="replied">Replied</option>
              <option value="archived">Archived</option>
              <option value="spam">Spam</option>
            </select>
            <Button type="submit" variant="outline">
              Search
            </Button>
          </div>
        </form>
      </section>

      {data.messages.length === 0 ? (
        <section className="glass-panel flex min-h-56 flex-col items-center justify-center rounded-2xl px-6 py-10 text-center">
          <Mail className="mb-3 h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-foreground">
            {data.total === 0 ? "Your inbox is empty" : "No messages match these filters"}
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {data.total === 0
              ? "New contact form submissions will appear here."
              : "Try a different search term or status filter."}
          </p>
        </section>
      ) : (
        <section className="space-y-3" aria-label="Contact messages">
          {data.messages.map((message) => (
            <Link
              key={message.id}
              href={`/dashboard/messages/${message.id}`}
              className="glass-panel block rounded-2xl p-4 transition-colors hover:border-[color:var(--cyan-accent)]/40 sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-foreground">{message.subject}</h2>
                    <span className="rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[10px] font-mono uppercase text-muted-foreground">
                      {STATUS_LABELS[message.status]}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">{message.name}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="break-all">{message.email}</span>
                  </p>
                  <p className="line-clamp-2 break-words text-sm text-muted-foreground">
                    {message.excerpt}
                  </p>
                </div>
                <time
                  dateTime={message.createdAt}
                  className="shrink-0 text-xs font-mono text-muted-foreground"
                >
                  {formatUtcDate(message.createdAt)} UTC
                </time>
              </div>
            </Link>
          ))}
          <div className="flex flex-col gap-3 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs font-mono text-muted-foreground">
              Page {data.page} of {totalPages} ({data.total} message{data.total === 1 ? "" : "s"})
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={data.page <= 1}
                onClick={() => pushQuery({ page: data.page - 1 })}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={data.page >= totalPages}
                onClick={() => pushQuery({ page: data.page + 1 })}
              >
                Next
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
