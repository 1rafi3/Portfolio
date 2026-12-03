"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Briefcase,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import type { IMediaAssetJson } from "@/db/schema";
import {
  createExperienceAction,
  deleteExperienceAction,
  reorderExperiencesAction,
  updateExperienceAction,
} from "@/lib/cms/actions";
import type { IAdminExperienceRecord } from "@/lib/cms/experience-service";
import { experienceInputSchema, normalizeSlug } from "@/lib/cms/validators";
import type { EmploymentType } from "@/types/experience";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { StringListInput } from "@/components/admin/StringListInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const EMPLOYMENT_TYPES: Array<{ value: EmploymentType; label: string }> = [
  { value: "full-time", label: "Full-time" },
  { value: "part-time", label: "Part-time" },
  { value: "internship", label: "Internship" },
  { value: "contract", label: "Contract" },
  { value: "freelance", label: "Freelance" },
];

interface IExperienceManagerProps {
  initialItems: IAdminExperienceRecord[];
}

interface IExperienceFormState {
  mode: "create" | "edit";
  id?: number;
  company: string;
  role: string;
  slug: string;
  slugLocked: boolean;
  location: string;
  employmentType: EmploymentType;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
  technologies: string[];
  responsibilities: string[];
  achievements: string[];
  companyUrl: string;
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

function formatEndDateLabel(endDate: string): string {
  return endDate.trim().toLowerCase() === "present" ? "Present" : endDate;
}

export function ExperienceManager({ initialItems }: IExperienceManagerProps) {
  const router = useRouter();
  const [items, setItems] = useState<IAdminExperienceRecord[]>(initialItems);
  const [form, setForm] = useState<IExperienceFormState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<IAdminExperienceRecord | null>(null);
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
      company: "",
      role: "",
      slug: "",
      slugLocked: false,
      location: "",
      employmentType: "full-time",
      startDate: "",
      endDate: "",
      isCurrent: false,
      description: "",
      technologies: [],
      responsibilities: [],
      achievements: [],
      companyUrl: "",
      logoSrc: "",
      logoAlt: "",
      logoWidth: "128",
      logoHeight: "128",
      logoPublicId: "",
      sortOrder: "",
    });
  }

  function openEditModal(entry: IAdminExperienceRecord) {
    setFieldErrors({});
    const isCurrent = entry.endDate.trim().toLowerCase() === "present";
    setForm({
      mode: "edit",
      id: entry.id,
      company: entry.company,
      role: entry.role,
      slug: entry.slug,
      slugLocked: true,
      location: entry.location ?? "",
      employmentType: entry.employmentType,
      startDate: entry.startDate,
      endDate: entry.endDate,
      isCurrent,
      description: entry.description ?? "",
      technologies: entry.technologies,
      responsibilities: entry.responsibilities,
      achievements: entry.achievements,
      companyUrl: entry.companyUrl ?? "",
      logoSrc: entry.companyLogo?.src ?? "",
      logoAlt: entry.companyLogo?.alt ?? "",
      logoWidth: entry.companyLogo ? String(entry.companyLogo.width) : "128",
      logoHeight: entry.companyLogo ? String(entry.companyLogo.height) : "128",
      logoPublicId: entry.companyLogo?.publicId ?? "",
      sortOrder: String(entry.sortOrder),
    });
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || isSaving) return;

    setFieldErrors({});
    setFeedback(null);

    const trimmedSlug = form.slug.trim();
    const resolvedEndDate = form.isCurrent ? "present" : form.endDate.trim();
    const payload = {
      company: form.company,
      role: form.role,
      ...(trimmedSlug ? { slug: trimmedSlug } : {}),
      location: form.location.trim() || null,
      employmentType: form.employmentType,
      startDate: form.startDate,
      endDate: resolvedEndDate,
      description: form.description.trim() || null,
      technologies: form.technologies,
      responsibilities: form.responsibilities,
      achievements: form.achievements,
      companyUrl: form.companyUrl.trim() || null,
      companyLogo: buildOptionalMedia(
        form.logoSrc,
        form.logoAlt,
        form.logoWidth,
        form.logoHeight,
        form.logoPublicId,
      ),
      ...(form.sortOrder.trim() !== "" ? { sortOrder: Number(form.sortOrder) } : {}),
    };

    const parsed = experienceInputSchema.safeParse(payload);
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
        const res = await createExperienceAction(payload);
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
          message: `Created experience "${res.data.role}" at ${res.data.company}.`,
        });
      } else if (form.id !== undefined) {
        const res = await updateExperienceAction(form.id, payload);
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
          message: `Updated experience "${res.data.role}" at ${res.data.company}.`,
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
      const res = await reorderExperiencesAction(updated.map((item) => item.id));
      if (!res.ok) {
        setItems(previous);
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setFeedback({ type: "success", message: "Experience order updated." });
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
      const res = await deleteExperienceAction(deleteTarget.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        setDeleteTarget(null);
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setFeedback({
        type: "success",
        message: `Deleted experience "${deleteTarget.role}" at ${deleteTarget.company}.`,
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
            Work Experience
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage {items.length} professional experience{" "}
            {items.length === 1 ? "entry" : "entries"} displayed on the public Experience page.
          </p>
        </div>

        <Button type="button" onClick={openCreateModal}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Experience</span>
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
          <Briefcase className="mx-auto h-10 w-10 text-muted-foreground/70" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-foreground">
            No work experience entries published yet
          </h3>
          <p className="mx-auto mt-1.5 max-w-lg text-sm text-muted-foreground">
            While this list is empty, the public Experience page automatically displays the{" "}
            <span className="font-medium text-foreground">Actively Seeking Opportunities</span>{" "}
            overview. Add your first internship, freelance contract, or role whenever ready.
          </p>
          <div className="mt-5">
            <Button type="button" onClick={openCreateModal}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add First Experience</span>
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
                    <h3 className="text-lg font-bold text-foreground">{entry.role}</h3>
                    <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] capitalize text-muted-foreground">
                      {entry.employmentType.replace("-", " ")}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">{entry.company}</span>
                    {entry.location && (
                      <span className="inline-flex items-center gap-1 text-xs">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {entry.location}
                      </span>
                    )}
                    <span className="font-mono text-xs">
                      {entry.startDate} — {formatEndDateLabel(entry.endDate)}
                    </span>
                    {entry.companyUrl && (
                      <a
                        href={entry.companyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                      >
                        <span>Company site</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>

                  {entry.description && (
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {entry.description}
                    </p>
                  )}

                  {entry.technologies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {entry.technologies.map((tech) => (
                        <span
                          key={tech}
                          className="rounded-md border border-border/70 bg-background/50 px-2 py-0.5 text-[11px] text-muted-foreground"
                        >
                          {tech}
                        </span>
                      ))}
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
                    aria-label={`Move ${entry.role} at ${entry.company} up`}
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
                    aria-label={`Move ${entry.role} at ${entry.company} down`}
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
                    aria-label={`Delete ${entry.role} at ${entry.company}`}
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
            aria-labelledby="experience-modal-title"
            className="glass-panel relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-4">
              <h3 id="experience-modal-title" className="text-lg font-bold text-foreground">
                {form.mode === "create"
                  ? "Add Experience Entry"
                  : `Edit Experience: ${form.role}`}
              </h3>
              <button
                type="button"
                onClick={() => setForm(null)}
                disabled={isSaving}
                aria-label="Close experience modal"
                className="rounded-lg p-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="exp-company">Company / Organization *</Label>
                  <Input
                    id="exp-company"
                    value={form.company}
                    onChange={(e) => {
                      const nextCompany = e.target.value;
                      setForm((prev) =>
                        prev
                          ? {
                              ...prev,
                              company: nextCompany,
                              slug: prev.slugLocked
                                ? prev.slug
                                : normalizeSlug(`${nextCompany}-${prev.role}`),
                            }
                          : null,
                      );
                    }}
                    placeholder="e.g. Acme Labs"
                    required
                  />
                  {fieldErrors.company && (
                    <p className="text-xs text-destructive">{fieldErrors.company[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="exp-role">Role / Title *</Label>
                  <Input
                    id="exp-role"
                    value={form.role}
                    onChange={(e) => {
                      const nextRole = e.target.value;
                      setForm((prev) =>
                        prev
                          ? {
                              ...prev,
                              role: nextRole,
                              slug: prev.slugLocked
                                ? prev.slug
                                : normalizeSlug(`${prev.company}-${nextRole}`),
                            }
                          : null,
                      );
                    }}
                    placeholder="e.g. Full-Stack Developer Intern"
                    required
                  />
                  {fieldErrors.role && (
                    <p className="text-xs text-destructive">{fieldErrors.role[0]}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="exp-type">Employment Type *</Label>
                  <select
                    id="exp-type"
                    value={form.employmentType}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev
                          ? { ...prev, employmentType: e.target.value as EmploymentType }
                          : null,
                      )
                    }
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    {EMPLOYMENT_TYPES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="exp-location">Location (optional)</Label>
                  <Input
                    id="exp-location"
                    value={form.location}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, location: e.target.value } : null,
                      )
                    }
                    placeholder="e.g. Dhaka, Bangladesh (Remote)"
                  />
                  {fieldErrors.location && (
                    <p className="text-xs text-destructive">{fieldErrors.location[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="exp-slug">Identifier Slug</Label>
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
                    id="exp-slug"
                    value={form.slug}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev
                          ? { ...prev, slug: e.target.value.toLowerCase(), slugLocked: true }
                          : null,
                      )
                    }
                    placeholder="company-role"
                  />
                  {fieldErrors.slug && (
                    <p className="text-xs text-destructive">{fieldErrors.slug[0]}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="exp-start">Start Date *</Label>
                  <Input
                    id="exp-start"
                    value={form.startDate}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, startDate: e.target.value } : null,
                      )
                    }
                    placeholder="e.g. Jan 2025"
                    required
                  />
                  {fieldErrors.startDate && (
                    <p className="text-xs text-destructive">{fieldErrors.startDate[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="exp-end">End Date *</Label>
                  <Input
                    id="exp-end"
                    value={form.isCurrent ? "Present" : form.endDate}
                    disabled={form.isCurrent}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, endDate: e.target.value } : null,
                      )
                    }
                    placeholder="e.g. Jun 2025"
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
                                endDate: e.target.checked
                                  ? "present"
                                  : prev.endDate.toLowerCase() === "present"
                                    ? ""
                                    : prev.endDate,
                              }
                            : null,
                        )
                      }
                      className="h-3.5 w-3.5 rounded border-border accent-primary"
                    />
                    <span>Currently working here</span>
                  </label>
                  {fieldErrors.endDate && (
                    <p className="text-xs text-destructive">{fieldErrors.endDate[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="exp-order">Display Order</Label>
                  <Input
                    id="exp-order"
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

              <div className="space-y-1.5">
                <Label htmlFor="exp-description">Summary Description (optional)</Label>
                <Textarea
                  id="exp-description"
                  rows={3}
                  value={form.description}
                  onChange={(e) =>
                    setForm((prev) =>
                      prev ? { ...prev, description: e.target.value } : null,
                    )
                  }
                  placeholder="Overview of your team, product scope, and core impact..."
                />
                {fieldErrors.description && (
                  <p className="text-xs text-destructive">{fieldErrors.description[0]}</p>
                )}
              </div>

              <StringListInput
                id="exp-technologies"
                label="Technologies Used"
                items={form.technologies}
                onChange={(next) =>
                  setForm((prev) => (prev ? { ...prev, technologies: next } : null))
                }
                placeholder="Add technology (e.g. Next.js, PostgreSQL)..."
                maxItems={30}
                displayMode="tags"
              />

              <StringListInput
                id="exp-responsibilities"
                label="Key Responsibilities"
                items={form.responsibilities}
                onChange={(next) =>
                  setForm((prev) => (prev ? { ...prev, responsibilities: next } : null))
                }
                placeholder="Add responsibility item..."
                maxItems={30}
                displayMode="rows"
              />

              <StringListInput
                id="exp-achievements"
                label="Measurable Achievements"
                items={form.achievements}
                onChange={(next) =>
                  setForm((prev) => (prev ? { ...prev, achievements: next } : null))
                }
                placeholder="Add measurable achievement..."
                maxItems={30}
                displayMode="rows"
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="exp-url">Company Website URL (optional)</Label>
                  <Input
                    id="exp-url"
                    value={form.companyUrl}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, companyUrl: e.target.value } : null,
                      )
                    }
                    placeholder="https://company.example.com"
                  />
                  {fieldErrors.companyUrl && (
                    <p className="text-xs text-destructive">{fieldErrors.companyUrl[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="exp-logo-src">Company Logo URL or /path</Label>
                  <Input
                    id="exp-logo-src"
                    value={form.logoSrc}
                    onChange={(e) =>
                      setForm((prev) =>
                        prev ? { ...prev, logoSrc: e.target.value } : null,
                      )
                    }
                    placeholder="https://... or /images/company.png"
                  />
                  {fieldErrors.companyLogo && (
                    <p className="text-xs text-destructive">{fieldErrors.companyLogo[0]}</p>
                  )}
                </div>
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
        title="Delete Experience Entry"
        description={
          deleteTarget
            ? `Permanently delete "${deleteTarget.role}" at "${deleteTarget.company}"?`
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
