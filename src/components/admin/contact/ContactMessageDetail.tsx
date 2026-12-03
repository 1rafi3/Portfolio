"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Loader2, Mail, Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { Button } from "@/components/ui/button";
import type { IAdminContactMessage } from "@/lib/cms/contact-inbox-service";
import { deleteContactMessageAction, updateContactMessageStatusAction } from "@/lib/cms/actions";

interface IContactMessageDetailProps {
  message: IAdminContactMessage;
}

const MESSAGE_STATUSES = [
  ["unread", "Unread"],
  ["read", "Read"],
  ["replied", "Replied"],
  ["archived", "Archived"],
  ["spam", "Spam"],
] as const;

function formatUtcDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(iso));
}

export function ContactMessageDetail({ message }: IContactMessageDetailProps) {
  const router = useRouter();
  const [status, setStatus] = useState(message.status);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  function updateStatus(nextStatus: string) {
    setFeedback(null);
    startTransition(async () => {
      const result = await updateContactMessageStatusAction(message.id, nextStatus);
      if (!result.ok) {
        setFeedback({ type: "error", message: result.message });
        return;
      }
      setStatus(result.data.status);
      setFeedback({ type: "success", message: result.message });
      router.refresh();
    });
  }

  async function confirmDelete() {
    setIsDeleting(true);
    setFeedback(null);
    try {
      const result = await deleteContactMessageAction(message.id);
      if (!result.ok) {
        setFeedback({ type: "error", message: result.message });
        setDeleteOpen(false);
        return;
      }
      router.push("/dashboard/messages?deleted=1");
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/dashboard/messages"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to inbox
      </Link>

      <header className="space-y-2">
        <p className="text-xs font-mono uppercase tracking-wider text-[color:var(--cyan-accent)]">
          Contact message
        </p>
        <h1 className="break-words text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          {message.subject}
        </h1>
        <p className="text-sm text-muted-foreground">{formatUtcDate(message.createdAt)} UTC</p>
      </header>

      {feedback && (
        <p
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.message}
        </p>
      )}

      <section className="glass-panel space-y-5 rounded-2xl p-5 sm:p-7">
        <div className="flex flex-col gap-4 border-b border-border/60 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="font-semibold text-foreground">{message.name}</p>
            <a
              href={`mailto:${message.email}`}
              className="inline-flex items-center gap-1.5 break-all text-sm text-[color:var(--cyan-accent)] hover:underline"
            >
              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {message.email}
              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Status</span>
            <select
              value={status}
              onChange={(event) => updateStatus(event.target.value)}
              disabled={isPending}
              className="h-9 rounded border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
            >
              {MESSAGE_STATUSES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-label="Saving status" />}
          </label>
        </div>

        <div className="min-h-40 whitespace-pre-wrap break-words text-sm leading-7 text-foreground">
          {message.message}
        </div>

        <div className="flex flex-col gap-2 border-t border-border/60 pt-5 sm:flex-row sm:justify-between">
          <div className="flex gap-2">
            {status !== "read" && (
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => updateStatus("read")}
              >
                Mark as read
              </Button>
            )}
            {status !== "unread" && (
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => updateStatus("unread")}
              >
                Mark as unread
              </Button>
            )}
          </div>
          <Button
            type="button"
            variant="destructive"
            onClick={() => setDeleteOpen(true)}
            disabled={isPending}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete message
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this message?"
        description="This permanently removes the contact submission from the inbox. This action cannot be undone."
        confirmLabel="Delete message"
        onCancel={() => setDeleteOpen(false)}
        onConfirm={confirmDelete}
        isLoading={isDeleting}
      />
    </div>
  );
}
