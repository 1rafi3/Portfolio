"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FolderCode,
  Plus,
  Search,
  Star,
  Trash2,
} from "lucide-react";

import {
  deleteProjectAction,
  toggleProjectFeaturedAction,
  toggleProjectPublishedAction,
} from "@/lib/cms/actions";
import type { IAdminProjectRecord, IProjectListResult } from "@/lib/cms/projects-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";

interface IProjectsManagerProps {
  data: IProjectListResult;
  initialQuery: {
    search: string;
    filter: "all" | "published" | "draft" | "featured";
    sort: "order" | "updated" | "title";
  };
}

function formatUtcDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(iso));
}

function ThumbnailPreview({ item }: { item: IAdminProjectRecord }) {
  const [broken, setBroken] = useState(false);

  if (item.thumbnail?.src && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={item.thumbnail.src}
        alt={item.thumbnail.alt || item.title}
        className="h-12 w-20 shrink-0 rounded-lg border border-border/60 object-cover bg-muted/40"
        onError={() => setBroken(true)}
      />
    );
  }

  return (
    <div className="flex h-12 w-20 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40 text-muted-foreground">
      <FolderCode className="h-5 w-5" aria-hidden="true" />
    </div>
  );
}

export function ProjectsManager({ data, initialQuery }: IProjectsManagerProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [searchValue, setSearchValue] = useState(initialQuery.search);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IAdminProjectRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  function pushQuery(next: {
    q?: string;
    filter?: string;
    sort?: string;
    page?: number;
  }) {
    const params = new URLSearchParams(searchParams.toString());
    if (next.q !== undefined) {
      if (next.q.trim()) params.set("q", next.q.trim());
      else params.delete("q");
    }
    if (next.filter !== undefined) {
      if (next.filter === "all") params.delete("filter");
      else params.set("filter", next.filter);
    }
    if (next.sort !== undefined) {
      if (next.sort === "order") params.delete("sort");
      else params.set("sort", next.sort);
    }
    if (next.page !== undefined) {
      if (next.page <= 1) params.delete("page");
      else params.set("page", String(next.page));
    }
    const qs = params.toString();
    router.push(qs ? `/dashboard/projects?${qs}` : "/dashboard/projects");
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    pushQuery({ q: searchValue, page: 1 });
  }

  function handleTogglePublished(item: IAdminProjectRecord) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleProjectPublishedAction(item.id, !item.published);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setFeedback({ type: "success", message: res.message });
      router.refresh();
    });
  }

  function handleToggleFeatured(item: IAdminProjectRecord) {
    setFeedback(null);
    startTransition(async () => {
      const res = await toggleProjectFeaturedAction(item.id, !item.featured);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
        return;
      }
      setFeedback({ type: "success", message: res.message });
      router.refresh();
    });
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setFeedback(null);
    try {
      const res = await deleteProjectAction(deleteTarget.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.message });
      } else {
        setFeedback({ type: "success", message: res.message });
        setDeleteTarget(null);
        router.refresh();
      }
    } finally {
      setIsDeleting(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(data.filteredTotal / data.pageSize));

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Projects Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Create, edit, publish, feature, and manage portfolio case studies stored in
            PostgreSQL.
          </p>
        </div>

        <Button
          className="shrink-0 rounded-lg font-semibold text-[#030712] light:text-white"
          style={{ backgroundColor: "var(--cyan-accent)" }}
          render={<Link href="/dashboard/projects/new" />}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Project</span>
        </Button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            feedback.type === "error"
              ? "flex items-center gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              : "flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300 light:text-emerald-800"
          }
        >
          {feedback.type === "error" ? (
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Filters + Search + Sort */}
      <div className="glass-panel flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "all", label: `All (${data.counts.all})` },
              { key: "published", label: `Published (${data.counts.published})` },
              { key: "draft", label: `Draft (${data.counts.draft})` },
              { key: "featured", label: `Featured (${data.counts.featured})` },
            ] as const
          ).map((tab) => {
            const active = initialQuery.filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => pushQuery({ filter: tab.key, page: 1 })}
                className={
                  active
                    ? "rounded-lg border border-[color:var(--cyan-accent)]/40 bg-[color:var(--cyan-accent)]/15 px-3 py-1.5 text-xs font-semibold text-[color:var(--cyan-accent)]"
                    : "rounded-lg border border-border/70 bg-muted/30 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2">
            <div className="relative flex-1 max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search by title, slug, category, or technology..."
                className="pl-9"
                aria-label="Search projects"
              />
            </div>
            <Button type="submit" variant="outline" size="default">
              Search
            </Button>
          </form>

          <div className="flex items-center gap-2">
            <label
              htmlFor="projects-sort"
              className="text-xs font-mono uppercase tracking-wider text-muted-foreground"
            >
              Sort:
            </label>
            <select
              id="projects-sort"
              value={initialQuery.sort}
              onChange={(e) => pushQuery({ sort: e.target.value, page: 1 })}
              className="h-10 rounded border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring"
            >
              <option value="order">Display Order</option>
              <option value="updated">Recently Updated</option>
              <option value="title">Title (A–Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {data.items.length === 0 ? (
        <div className="glass-panel rounded-2xl p-12 text-center">
          <FolderCode
            className="mx-auto h-10 w-10 text-muted-foreground/60"
            aria-hidden="true"
          />
          <h2 className="mt-4 text-lg font-semibold text-foreground">No projects matched</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {data.total === 0
              ? "Add your first portfolio project to display it on the public site."
              : "Try clearing the search query or filter criteria."}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            {data.total > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearchValue("");
                  router.push("/dashboard/projects");
                }}
              >
                Reset Filters
              </Button>
            )}
            <Button render={<Link href="/dashboard/projects/new" />}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Create Project</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((item) => (
            <article
              key={item.id}
              className="glass-panel flex flex-col gap-4 rounded-2xl p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="flex min-w-0 items-start gap-4">
                <ThumbnailPreview item={item} />

                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/dashboard/projects/${item.id}`}
                      className="text-base font-bold text-foreground hover:text-[color:var(--cyan-accent)]"
                    >
                      {item.title}
                    </Link>
                    <span className="rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                      /{item.slug}
                    </span>
                    <span className="rounded-md border border-border/60 bg-muted/30 px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                      Order #{item.sortOrder}
                    </span>
                  </div>

                  <p className="line-clamp-1 text-sm text-muted-foreground">
                    {item.shortDescription}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-[color:var(--cyan-accent)]">
                      {item.category}
                    </span>
                    {item.techStack.slice(0, 4).map((tech) => (
                      <span
                        key={tech}
                        className="rounded border border-border/60 bg-muted/30 px-1.5 py-0.5 text-[11px] font-mono text-muted-foreground"
                      >
                        {tech}
                      </span>
                    ))}
                    {item.techStack.length > 4 && (
                      <span className="text-[11px] font-mono text-muted-foreground">
                        +{item.techStack.length - 4}
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      · Updated {formatUtcDate(item.updatedAt)}
                    </span>
                    {item.linkedMediaCount > 0 && (
                      <span className="rounded border border-border/60 px-1.5 py-0.5 text-[11px] font-mono text-muted-foreground">
                        {item.linkedMediaCount} media asset(s)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-3 lg:shrink-0 lg:border-t-0 lg:pt-0">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleTogglePublished(item)}
                  aria-pressed={item.published}
                  className={
                    item.published
                      ? "rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/20 light:text-emerald-800"
                      : "rounded-lg border border-amber-500/35 bg-amber-500/12 px-2.5 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 light:text-amber-800"
                  }
                >
                  {item.published ? "Published" : "Draft"}
                </button>

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleFeatured(item)}
                  aria-pressed={item.featured}
                  aria-label={
                    item.featured
                      ? `Unfeature ${item.title}`
                      : `Feature ${item.title}`
                  }
                  className={
                    item.featured
                      ? "inline-flex items-center gap-1 rounded-lg border border-[color:var(--cyan-accent)]/40 bg-[color:var(--cyan-accent)]/12 px-2.5 py-1.5 text-xs font-semibold text-[color:var(--cyan-accent)]"
                      : "inline-flex items-center gap-1 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                  }
                >
                  <Star className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.featured ? "Featured" : "Standard"}</span>
                </button>

                {item.published && (
                  <Button
                    variant="ghost"
                    size="sm"
                    render={
                      <Link
                        href={`/projects/${item.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      />
                    }
                    aria-label={`View public page for ${item.title}`}
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  render={<Link href={`/dashboard/projects/${item.id}`} />}
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit</span>
                </Button>

                <Button
                  variant="destructive"
                  size="sm"
                  disabled={isPending}
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Delete ${item.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </article>
          ))}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Page {data.page} of {totalPages} ({data.filteredTotal} result(s))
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
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? ""}"?`}
        description={`This permanently removes "${deleteTarget?.title ?? ""}" (/${deleteTarget?.slug ?? ""}) from PostgreSQL and immediately updates the public portfolio.`}
        warning={
          deleteTarget && deleteTarget.linkedMediaCount > 0
            ? `This project has ${deleteTarget.linkedMediaCount} linked media_assets row(s). Deleting the project detaches those DB links safely and leaves external Cloudinary assets untouched.`
            : undefined
        }
        confirmLabel="Delete Project"
        isLoading={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
