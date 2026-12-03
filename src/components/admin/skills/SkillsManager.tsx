"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Layers,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";

import {
  createSkillAction,
  createSkillCategoryAction,
  deleteSkillAction,
  deleteSkillCategoryAction,
  reorderSkillCategoriesAction,
  reorderSkillsInCategoryAction,
  updateSkillAction,
  updateSkillCategoryAction,
} from "@/lib/cms/actions";
import type {
  IAdminSkillCategoryRecord,
  IAdminSkillRecord,
} from "@/lib/cms/skills-service";
import {
  normalizeSlug,
  skillCategoryInputSchema,
  skillInputSchema,
} from "@/lib/cms/validators";
import { TechIcon } from "@/components/shared/TechIcon";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SUPPORTED_TECH_ICON_KEYS = [
  "react",
  "nextjs",
  "tailwindcss",
  "html5",
  "css3",
  "javascript",
  "typescript",
  "nodejs",
  "expressjs",
  "jwt",
  "mongodb",
  "mysql",
  "java",
  "python",
  "c",
  "cplusplus",
  "git",
  "github",
  "vscode",
  "postman",
  "figma",
  "openai",
  "gemini",
  "xampp",
  "netbeans",
  "dsa",
  "cp",
  "oop",
  "dbms",
  "codeforces",
  "leetcode",
  "hackerrank",
  "beecrowd",
] as const;

interface ISkillsManagerProps {
  initialCategories: IAdminSkillCategoryRecord[];
}

interface ICategoryFormState {
  mode: "create" | "edit";
  id?: number;
  name: string;
  slug: string;
  slugLocked: boolean;
  icon: string;
  sortOrder: string;
}

interface ISkillFormState {
  mode: "create" | "edit";
  id?: number;
  categoryId: string;
  name: string;
  icon: string;
  proficiency: string;
  yearsOfExperience: string;
  sortOrder: string;
}

