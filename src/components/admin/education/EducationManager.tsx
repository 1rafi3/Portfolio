"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Award,
  BookOpen,
  CheckCircle2,
  Edit3,
  GraduationCap,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import type { IMediaAssetJson } from "@/db/schema";
import {
  createEducationAction,
  deleteEducationAction,
  reorderEducationsAction,
  updateEducationAction,
} from "@/lib/cms/actions";
import type { IAdminEducationRecord } from "@/lib/cms/education-service";
import { educationInputSchema, normalizeSlug } from "@/lib/cms/validators";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { StringListInput } from "@/components/admin/StringListInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface IEducationManagerProps {
  initialItems: IAdminEducationRecord[];
}

interface IEducationFormState {
  mode: "create" | "edit";
  id?: number;
  institution: string;
  degree: string;
  slug: string;
  slugLocked: boolean;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  cgpa: string;
  achievements: string[];
  relevantCoursework: string[];
  logoSrc: string;
  logoAlt: string;
  logoWidth: string;
  logoHeight: string;
  logoPublicId: string;
  sortOrder: string;
}

function buildOptionalMedia(
  src: string,
  alt: string,
  width: string,
  height: string,
  publicId: string,
): IMediaAssetJson | null {
  const trimmedSrc = src.trim();
  if (!trimmedSrc) return null;
  return {
    src: trimmedSrc,
    alt: alt.trim(),
    width: Number(width) || 128,
    height: Number(height) || 128,
    ...(publicId.trim() ? { publicId: publicId.trim() } : {}),
  };
}

