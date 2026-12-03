"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import type { HomepageSectionKey } from "@/db/schema";
import {
  createHomepageItemAction,
  deleteHomepageItemAction,
  reorderHomepageItemsAction,
  updateHomepageItemAction,
} from "@/lib/cms/actions";
import type { IAdminHomepageItemRecord } from "@/lib/cms/homepage-service";
import { homepageItemInputSchema, normalizeSlug } from "@/lib/cms/validators";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SECTION_META: Array<{
  key: HomepageSectionKey;
  title: string;
  description: string;
  icons: string[];
}> = [
  {
    key: "why_work_with_me",
    title: "Why Work With Me",
    description: "Four core value-proposition cards shown below Featured Skills on `/`.",
    icons: ["Code2", "Sparkles", "Rocket", "Lightbulb"],
  },
  {
    key: "philosophy",
    title: "Development Philosophy",
    description: "Numbered core engineering principles shown on the homepage.",
    icons: [],
  },
  {
    key: "current_learning",
    title: "Currently Learning",
    description: "Active learning & research focus cards shown on `/`.",
    icons: ["Brain", "Database", "Globe", "BookOpen"],
  },
];

interface IHomepageManagerProps {
  initialItems: IAdminHomepageItemRecord[];
}

interface IHomepageFormState {
  mode: "create" | "edit";
  id?: number;
  sectionKey: HomepageSectionKey;
  slug: string;
  slugLocked: boolean;
  numberLabel: string;
  title: string;
  description: string;
  iconName: string;
  sortOrder: string;
}