export function SkillsManager({ initialCategories }: ISkillsManagerProps) {
  const router = useRouter();
  const [categories, setCategories] = useState<IAdminSkillCategoryRecord[]>(initialCategories);
  const [searchQuery, setSearchQuery] = useState("");
  const [isReordering, setIsReordering] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [categoryForm, setCategoryForm] = useState<ICategoryFormState | null>(null);
  const [categoryFieldErrors, setCategoryFieldErrors] = useState<Record<string, string[]>>({});
  const [isSavingCategory, setIsSavingCategory] = useState(false);

  const [skillForm, setSkillForm] = useState<ISkillFormState | null>(null);
  const [skillFieldErrors, setSkillFieldErrors] = useState<Record<string, string[]>>({});
  const [isSavingSkill, setIsSavingSkill] = useState(false);

  const [deleteCategoryTarget, setDeleteCategoryTarget] =
    useState<IAdminSkillCategoryRecord | null>(null);
  const [deleteSkillTarget, setDeleteSkillTarget] = useState<{
    categoryName: string;
    skill: IAdminSkillRecord;
  } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setCategories(initialCategories);
  }, [initialCategories]);

  useEffect(() => {
    if (!categoryForm && !skillForm) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSavingCategory && !isSavingSkill) {
        setCategoryForm(null);
        setSkillForm(null);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [categoryForm, skillForm, isSavingCategory, isSavingSkill]);

  const totalSkills = useMemo(
    () => categories.reduce((sum, cat) => sum + cat.skills.length, 0),
    [categories],
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const filteredCategories = useMemo(() => {
    if (!trimmedQuery) return categories;
    return categories
      .map((cat) => {
        const categoryMatches =
          cat.name.toLowerCase().includes(trimmedQuery) ||
          cat.slug.toLowerCase().includes(trimmedQuery);
        if (categoryMatches) return cat;
        const matchingSkills = cat.skills.filter(
          (skill) =>
            skill.name.toLowerCase().includes(trimmedQuery) ||
            (skill.icon ?? "").toLowerCase().includes(trimmedQuery),
        );
        return matchingSkills.length > 0 ? { ...cat, skills: matchingSkills } : null;
      })
      .filter((item): item is IAdminSkillCategoryRecord => item !== null);
  }, [categories, trimmedQuery]);

  function openCreateCategoryModal() {
    setCategoryFieldErrors({});
    setCategoryForm({
      mode: "create",
      name: "",
      slug: "",
      slugLocked: false,
      icon: "",
      sortOrder: "",
    });
  }

  function openEditCategoryModal(cat: IAdminSkillCategoryRecord) {
    setCategoryFieldErrors({});
    setCategoryForm({
      mode: "edit",
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      slugLocked: true,
      icon: cat.icon ?? "",
      sortOrder: String(cat.sortOrder),
    });
  }

  function openCreateSkillModal(defaultCategoryId?: number) {
    const fallbackCategoryId = defaultCategoryId ?? categories[0]?.id;
    if (!fallbackCategoryId) {
      setFeedback({
        type: "error",
        message: "Create a skill category first before adding individual skills.",
      });
      return;
    }
    setSkillFieldErrors({});
    setSkillForm({
      mode: "create",
      categoryId: String(fallbackCategoryId),
      name: "",
      icon: "",
      proficiency: "",
      yearsOfExperience: "",
      sortOrder: "",
    });
  }

  function openEditSkillModal(skill: IAdminSkillRecord) {
    setSkillFieldErrors({});
    setSkillForm({
      mode: "edit",
      id: skill.id,
      categoryId: String(skill.categoryId),
      name: skill.name,
      icon: skill.icon ?? "",
      proficiency: skill.proficiency !== null ? String(skill.proficiency) : "",
      yearsOfExperience:
        skill.yearsOfExperience !== null ? String(skill.yearsOfExperience) : "",
      sortOrder: String(skill.sortOrder),
    });
  }

  async function handleSaveCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!categoryForm || isSavingCategory) return;

    setCategoryFieldErrors({});
    setFeedback(null);

    const trimmedSlug = categoryForm.slug.trim();
    const payload = {
      name: categoryForm.name,
      ...(trimmedSlug ? { slug: trimmedSlug } : {}),
      icon: categoryForm.icon.trim() || null,
      ...(categoryForm.sortOrder.trim() !== ""
        ? { sortOrder: Number(categoryForm.sortOrder) }
        : {}),
    };

    const parsed = skillCategoryInputSchema.safeParse(payload);
    if (!parsed.success) {
      setCategoryFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setIsSavingCategory(true);
    try {
      if (categoryForm.mode === "create") {
        const res = await createSkillCategoryAction(payload);
        if (!res.ok) {
          setCategoryFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setCategories((prev) =>
          [...prev, res.data].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
        );
        setFeedback({
          type: "success",
          message: `Created category "${res.data.name}".`,
        });
      } else if (categoryForm.id !== undefined) {
        const res = await updateSkillCategoryAction(categoryForm.id, payload);
        if (!res.ok) {
          setCategoryFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setCategories((prev) =>
          prev
            .map((cat) => (cat.id === res.data.id ? { ...cat, ...res.data } : cat))
            .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
        );
        setFeedback({
          type: "success",
          message: `Updated category "${res.data.name}".`,
        });
      }

      setCategoryForm(null);
      router.refresh();
    } finally {
      setIsSavingCategory(false);
    }
  }

  async function handleSaveSkill(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!skillForm || isSavingSkill) return;

    setSkillFieldErrors({});
    setFeedback(null);

    const payload = {
      categoryId: Number(skillForm.categoryId),
      name: skillForm.name,
      icon: skillForm.icon.trim() || null,
      proficiency:
        skillForm.proficiency.trim() !== "" ? Number(skillForm.proficiency) : null,
      yearsOfExperience:
        skillForm.yearsOfExperience.trim() !== ""
          ? Number(skillForm.yearsOfExperience)
          : null,
      ...(skillForm.sortOrder.trim() !== ""
        ? { sortOrder: Number(skillForm.sortOrder) }
        : {}),
    };

    const parsed = skillInputSchema.safeParse(payload);
    if (!parsed.success) {
      setSkillFieldErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setIsSavingSkill(true);
    try {
      if (skillForm.mode === "create") {
        const res = await createSkillAction(payload);
        if (!res.ok) {
          setSkillFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setCategories((prev) =>
          prev.map((cat) =>
            cat.id === res.data.categoryId
              ? {
                  ...cat,
                  skills: [...cat.skills, res.data].sort(
                    (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
                  ),
                }
              : cat,
          ),
        );
        setFeedback({
          type: "success",
          message: `Added skill "${res.data.name}".`,
        });
      } else if (skillForm.id !== undefined) {
        const res = await updateSkillAction(skillForm.id, payload);
        if (!res.ok) {
          setSkillFieldErrors(res.fieldErrors ?? {});
          setFeedback({ type: "error", message: res.message });
          return;
        }
        setCategories((prev) =>
          prev.map((cat) => {
            const withoutSkill = cat.skills.filter((s) => s.id !== res.data.id);
            if (cat.id !== res.data.categoryId) {
              return { ...cat, skills: withoutSkill };
            }
            return {
              ...cat,
              skills: [...withoutSkill, res.data].sort(
                (a, b) => a.sortOrder - b.sortOrder || a.id - b.id,
              ),
            };
          }),
        );
        setFeedback({
          type: "success",
          message: `Updated skill "${res.data.name}".`,
        });
      }

      setSkillForm(null);
      router.refresh();
    } finally {
      setIsSavingSkill(false);
    }
  }

  async function handleReorderCategory(index: number, delta: -1 | 1) {
    if (isReordering || trimmedQuery) return;
    const target = index + delta;
    if (target < 0 || target >= categories.length) return;

    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updatedWithSort = reordered.map((cat, idx) => ({ ...cat, sortOrder: idx + 1 }));

    setCategories(updatedWithSort);
    setIsReordering(true);
    setFeedback(null);
    try {
      const res = await reorderSkillCategoriesAction(updatedWithSort.map((c) => c.id));
      if (!res.ok) {
        setCategories(categories);
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setFeedback({ type: "success", message: "Category order updated." });
      router.refresh();
    } finally {
      setIsReordering(false);
    }
  }

  async function handleReorderSkill(
    categoryId: number,
    skillsList: IAdminSkillRecord[],
    index: number,
    delta: -1 | 1,
  ) {
    if (isReordering || trimmedQuery) return;
    const target = index + delta;
    if (target < 0 || target >= skillsList.length) return;

    const reordered = [...skillsList];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updatedSkills = reordered.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));

    const previousCategories = categories;
    setCategories((prev) =>
      prev.map((cat) =>
        cat.id === categoryId ? { ...cat, skills: updatedSkills } : cat,
      ),
    );
    setIsReordering(true);
    setFeedback(null);

    try {
      const res = await reorderSkillsInCategoryAction(
        categoryId,
        updatedSkills.map((s) => s.id),
      );
      if (!res.ok) {
        setCategories(previousCategories);
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setFeedback({ type: "success", message: "Skill order updated." });
      router.refresh();
    } finally {
      setIsReordering(false);
    }
  }

  async function handleConfirmDeleteCategory() {
    if (!deleteCategoryTarget || isDeleting) return;
    setIsDeleting(true);
    setFeedback(null);
    try {
      const res = await deleteSkillCategoryAction(deleteCategoryTarget.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        setDeleteCategoryTarget(null);
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== deleteCategoryTarget.id));
      setFeedback({
        type: "success",
        message: `Deleted category "${deleteCategoryTarget.name}".`,
      });
      setDeleteCategoryTarget(null);
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleConfirmDeleteSkill() {
    if (!deleteSkillTarget || isDeleting) return;
    setIsDeleting(true);
    setFeedback(null);
    try {
      const res = await deleteSkillAction(deleteSkillTarget.skill.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        setDeleteSkillTarget(null);
        return;
      }
      setCategories((prev) =>
        prev.map((cat) =>
          cat.id === deleteSkillTarget.skill.categoryId
            ? {
                ...cat,
                skills: cat.skills.filter((s) => s.id !== deleteSkillTarget.skill.id),
              }
            : cat,
        ),
      );
      setFeedback({
        type: "success",
        message: `Removed skill "${deleteSkillTarget.skill.name}".`,
      });
      setDeleteSkillTarget(null);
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
            Skills &amp; Categories
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage {categories.length} skill {categories.length === 1 ? "category" : "categories"}{" "}
            and {totalSkills} total {totalSkills === 1 ? "skill" : "skills"} displayed on the
            public Skills and Home pages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="button" variant="outline" onClick={openCreateCategoryModal}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Category</span>
          </Button>
          <Button
            type="button"
            onClick={() => openCreateSkillModal()}
            disabled={categories.length === 0}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Skill</span>
          </Button>
        </div>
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

      <div className="glass-panel rounded-2xl border border-border p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Filter categories or skills"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter categories or skill names..."
              className="pl-9"
            />
          </div>
          {trimmedQuery && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSearchQuery("")}
            >
              Clear filter (enables reordering)
            </Button>
          )}
        </div>
      </div>

      {filteredCategories.length === 0 ? (
        <div className="glass-panel rounded-2xl border border-border px-6 py-14 text-center">
          <Layers className="mx-auto h-10 w-10 text-muted-foreground/70" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-foreground">
            {categories.length === 0
              ? "No skill categories created yet"
              : "No categories or skills match your filter"}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {categories.length === 0
              ? "Start by creating a category like Frontend, Backend, or Tools."
              : "Try another search query or clear the current filter."}
          </p>
          {categories.length === 0 && (
            <div className="mt-5">
              <Button type="button" onClick={openCreateCategoryModal}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create First Category</span>
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredCategories.map((category, catIndex) => {
            const actualCategoryIndex = categories.findIndex((c) => c.id === category.id);
            const canMoveCatUp = !trimmedQuery && actualCategoryIndex > 0;
            const canMoveCatDown =
              !trimmedQuery &&
              actualCategoryIndex >= 0 &&
              actualCategoryIndex < categories.length - 1;

            return (
              <section
                key={category.id}
                className="glass-panel rounded-2xl border border-border overflow-hidden"
                aria-labelledby={`category-heading-${category.id}`}
              >
                <div className="flex flex-col gap-3 border-b border-border/70 bg-muted/20 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/25 bg-primary/10 text-primary">
                      <TechIcon
                        name={category.icon || category.slug || category.name}
                        className="h-5 w-5"
                      />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          id={`category-heading-${category.id}`}
                          className="text-base font-bold text-foreground"
                        >
                          {category.name}
                        </h3>
                        <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                          {category.slug}
                        </span>
                        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground">
                          {category.skills.length}{" "}
                          {category.skills.length === 1 ? "skill" : "skills"}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          Order #{catIndex + 1}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={!canMoveCatUp || isReordering}
                      onClick={() => handleReorderCategory(actualCategoryIndex, -1)}
                      aria-label={`Move category ${category.name} up`}
                      title="Move category up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      disabled={!canMoveCatDown || isReordering}
                      onClick={() => handleReorderCategory(actualCategoryIndex, 1)}
                      aria-label={`Move category ${category.name} down`}
                      title="Move category down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openCreateSkillModal(category.id)}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Skill</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => openEditCategoryModal(category)}
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={() => setDeleteCategoryTarget(category)}
                      aria-label={`Delete category ${category.name}`}
                      className="border-destructive/30 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {category.skills.length === 0 ? (
                  <div className="px-5 py-6 text-sm text-muted-foreground">
                    No skills in this category yet.{" "}
                    <button
                      type="button"
                      onClick={() => openCreateSkillModal(category.id)}
                      className="font-medium text-primary hover:underline"
                    >
                      Add one now
                    </button>
                    .
                  </div>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {category.skills.map((skill, skillIdx) => (
                      <li
                        key={skill.id}
                        className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background/50">
                            <TechIcon
                              name={skill.icon || skill.name}
                              className="h-4.5 w-4.5"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-foreground">
                                {skill.name}
                              </span>
                              {skill.icon && (
                                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                                  icon: {skill.icon}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                              {skill.proficiency !== null && (
                                <span className="inline-flex items-center gap-2">
                                  <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                                    <span
                                      className="block h-full rounded-full bg-primary"
                                      style={{ width: `${skill.proficiency}%` }}
                                    />
                                  </span>
                                  <span>{skill.proficiency}% proficiency</span>
                                </span>
                              )}
                              {skill.yearsOfExperience !== null && (
                                <span>
                                  {skill.yearsOfExperience}{" "}
                                  {skill.yearsOfExperience === 1 ? "year" : "years"} exp
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            disabled={!!trimmedQuery || skillIdx === 0 || isReordering}
                            onClick={() =>
                              handleReorderSkill(category.id, category.skills, skillIdx, -1)
                            }
                            aria-label={`Move ${skill.name} up`}
                            title="Move up"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            disabled={
                              !!trimmedQuery ||
                              skillIdx === category.skills.length - 1 ||
                              isReordering
                            }
                            onClick={() =>
                              handleReorderSkill(category.id, category.skills, skillIdx, 1)
                            }
                            aria-label={`Move ${skill.name} down`}
                            title="Move down"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openEditSkillModal(skill)}
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon-sm"
                            onClick={() =>
                              setDeleteSkillTarget({
                                categoryName: category.name,
                                skill,
                              })
                            }
                            aria-label={`Delete skill ${skill.name}`}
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
      )}

      {/* Category Create/Edit Modal */}
      {categoryForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => {
              if (!isSavingCategory) setCategoryForm(null);
            }}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-modal-title"
            className="glass-panel relative z-10 w-full max-w-lg rounded-2xl border border-border p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-4">
              <h3 id="category-modal-title" className="text-lg font-bold text-foreground">
                {categoryForm.mode === "create"
                  ? "New Skill Category"
                  : `Edit Category: ${categoryForm.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setCategoryForm(null)}
                disabled={isSavingCategory}
                aria-label="Close category modal"
                className="rounded-lg p-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="cat-name">Category Name *</Label>
                <Input
                  id="cat-name"
                  value={categoryForm.name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setCategoryForm((prev) =>
                      prev
                        ? {
                            ...prev,
                            name: nextName,
                            slug: prev.slugLocked ? prev.slug : normalizeSlug(nextName),
                          }
                        : null,
                    );
                  }}
                  placeholder="e.g. Frontend Development"
                  required
                />
                {categoryFieldErrors.name && (
                  <p className="text-xs text-destructive">{categoryFieldErrors.name[0]}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="cat-slug">URL Slug</Label>
                  <button
                    type="button"
                    onClick={() =>
                      setCategoryForm((prev) =>
                        prev ? { ...prev, slugLocked: !prev.slugLocked } : null,
                      )
                    }
                    className="text-xs text-primary hover:underline"
                  >
                    {categoryForm.slugLocked ? "Unlock auto-sync" : "Lock slug"}
                  </button>
                </div>
                <Input
                  id="cat-slug"
                  value={categoryForm.slug}
                  onChange={(e) =>
                    setCategoryForm((prev) =>
                      prev
                        ? { ...prev, slug: e.target.value.toLowerCase(), slugLocked: true }
                        : null,
                    )
                  }
                  placeholder="frontend-development (auto-derived if empty)"
                />
                {categoryFieldErrors.slug && (
                  <p className="text-xs text-destructive">{categoryFieldErrors.slug[0]}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cat-icon">Icon Key (optional)</Label>
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background/50">
                      <TechIcon
                        name={categoryForm.icon || categoryForm.slug || categoryForm.name}
                        className="h-4.5 w-4.5"
                      />
                    </div>
                    <Input
                      id="cat-icon"
                      list="supported-tech-icons"
                      value={categoryForm.icon}
                      onChange={(e) =>
                        setCategoryForm((prev) =>
                          prev ? { ...prev, icon: e.target.value } : null,
                        )
                      }
                      placeholder="e.g. react, code, server"
                    />
                  </div>
                  {categoryFieldErrors.icon && (
                    <p className="text-xs text-destructive">{categoryFieldErrors.icon[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cat-order">Display Order (optional)</Label>
                  <Input
                    id="cat-order"
                    type="number"
                    min={0}
                    max={9999}
                    value={categoryForm.sortOrder}
                    onChange={(e) =>
                      setCategoryForm((prev) =>
                        prev ? { ...prev, sortOrder: e.target.value } : null,
                      )
                    }
                    placeholder="Auto"
                  />
                  {categoryFieldErrors.sortOrder && (
                    <p className="text-xs text-destructive">
                      {categoryFieldErrors.sortOrder[0]}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-border/60 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCategoryForm(null)}
                  disabled={isSavingCategory}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSavingCategory}>
                  {isSavingCategory && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {categoryForm.mode === "create" ? "Create Category" : "Save Category"}
                  </span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Skill Create/Edit Modal */}
      {skillForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => {
              if (!isSavingSkill) setSkillForm(null);
            }}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="skill-modal-title"
            className="glass-panel relative z-10 w-full max-w-lg rounded-2xl border border-border p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border/60 pb-4">
              <h3 id="skill-modal-title" className="text-lg font-bold text-foreground">
                {skillForm.mode === "create"
                  ? "Add Skill"
                  : `Edit Skill: ${skillForm.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setSkillForm(null)}
                disabled={isSavingSkill}
                aria-label="Close skill modal"
                className="rounded-lg p-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveSkill} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="skill-category">Category *</Label>
                <select
                  id="skill-category"
                  value={skillForm.categoryId}
                  onChange={(e) =>
                    setSkillForm((prev) =>
                      prev ? { ...prev, categoryId: e.target.value } : null,
                    )
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  required
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {skillFieldErrors.categoryId && (
                  <p className="text-xs text-destructive">
                    {skillFieldErrors.categoryId[0]}
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="skill-name">Skill Name *</Label>
                  <Input
                    id="skill-name"
                    value={skillForm.name}
                    onChange={(e) =>
                      setSkillForm((prev) =>
                        prev ? { ...prev, name: e.target.value } : null,
                      )
                    }
                    placeholder="e.g. TypeScript"
                    required
                  />
                  {skillFieldErrors.name && (
                    <p className="text-xs text-destructive">{skillFieldErrors.name[0]}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="skill-icon">Icon Key (optional)</Label>
                  <div className="flex items-center gap-2">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background/50"
                      title="Live icon preview"
                    >
                      <TechIcon
                        name={skillForm.icon || skillForm.name}
                        className="h-4.5 w-4.5"
                      />
                    </div>
                    <Input
                      id="skill-icon"
                      list="supported-tech-icons"
                      value={skillForm.icon}
                      onChange={(e) =>
                        setSkillForm((prev) =>
                          prev ? { ...prev, icon: e.target.value } : null,
                        )
                      }
                      placeholder="e.g. typescript, nextjs"
                    />
                  </div>
                  {skillFieldErrors.icon && (
                    <p className="text-xs text-destructive">{skillFieldErrors.icon[0]}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="skill-proficiency">Proficiency (%)</Label>
                  <Input
                    id="skill-proficiency"
                    type="number"
                    min={0}
                    max={100}
                    value={skillForm.proficiency}
                    onChange={(e) =>
                      setSkillForm((prev) =>
                        prev ? { ...prev, proficiency: e.target.value } : null,
                      )
                    }
                    placeholder="0-100"
                  />
                  {skillFieldErrors.proficiency && (
                    <p className="text-xs text-destructive">
                      {skillFieldErrors.proficiency[0]}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="skill-years">Years Exp</Label>
                  <Input
                    id="skill-years"
                    type="number"
                    min={0}
                    max={50}
                    value={skillForm.yearsOfExperience}
                    onChange={(e) =>
                      setSkillForm((prev) =>
                        prev ? { ...prev, yearsOfExperience: e.target.value } : null,
                      )
                    }
                    placeholder="Optional"
                  />
                  {skillFieldErrors.yearsOfExperience && (
                    <p className="text-xs text-destructive">
                      {skillFieldErrors.yearsOfExperience[0]}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="skill-order">Display Order</Label>
                  <Input
                    id="skill-order"
                    type="number"
                    min={0}
                    max={9999}
                    value={skillForm.sortOrder}
                    onChange={(e) =>
                      setSkillForm((prev) =>
                        prev ? { ...prev, sortOrder: e.target.value } : null,
                      )
                    }
                    placeholder="Auto"
                  />
                  {skillFieldErrors.sortOrder && (
                    <p className="text-xs text-destructive">
                      {skillFieldErrors.sortOrder[0]}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-border/60 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSkillForm(null)}
                  disabled={isSavingSkill}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isSavingSkill}>
                  {isSavingSkill && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>{skillForm.mode === "create" ? "Add Skill" : "Save Skill"}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <datalist id="supported-tech-icons">
        {SUPPORTED_TECH_ICON_KEYS.map((key) => (
          <option key={key} value={key} />
        ))}
      </datalist>

      <ConfirmDialog
        open={deleteCategoryTarget !== null}
        title="Delete Skill Category"
        description={
          deleteCategoryTarget
            ? `Delete category "${deleteCategoryTarget.name}" (${deleteCategoryTarget.slug})?`
            : ""
        }
        warning={
          deleteCategoryTarget && deleteCategoryTarget.skills.length > 0
            ? `Blocked: This category currently contains ${deleteCategoryTarget.skills.length} skill(s). Move or delete those skills first to keep referential integrity.`
            : undefined
        }
        confirmLabel="Delete Category"
        confirmDisabled={
          deleteCategoryTarget !== null && deleteCategoryTarget.skills.length > 0
        }
        isLoading={isDeleting}
        onConfirm={handleConfirmDeleteCategory}
        onCancel={() => setDeleteCategoryTarget(null)}
      />

      <ConfirmDialog
        open={deleteSkillTarget !== null}
        title="Delete Skill"
        description={
          deleteSkillTarget
            ? `Remove "${deleteSkillTarget.skill.name}" from category "${deleteSkillTarget.categoryName}"?`
            : ""
        }
        confirmLabel="Delete Skill"
        isLoading={isDeleting}
        onConfirm={handleConfirmDeleteSkill}
        onCancel={() => setDeleteSkillTarget(null)}
      />
    </div>
  );
}