export function EducationManager({ initialItems }: IEducationManagerProps) {
  const router = useRouter();
  const [items, setItems] = useState<IAdminEducationRecord[]>(initialItems);
  const [form, setForm] = useState<IEducationFormState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<IAdminEducationRecord | null>(null);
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

  function openCreateModal() {
    setFieldErrors({});
    setForm({
      mode: "create",
      institution: "",
      degree: "",
      slug: "",
      slugLocked: false,
      startDate: "",
      endDate: "",
      isCurrent: false,
      cgpa: "",
      achievements: [],
      relevantCoursework: [],
      logoSrc: "",
      logoAlt: "",
      logoWidth: "128",
      logoHeight: "128",
      logoPublicId: "",
      sortOrder: "",
    });
  }

  function openEditModal(entry: IAdminEducationRecord) {
    setFieldErrors({});
    const isCurrent = entry.endDate.trim().toLowerCase() === "present";
    setForm({
      mode: "edit",
      id: entry.id,
      institution: entry.institution,
      degree: entry.degree,
      slug: entry.slug,
      slugLocked: true,
      startDate: entry.startDate,
      endDate: entry.endDate,
      isCurrent,
      cgpa: entry.cgpa ?? "",
      achievements: entry.achievements,
      relevantCoursework: entry.relevantCoursework,
      logoSrc: entry.logo?.src ?? "",
      logoAlt: entry.logo?.alt ?? "",
      logoWidth: entry.logo ? String(entry.logo.width) : "128",
      logoHeight: entry.logo ? String(entry.logo.height) : "128",
      logoPublicId: entry.logo?.publicId ?? "",
      sortOrder: String(entry.sortOrder),
    });
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || isSaving) return;

    setFieldErrors({});
    setFeedback(null);

    const trimmedSlug = form.slug.trim();
    const resolvedEndDate = form.isCurrent ? "Present" : form.endDate.trim();
    const payload = {
      institution: form.institution,
      degree: form.degree,
      ...(trimmedSlug ? { slug: trimmedSlug } : {}),
      startDate: form.startDate,
      endDate: resolvedEndDate,
      cgpa: form.cgpa.trim() || null,
      achievements: form.achievements,
      relevantCoursework: form.relevantCoursework,
      logo: buildOptionalMedia(
        form.logoSrc,
        form.logoAlt,
        form.logoWidth,
        form.logoHeight,
        form.logoPublicId,
      ),
      ...(form.sortOrder.trim() !== "" ? { sortOrder: Number(form.sortOrder) } : {}),
    };

    const parsed = educationInputSchema.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors);
      setFeedback({
        type: "error",
        message: "Please review the highlighted fields before saving.",
      });
      return;
    }

    setIsSaving(true);
    try {
      if (form.mode === "create") {
        const res = await createEducationAction(payload);
        if (!res.ok) {
          setFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setItems((prev) =>
          [...prev, res.data].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
        );
        setFeedback({
          type: "success",
          message: `Created education entry "${res.data.degree}".`,
        });
      } else if (form.id !== undefined) {
        const res = await updateEducationAction(form.id, payload);
        if (!res.ok) {
          setFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setItems((prev) =>
          prev
            .map((item) => (item.id === res.data.id ? res.data : item))
            .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
        );
        setFeedback({
          type: "success",
          message: `Updated education entry "${res.data.degree}".`,
        });
      }

      setForm(null);
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  async function handleReorder(index: number, delta: -1 | 1) {
    if (isReordering) return;
    const target = index + delta;
    if (target < 0 || target >= items.length) return;

    const previous = items;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updated = reordered.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));

    setItems(updated);
    setIsReordering(true);
    setFeedback(null);
    try {
      const res = await reorderEducationsAction(updated.map((item) => item.id));
      if (!res.ok) {
        setItems(previous);
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setFeedback({ type: "success", message: "Education order updated." });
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
      const res = await deleteEducationAction(deleteTarget.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        setDeleteTarget(null);
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setFeedback({
        type: "success",
        message: `Deleted "${deleteTarget.degree}" at ${deleteTarget.institution}.`,
      });
      setDeleteTarget(null);
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Education Timeline
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage {items.length} academic {items.length === 1 ? "entry" : "entries"} shown on
            the public Education page. The entry with a CGPA value also populates the Hero
            badge highlight.
          </p>
        </div>

        <Button type="button" onClick={openCreateModal}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Education</span>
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

      {items.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-border px-6 py-14 text-center">
          <GraduationCap className="mx-auto h-10 w-10 text-muted-foreground/70" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-foreground">
            No education entries yet
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Add your degree, diploma, or academic certifications to showcase them cleanly on your
            portfolio timeline.
          </p>
          <div className="mt-5">
            <Button type="button" onClick={openCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add First Education</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((entry, idx) => (
            <article
              key={entry.id}
              className="glass-panel rounded-2xl border border-border p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                      #{idx + 1}
                    </span>
                    <h3 className="text-lg font-bold text-foreground">{entry.degree}</h3>
                    {entry.cgpa && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300 light:text-emerald-800">
                        <Award className="h-3 w-3" aria-hidden="true" />
                        CGPA: {entry.cgpa}
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-medium text-muted-foreground">
                    {entry.institution}{" "}
                    <span className="mx-1.5 text-border">·</span>
                    <span className="font-mono text-xs">
                      {entry.startDate} — {entry.endDate}
                    </span>
                    <span className="mx-1.5 text-border">·</span>
                    <span className="font-mono text-xs">{entry.slug}</span>
                  </p>

                  {entry.achievements.length > 0 && (
                    <div className="pt-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Achievements ({entry.achievements.length})
                      </p>
                      <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                        {entry.achievements.slice(0, 3).map((ach, achIdx) => (
                          <li key={achIdx} className="line-clamp-1">
                            • {ach}
                          </li>
                        ))}
                        {entry.achievements.length > 3 && (
                          <li className="font-medium text-primary">
                            +{entry.achievements.length - 3} more
                          </li>
                        )}
                      </ul>
                    </div>
                  )}

                  {entry.relevantCoursework.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <BookOpen className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      {entry.relevantCoursework.slice(0, 8).map((course) => (
                        <span
                          key={course}
                          className="rounded-md border border-border/80 bg-background/50 px-2 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {course}
                        </span>
                      ))}
                      {entry.relevantCoursework.length > 8 && (
                        <span className="text-[11px] text-muted-foreground">
                          +{entry.relevantCoursework.length - 8} more
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={idx === 0 || isReordering}
                    onClick={() => handleReorder(idx, -1)}
                    aria-label={`Move ${entry.degree} up`}
                    title="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    disabled={idx === items.length - 1 || isReordering}
                    onClick={() => handleReorder(idx, 1)}
                    aria-label={`Move ${entry.degree} down`}
                    title="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openEditModal(entry)}
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Edit</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    onClick={() => setDeleteTarget(entry)}
                    aria-label={`Delete ${entry.degree}`}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </article>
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
            aria-labelledby="education-modal-title"
            className="glass-panel relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-4">
              <h3 id="education-modal-title" className="text-lg font-bold text-foreground">
                {form.mode === "create"
                  ? "Add Education Entry"
                  : `Edit Education: ${form.degree}`}
              </h3>
              <button
                type="button"
                onClick={() => setForm(null)}
                disabled={isSaving}
                aria-label="Close education modal"
                className="rounded-lg p-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="edu-degree">Degree / Program *</Label>
                  <Input
                    id="edu-degree"
                    value={form.degree}
                    onChange={(e) => {
                      const nextDegree = e.target.value;
                      setForm((prev) =>
                        prev
                          ? {
                              ...prev,
                              degree: nextDegree,
                              slug: prev.slugLocked
                                ? prev.slug
                                : normalizeSlug(`${prev.institution}-${nextDegree}`),
                            }
                          : null,
                      );
                    }}
                    placeholder="e.g. B.Sc. in Computer Science & Engineering"
                    required
                  />
                  {fieldErrors.degree && (
                    <p className="text-xs text-destructive">{fieldErrors.degree[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edu-institution">Institution *</Label>
                  <Input
                    id="edu-institution"
                    value={form.institution}
                    onChange={(e) => {
                      const nextInstitution = e.target.value;
                      setForm((prev) =>
                        prev
                          ? {
                              ...prev,
                              institution: nextInstitution,
                              slug: prev.slugLocked
                                ? prev.slug
                                : normalizeSlug(`${nextInstitution}-${prev.degree}`),
                            }
                          : null,
                      );
                    }}
                    placeholder="e.g. Bangladesh Army University of Science and Technology"
                    required
                  />
                  {fieldErrors.institution && (
                    <p className="text-xs text-destructive">{fieldErrors.institution[0]}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="edu-slug">Identifier Slug</Label>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) =>
                          prev ? { ...prev, slugLocked: !prev.slugLocked } : null,
                        )
                      }
                      className="text-xs text-primary hover:underline"
                    >
                      {form.slugLocked ? "Unlock auto-sync" : "Lock slug"}
                    </button>
                  </div>
                  <Input
                    id="edu-slug"
                    value={form.slug}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev
                          ? { ...prev, slug: e.target.value.toLowerCase(), slugLocked: true }
                          : null,
                      )
                    }
                    placeholder="auto-generated-from-institution-degree"
                  />
                  {fieldErrors.slug && (
                    <p className="text-xs text-destructive">{fieldErrors.slug[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edu-cgpa">CGPA / Result (optional)</Label>
                  <Input
                    id="edu-cgpa"
                    value={form.cgpa}
                    onChange={(e) =>
                      setForm((prev) => (prev ? { ...prev, cgpa: e.target.value } : null))
                    }
                    placeholder="e.g. 3.85 / 4.00 or GPA 5.00"
                  />
                  {fieldErrors.cgpa && (
                    <p className="text-xs text-destructive">{fieldErrors.cgpa[0]}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edu-start">Start Date *</Label>
                  <Input
                    id="edu-start"
                    value={form.startDate}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, startDate: e.target.value } : null,
                      )
                    }
                    placeholder="e.g. Jan 2023 or 2023"
                    required
                  />
                  {fieldErrors.startDate && (
                    <p className="text-xs text-destructive">{fieldErrors.startDate[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edu-end">End Date *</Label>
                  <Input
                    id="edu-end"
                    value={form.isCurrent ? "Present" : form.endDate}
                    disabled={form.isCurrent}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, endDate: e.target.value } : null,
                      )
                    }
                    placeholder="e.g. Dec 2026 or Expected 2027"
                    required={!form.isCurrent}
                  />
                  <label className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={form.isCurrent}
                      onChange={(e) =>
                        setForm((prev) =>
                          prev
                            ? {
                                ...prev,
                                isCurrent: e.target.checked,
                                endDate: e.target.checked ? "Present" : prev.endDate === "Present" ? "" : prev.endDate,
                              }
                            : null,
                        )
                      }
                      className="h-3.5 w-3.5 rounded border-border accent-primary"
                    />
                    <span>Currently studying (Present)</span>
                  </label>
                  {fieldErrors.endDate && (
                    <p className="text-xs text-destructive">{fieldErrors.endDate[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edu-order">Display Order</Label>
                  <Input
                    id="edu-order"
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
                  {fieldErrors.sortOrder && (
                    <p className="text-xs text-destructive">{fieldErrors.sortOrder[0]}</p>
                  )}
                </div>
              </div>

              <StringListInput
                id="edu-achievements"
                label="Achievements & Highlights"
                items={form.achievements}
                onChange={(next) =>
                  setForm((prev) => (prev ? { ...prev, achievements: next } : null))
                }
                placeholder="Add Dean's List honor, scholarship, or competition highlight..."
                maxItems={25}
                displayMode="rows"
              />

              <StringListInput
                id="edu-coursework"
                label="Relevant Coursework"
                items={form.relevantCoursework}
                onChange={(next) =>
                  setForm((prev) => (prev ? { ...prev, relevantCoursework: next } : null))
                }
                placeholder="Add course (e.g. Data Structures & Algorithms)..."
                maxItems={40}
                displayMode="tags"
              />

              <div className="rounded-xl border border-border/70 bg-background/40 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Institution Logo Metadata (Optional)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="edu-logo-src">Logo URL or /path</Label>
                    <Input
                      id="edu-logo-src"
                      value={form.logoSrc}
                      onChange={(e) =>
                        setForm((prev) =>
                          prev ? { ...prev, logoSrc: e.target.value } : null,
                        )
                      }
                      placeholder="https://... or /images/institution.png"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="edu-logo-alt">Logo Alt Text</Label>
                    <Input
                      id="edu-logo-alt"
                      value={form.logoAlt}
                      onChange={(e) =>
                        setForm((prev) =>
                          prev ? { ...prev, logoAlt: e.target.value } : null,
                        )
                      }
                      placeholder="University emblem"
                    />
                  </div>
                </div>
                {fieldErrors.logo && (
                  <p className="text-xs text-destructive">{fieldErrors.logo[0]}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-border/60 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setForm(null)}
                  disabled={isSaving}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>{form.mode === "create" ? "Create Entry" : "Save Changes"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete Education Entry"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.degree}" at "${deleteTarget.institution}"?`
            : ""
        }
        confirmLabel="Delete Entry"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