export function HomepageManager({ initialItems }: IHomepageManagerProps) {
  const router = useRouter();
  const [items, setItems] = useState<IAdminHomepageItemRecord[]>(initialItems);
  const [form, setForm] = useState<IHomepageFormState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [deleteTarget, setDeleteTarget] =
    useState<IAdminHomepageItemRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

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

  const grouped = useMemo(() => {
    const map = new Map<HomepageSectionKey, IAdminHomepageItemRecord[]>();
    for (const meta of SECTION_META) map.set(meta.key, []);
    for (const item of items) {
      const list = map.get(item.sectionKey) ?? [];
      list.push(item);
      map.set(item.sectionKey, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    }
    return map;
  }, [items]);

  function openCreateModal(sectionKey: HomepageSectionKey) {
    setFieldErrors({});
    const existingCount = grouped.get(sectionKey)?.length ?? 0;
    setForm({
      mode: "create",
      sectionKey,
      slug: "",
      slugLocked: false,
      numberLabel:
        sectionKey === "philosophy"
          ? String(existingCount + 1).padStart(2, "0")
          : "",
      title: "",
      description: "",
      iconName:
        SECTION_META.find((m) => m.key === sectionKey)?.icons[0] ?? "",
      sortOrder: "",
    });
  }

  function openEditModal(entry: IAdminHomepageItemRecord) {
    setFieldErrors({});
    setForm({
      mode: "edit",
      id: entry.id,
      sectionKey: entry.sectionKey,
      slug: entry.slug,
      slugLocked: true,
      numberLabel: entry.numberLabel ?? "",
      title: entry.title,
      description: entry.description,
      iconName: entry.iconName ?? "",
      sortOrder: String(entry.sortOrder),
    });
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || isSaving) return;

    setFieldErrors({});
    setFeedback(null);

    const trimmedSlug = form.slug.trim();
    const payload = {
      sectionKey: form.sectionKey,
      ...(trimmedSlug ? { slug: trimmedSlug } : {}),
      numberLabel:
        form.sectionKey === "philosophy" ? form.numberLabel.trim() || null : null,
      title: form.title,
      description: form.description,
      iconName:
        form.sectionKey !== "philosophy" ? form.iconName.trim() || null : null,
      ...(form.sortOrder.trim() !== "" ? { sortOrder: Number(form.sortOrder) } : {}),
    };

    const parsed = homepageItemInputSchema.safeParse(payload);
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
        const res = await createHomepageItemAction(payload);
        if (!res.ok) {
          setFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setItems((prev) => [...prev, res.data]);
        setFeedback({ type: "success", message: res.message });
      } else if (form.id !== undefined) {
        const res = await updateHomepageItemAction(form.id, payload);
        if (!res.ok) {
          setFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setItems((prev) =>
          prev.map((item) => (item.id === res.data.id ? res.data : item)),
        );
        setFeedback({ type: "success", message: res.message });
      }

      setForm(null);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleReorder(
    sectionKey: HomepageSectionKey,
    sectionItems: IAdminHomepageItemRecord[],
    index: number,
    delta: -1 | 1,
  ) {
    if (isReordering) return;
    const target = index + delta;
    if (target < 0 || target >= sectionItems.length) return;

    const previous = items;
    const reordered = [...sectionItems];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updatedOrderIds = reordered.map((i) => i.id);
    const rankMap = new Map(updatedOrderIds.map((id, idx) => [id, idx + 1]));

    setItems((prev) =>
      prev.map((item) =>
        rankMap.has(item.id)
          ? { ...item, sortOrder: rankMap.get(item.id)! }
          : item,
      ),
    );
    setIsReordering(true);
    setFeedback(null);
    try {
      const res = await reorderHomepageItemsAction(sectionKey, updatedOrderIds);
      if (!res.ok) {
        setItems(previous);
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
      const res = await deleteHomepageItemAction(deleteTarget.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        setDeleteTarget(null);
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setFeedback({
        type: "success",
        message: `Deleted "${deleteTarget.title}".`,
      });
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  }

  const activeSectionMeta = form
    ? SECTION_META.find((m) => m.key === form.sectionKey)
    : undefined;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Homepage Content Sections
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage the cards inside Why Work With Me, Development Philosophy, and Currently
          Learning on <code>/</code>.
        </p>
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

      <div className="space-y-6">
        {SECTION_META.map((section) => {
          const sectionItems = grouped.get(section.key) ?? [];
          return (
            <section
              key={section.key}
              className="glass-panel rounded-2xl border border-border overflow-hidden"
              aria-labelledby={`section-heading-${section.key}`}
            >
              <div className="flex flex-col gap-3 border-b border-border/70 bg-muted/20 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3
                    id={`section-heading-${section.key}`}
                    className="text-base font-bold text-foreground"
                  >
                    {section.title}{" "}
                    <span className="ml-1 rounded-full border border-border px-2 py-0.5 font-mono text-[11px] font-normal text-muted-foreground">
                      {sectionItems.length}
                    </span>
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {section.description}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openCreateModal(section.key)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Item</span>
                </Button>
              </div>

              {sectionItems.length === 0 ? (
                <div className="px-5 py-8 text-sm text-muted-foreground">
                  No cards in this section yet.
                </div>
              ) : (
                <ul className="divide-y divide-border/60">
                  {sectionItems.map((item, idx) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.numberLabel && (
                            <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-primary">
                              {item.numberLabel}
                            </span>
                          )}
                          <h4 className="font-semibold text-foreground">{item.title}</h4>
                          {item.iconName && (
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                              icon: {item.iconName}
                            </span>
                          )}
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {item.slug}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground">{item.description}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          disabled={idx === 0 || isReordering}
                          onClick={() =>
                            handleReorder(section.key, sectionItems, idx, -1)
                          }
                          aria-label={`Move ${item.title} up`}
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          disabled={idx === sectionItems.length - 1 || isReordering}
                          onClick={() =>
                            handleReorder(section.key, sectionItems, idx, 1)
                          }
                          aria-label={`Move ${item.title} down`}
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
                          aria-label={`Delete ${item.title}`}
                          className="border-destructive/30 text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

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
            aria-labelledby="homepage-modal-title"
            className="glass-panel relative z-10 w-full max-w-lg rounded-2xl border border-border p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-4">
              <h3 id="homepage-modal-title" className="text-lg font-bold text-foreground">
                {form.mode === "create"
                  ? `Add Item · ${activeSectionMeta?.title}`
                  : `Edit Item · ${form.title}`}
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
              <div className="space-y-1.5">
                <Label htmlFor="hp-title">Title *</Label>
                <Input
                  id="hp-title"
                  value={form.title}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    setForm((prev) =>
                      prev
                        ? {
                            ...prev,
                            title: nextTitle,
                            slug: prev.slugLocked ? prev.slug : normalizeSlug(nextTitle),
                          }
                        : null,
                    );
                  }}
                  required
                />
                {fieldErrors.title && (
                  <p className="text-xs text-destructive">{fieldErrors.title[0]}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="hp-slug">Slug</Label>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) =>
                          prev ? { ...prev, slugLocked: !prev.slugLocked } : null,
                        )
                      }
                      className="text-xs text-primary hover:underline"
                    >
                      {form.slugLocked ? "Unlock" : "Lock"}
                    </button>
                  </div>
                  <Input
                    id="hp-slug"
                    value={form.slug}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev
                          ? { ...prev, slug: e.target.value.toLowerCase(), slugLocked: true }
                          : null,
                      )
                    }
                    placeholder="auto-generated"
                  />
                  {fieldErrors.slug && (
                    <p className="text-xs text-destructive">{fieldErrors.slug[0]}</p>
                  )}
                </div>

                {form.sectionKey === "philosophy" ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="hp-num">Number Label</Label>
                    <Input
                      id="hp-num"
                      value={form.numberLabel}
                      onChange={(e) =>
                        setForm((prev) =>
                          prev ? { ...prev, numberLabel: e.target.value } : null,
                        )
                      }
                      placeholder="01"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="hp-icon">Lucide Icon</Label>
                    <select
                      id="hp-icon"
                      value={form.iconName}
                      onChange={(e) =>
                        setForm((prev) =>
                          prev ? { ...prev, iconName: e.target.value } : null,
                        )
                      }
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                    >
                      <option value="">Default Icon</option>
                      {(activeSectionMeta?.icons ?? []).map((iconKey) => (
                        <option key={iconKey} value={iconKey}>
                          {iconKey}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="hp-desc">Description *</Label>
                <Textarea
                  id="hp-desc"
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) =>
                      prev ? { ...prev, description: e.target.value } : null,
                    )
                  }
                  required
                />
                {fieldErrors.description && (
                  <p className="text-xs text-destructive">{fieldErrors.description[0]}</p>
                )}
              </div>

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
                  <span>{form.mode === "create" ? "Add Item" : "Save Changes"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Homepage Card"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.title}" from the public homepage?`
            : ""
        }
        confirmLabel="Delete Item"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
