"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Share2,
  Trash2,
  X,
} from "lucide-react";

import {
  createSocialLinkAction,
  deleteSocialLinkAction,
  reorderSocialLinksAction,
  toggleSocialLinkActiveAction,
  updateSocialLinkAction,
} from "@/lib/cms/actions";
import type { IAdminSocialLinkRecord } from "@/lib/cms/social-links-service";
import { socialLinkInputSchema } from "@/lib/cms/validators";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const ICON_OPTIONS = ["github", "linkedin", "mail", "globe"] as const;

interface ISocialLinksManagerProps {
  initialLinks: IAdminSocialLinkRecord[];
}

interface ISocialFormState {
  mode: "create" | "edit";
  id?: number;
  platform: string;
  url: string;
  icon: string;
  label: string;
  active: boolean;
  sortOrder: string;
}

export function SocialLinksManager({ initialLinks }: ISocialLinksManagerProps) {
  const router = useRouter();
  const [links, setLinks] = useState<IAdminSocialLinkRecord[]>(initialLinks);
  const [form, setForm] = useState<ISocialFormState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [isReordering, setIsReordering] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<IAdminSocialLinkRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    setLinks(initialLinks);
  }, [initialLinks]);

  useEffect(() => {
    if (!form) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSaving) {
        setForm(null);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [form, isSaving]);

  function openCreateModal() {
    setFieldErrors({});
    setForm({
      mode: "create",
      platform: "",
      url: "",
      icon: "globe",
      label: "",
      active: true,
      sortOrder: "",
    });
  }

  function openEditModal(entry: IAdminSocialLinkRecord) {
    setFieldErrors({});
    setForm({
      mode: "edit",
      id: entry.id,
      platform: entry.platform,
      url: entry.url,
      icon: entry.icon,
      label: entry.label,
      active: entry.active,
      sortOrder: String(entry.sortOrder),
    });
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || isSaving) return;

    setFieldErrors({});
    setFeedback(null);

    const payload = {
      platform: form.platform,
      url: form.url,
      icon: form.icon,
      label: form.label,
      active: form.active,
      ...(form.sortOrder.trim() !== "" ? { sortOrder: Number(form.sortOrder) } : {}),
    };

    const parsed = socialLinkInputSchema.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      setFeedback({
        type: "error",
        message: "Please review highlighted fields before saving.",
      });
      return;
    }

    setIsSaving(true);
    try {
      if (form.mode === "create") {
        const res = await createSocialLinkAction(payload);
        if (!res.ok) {
          setFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setLinks((prev) =>
          [...prev, res.data].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
        );
        setFeedback({ type: "success", message: res.message });
      } else if (form.id !== undefined) {
        const res = await updateSocialLinkAction(form.id, payload);
        if (!res.ok) {
          setFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setLinks((prev) =>
          prev
            .map((item) => (item.id === res.data.id ? res.data : item))
            .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
        );
        setFeedback({ type: "success", message: res.message });
      }

      setForm(null);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleActive(item: IAdminSocialLinkRecord) {
    if (busyId !== null) return;
    setBusyId(item.id);
    setFeedback(null);
    try {
      const res = await toggleSocialLinkActiveAction(item.id, !item.active);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setLinks((prev) => prev.map((l) => (l.id === item.id ? res.data : l)));
      setFeedback({ type: "success", message: res.message });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReorder(index: number, delta: -1 | 1) {
    if (isReordering) return;
    const target = index + delta;
    if (target < 0 || target >= links.length) return;

    const previous = links;
    const reordered = [...links];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updated = reordered.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));

    setLinks(updated);
    setIsReordering(true);
    setFeedback(null);
    try {
      const res = await reorderSocialLinksAction(updated.map((l) => l.id));
      if (!res.ok) {
        setLinks(previous);
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setFeedback({ type: "success", message: res.message });
      router.refresh();
    } finally {
      setIsReordering(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setFeedback(null);
    try {
      const res = await deleteSocialLinkAction(deleteTarget.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        setDeleteTarget(null);
        return;
      }
      setLinks((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setFeedback({
        type: "success",
        message: `Removed social link "${deleteTarget.platform}".`,
      });
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Social Links
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage {links.length} external profile{" "}
            {links.length === 1 ? "link" : "links"} displayed in Hero, Contact, and
            Footer. Safe validation enforces <code>https://</code>,{" "}
            <code>http://</code>, relative <code>/</code>, or valid <code>mailto:</code>{" "}
            addresses.
          </p>
        </div>

        <Button type="button" onClick={openCreateModal}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Social Link</span>
        </Button>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              : "flex items-start gap-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300 light:text-emerald-800"
          }
        >
          {feedback.type === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {links.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-border px-6 py-14 text-center">
          <Share2 className="mx-auto h-10 w-10 text-muted-foreground/70" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-foreground">
            No social links configured yet
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Add links such as GitHub, LinkedIn, or Email to connect visitors directly.
          </p>
        </div>
      ) : (
        <div className="glass-panel divide-y divide-border/70 rounded-2xl border border-border overflow-hidden">
          {links.map((item, idx) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                    #{idx + 1}
                  </span>
                  <h3 className="text-base font-bold text-foreground">{item.platform}</h3>
                  <span className="rounded bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                    icon: {item.icon}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      item.active
                        ? "border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 light:text-emerald-800"
                        : "border border-border bg-muted/40 text-muted-foreground"
                    }`}
                  >
                    {item.active ? "Visible" : "Hidden"}
                  </span>
                </div>

                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground/80">{item.label}</span> ·{" "}
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[color:var(--cyan-accent)] hover:underline"
                  >
                    <span className="truncate max-w-sm">{item.url}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busyId === item.id}
                  onClick={() => handleToggleActive(item)}
                  aria-label={`${item.active ? "Hide" : "Show"} ${item.platform}`}
                >
                  {item.active ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{item.active ? "Hide" : "Show"}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  disabled={idx === 0 || isReordering}
                  onClick={() => handleReorder(idx, -1)}
                  aria-label={`Move ${item.platform} up`}
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  disabled={idx === links.length - 1 || isReordering}
                  onClick={() => handleReorder(idx, 1)}
                  aria-label={`Move ${item.platform} down`}
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openEditModal(item)}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Delete ${item.platform}`}
                  className="border-destructive/30 text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => {
              if (!isSaving) setForm(null);
            }}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="social-modal-title"
            className="glass-panel relative z-10 w-full max-w-lg rounded-2xl border border-border p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-4">
              <h3 id="social-modal-title" className="text-lg font-bold text-foreground">
                {form.mode === "create"
                  ? "Add Social Link"
                  : `Edit Social Link · ${form.platform}`}
              </h3>
              <button
                type="button"
                onClick={() => setForm(null)}
                disabled={isSaving}
                aria-label="Close modal"
                className="rounded-lg p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="soc-platform">Platform Name *</Label>
                  <Input
                    id="soc-platform"
                    value={form.platform}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, platform: e.target.value } : null,
                      )
                    }
                    placeholder="e.g. GitHub, LinkedIn, Email"
                    required
                  />
                  {fieldErrors.platform && (
                    <p className="text-xs text-destructive">{fieldErrors.platform[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="soc-icon">Icon Identifier *</Label>
                  <Input
                    id="soc-icon"
                    list="social-icon-keys"
                    value={form.icon}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, icon: e.target.value.toLowerCase() } : null,
                      )
                    }
                    placeholder="github, linkedin, mail, globe"
                    required
                  />
                  {fieldErrors.icon && (
                    <p className="text-xs text-destructive">{fieldErrors.icon[0]}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="soc-url">Profile URL *</Label>
                <Input
                  id="soc-url"
                  value={form.url}
                  onChange={(e) =>
                    setForm((prev) => (prev ? { ...prev, url: e.target.value } : null))
                  }
                  placeholder="https://github.com/username or mailto:you@example.com"
                  required
                />
                {fieldErrors.url && (
                  <p className="text-xs text-destructive">{fieldErrors.url[0]}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="soc-label">Accessible Label *</Label>
                  <Input
                    id="soc-label"
                    value={form.label}
                    onChange={(e) =>
                      setForm((prev) => (prev ? { ...prev, label: e.target.value } : null))
                    }
                    placeholder="Visit my GitHub profile"
                    required
                  />
                  {fieldErrors.label && (
                    <p className="text-xs text-destructive">{fieldErrors.label[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="soc-order">Display Order</Label>
                  <Input
                    id="soc-order"
                    type="number"
                    min={0}
                    max={9999}
                    value={form.sortOrder}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, sortOrder: e.target.value } : null,
                      )
                    }
                    placeholder="Auto"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) =>
                    setForm((prev) =>
                      prev ? { ...prev, active: e.target.checked } : null,
                    )
                  }
                  className="h-4 w-4 rounded border-border accent-primary"
                />
                <span>Visible across public Hero, Contact &amp; Footer</span>
              </label>

              <div className="flex justify-end gap-2.5 border-t border-border/60 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setForm(null)}
                  disabled={isSaving}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>{form.mode === "create" ? "Create Link" : "Save Link"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <datalist id="social-icon-keys">
        {ICON_OPTIONS.map((key) => (
          <option key={key} value={key} />
        ))}
      </datalist>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Social Link"
        description={
          deleteTarget
            ? `Permanently delete the "${deleteTarget.platform}" profile link?`
            : ""
        }
        confirmLabel="Delete Link"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
