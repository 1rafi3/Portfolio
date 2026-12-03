"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";

import type { IHeroTechBadgeJson, IMediaAssetJson } from "@/db/schema";
import { updateProfileAboutAction } from "@/lib/cms/actions";
import type { IAdminMediaAssetRecord } from "@/lib/cms/media-service";
import type { IAdminProfileAboutData } from "@/lib/cms/profile-about-service";
import { profileAboutInputSchema } from "@/lib/cms/validators";
import type { IHobby } from "@/types/about";
import type { Availability, ICTAButton, Status } from "@/types/hero";
import { MediaPickerDialog } from "@/components/admin/media/MediaPickerDialog";
import { StringListInput } from "@/components/admin/StringListInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface IProfileAboutEditorProps {
  initialData: IAdminProfileAboutData;
  mediaLibraryAssets: IAdminMediaAssetRecord[];
  cloudinaryConfigured: boolean;
}

export function ProfileAboutEditor({
  initialData,
  mediaLibraryAssets,
  cloudinaryConfigured,
}: IProfileAboutEditorProps) {
  const router = useRouter();
  const [libraryAssets, setLibraryAssets] =
    useState<IAdminMediaAssetRecord[]>(mediaLibraryAssets);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Profile fields
  const [heroName, setHeroName] = useState(initialData.profile.heroName);
  const [professionalTitle, setProfessionalTitle] = useState(
    initialData.profile.professionalTitle,
  );
  const [brandName, setBrandName] = useState(initialData.profile.brandName);
  const [brandShortName, setBrandShortName] = useState(
    initialData.profile.brandShortName,
  );
  const [brandInitial, setBrandInitial] = useState(initialData.profile.brandInitial);
  const [brandTagline, setBrandTagline] = useState(initialData.profile.brandTagline);
  const [shortIntroduction, setShortIntroduction] = useState(
    initialData.profile.shortIntroduction,
  );
  const [professionalSummary, setProfessionalSummary] = useState(
    initialData.profile.professionalSummary,
  );
  const [status, setStatus] = useState<Status>(initialData.profile.status);
  const [availability, setAvailability] = useState<Availability>(
    initialData.profile.availability,
  );
  const [statusBadgeText, setStatusBadgeText] = useState(
    initialData.profile.statusBadgeText,
  );

  // Photo metadata
  const [photoSrc, setPhotoSrc] = useState(
    initialData.profile.professionalPhoto?.src ?? "",
  );
  const [photoAlt, setPhotoAlt] = useState(
    initialData.profile.professionalPhoto?.alt ?? "",
  );
  const [photoWidth, setPhotoWidth] = useState(
    initialData.profile.professionalPhoto
      ? String(initialData.profile.professionalPhoto.width)
      : "400",
  );
  const [photoHeight, setPhotoHeight] = useState(
    initialData.profile.professionalPhoto
      ? String(initialData.profile.professionalPhoto.height)
      : "400",
  );
  const [photoPublicId, setPhotoPublicId] = useState(
    initialData.profile.professionalPhoto?.publicId ?? "",
  );

  const [heroTechBadges, setHeroTechBadges] = useState<IHeroTechBadgeJson[]>(
    initialData.profile.heroTechBadges,
  );
  const [ctaButtons, setCtaButtons] = useState<ICTAButton[]>(
    initialData.profile.ctaButtons,
  );

  // Contact summary & footer display
  const [contactEmail, setContactEmail] = useState(initialData.profile.contactEmail);
  const [contactLocation, setContactLocation] = useState(
    initialData.profile.contactLocation,
  );
  const [contactResponseTime, setContactResponseTime] = useState(
    initialData.profile.contactResponseTime,
  );
  const [contactFormEnabled, setContactFormEnabled] = useState(
    initialData.profile.contactFormEnabled,
  );
  const [footerCopyright, setFooterCopyright] = useState(
    initialData.profile.footerCopyright,
  );
  const [footerStatusLabel, setFooterStatusLabel] = useState(
    initialData.profile.footerStatusLabel,
  );
  const [footerShowSocialLinks, setFooterShowSocialLinks] = useState(
    initialData.profile.footerShowSocialLinks,
  );
  const [footerShowNavigation, setFooterShowNavigation] = useState(
    initialData.profile.footerShowNavigation,
  );

  // About narrative fields
  const [biography, setBiography] = useState<string[]>(initialData.about.biography);
  const [programmingJourney, setProgrammingJourney] = useState<string[]>(
    initialData.about.programmingJourney,
  );
  const [careerGoals, setCareerGoals] = useState<string[]>(initialData.about.careerGoals);
  const [interests, setInterests] = useState<string[]>(initialData.about.interests);
  const [personality, setPersonality] = useState<string[]>(initialData.about.personality);
  const [coreValues, setCoreValues] = useState<string[]>(initialData.about.coreValues);
  const [funFacts, setFunFacts] = useState<string[]>(initialData.about.funFacts);
  const [hobbies, setHobbies] = useState<IHobby[]>(initialData.about.hobbies);
  const [youtubeVideoUrl, setYoutubeVideoUrl] = useState(
    initialData.about.youtubeVideoUrl ?? "",
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  function err(key: string): string | undefined {
    return fieldErrors[key]?.[0];
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setFieldErrors({});
    setFeedback(null);

    const professionalPhoto: IMediaAssetJson | null = photoSrc.trim()
      ? {
          src: photoSrc.trim(),
          alt: photoAlt.trim(),
          width: Number(photoWidth) || 400,
          height: Number(photoHeight) || 400,
          ...(photoPublicId.trim() ? { publicId: photoPublicId.trim() } : {}),
        }
      : null;

    const payload = {
      profile: {
        brandName,
        brandShortName,
        brandInitial,
        brandTagline,
        heroName,
        professionalTitle,
        shortIntroduction,
        professionalSummary,
        status,
        availability,
        statusBadgeText,
        professionalPhoto,
        ctaButtons,
        heroTechBadges,
        contactEmail,
        contactLocation,
        contactResponseTime,
        contactFormEnabled,
        footerCopyright,
        footerShowSocialLinks,
        footerShowNavigation,
        footerStatusLabel,
      },
      about: {
        biography,
        programmingJourney,
        careerGoals,
        interests,
        hobbies,
        personality,
        coreValues,
        funFacts,
        youtubeVideoUrl,
      },
    };

    const clientCheck = profileAboutInputSchema.safeParse(payload);
    if (!clientCheck.success) {
      setFeedback({
        type: "error",
        message:
          clientCheck.error.issues[0]?.message ||
          "Please review highlighted Profile & About fields.",
      });
      return;
    }

    setIsSaving(true);
    try {
      const res = await updateProfileAboutAction(payload);
      if (!res.ok) {
        setFieldErrors(res.fieldErrors ?? {});
        setFeedback({ type: "error", message: res.message });
        return;
      }

      setFeedback({ type: "success", message: res.message });
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Profile &amp; About Content
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your public hero identity, status badge, profile photo, contact details,
          and biography sections rendered across <code>/</code>, <code>/about</code>, and{" "}
          <code>/contact</code>. SEO &amp; OpenGraph settings remain cleanly preserved.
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

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Identity & Brand */}
        <section className="glass-panel rounded-2xl border border-border p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-foreground">Identity &amp; Hero</h3>
            <p className="text-xs text-muted-foreground">
              Displayed in the site header, hero section, and interactive badge.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prof-hero-name">Full Display Name *</Label>
              <Input
                id="prof-hero-name"
                value={heroName}
                onChange={(e) => setHeroName(e.target.value)}
                required
              />
              {err("profile.heroName") && (
                <p className="text-xs text-destructive">{err("profile.heroName")}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-title">Professional Title *</Label>
              <Input
                id="prof-title"
                value={professionalTitle}
                onChange={(e) => setProfessionalTitle(e.target.value)}
                required
              />
              {err("profile.professionalTitle") && (
                <p className="text-xs text-destructive">
                  {err("profile.professionalTitle")}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="prof-brand-name">Brand Full Name *</Label>
              <Input
                id="prof-brand-name"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-brand-short">Header Brand Name *</Label>
              <Input
                id="prof-brand-short"
                value={brandShortName}
                onChange={(e) => setBrandShortName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-brand-initial">Monogram Initial *</Label>
              <Input
                id="prof-brand-initial"
                value={brandInitial}
                onChange={(e) => setBrandInitial(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prof-short-intro">Short Introduction *</Label>
            <Input
              id="prof-short-intro"
              value={shortIntroduction}
              onChange={(e) => setShortIntroduction(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prof-summary">Hero Summary Paragraph</Label>
            <Textarea
              id="prof-summary"
              rows={3}
              value={professionalSummary}
              onChange={(e) => setProfessionalSummary(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prof-tagline">Footer Brand Tagline *</Label>
            <Textarea
              id="prof-tagline"
              rows={2}
              value={brandTagline}
              onChange={(e) => setBrandTagline(e.target.value)}
              required
            />
          </div>
        </section>

        {/* Availability & Photo */}
        <section className="glass-panel rounded-2xl border border-border p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-foreground">
                Availability &amp; Profile Photo
              </h3>
              <p className="text-xs text-muted-foreground">
                Controls badge availability status and portrait shown in header &amp; ID badge.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPickerOpen(true)}
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Choose Portrait from Media Library</span>
            </Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="prof-status">Work Status</Label>
              <select
                id="prof-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as Status)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="open">Open to Roles / Projects</option>
                <option value="employed">Employed</option>
                <option value="freelance">Freelance</option>
                <option value="unavailable">Unavailable</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-availability">Availability Notice</Label>
              <select
                id="prof-availability"
                value={availability}
                onChange={(e) => setAvailability(e.target.value as Availability)}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="immediate">Immediate</option>
                <option value="two-weeks">2 Weeks Notice</option>
                <option value="one-month">1 Month Notice</option>
                <option value="not-available">Not Available</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-status-badge">Hero Status Pill Text *</Label>
              <Input
                id="prof-status-badge"
                value={statusBadgeText}
                onChange={(e) => setStatusBadgeText(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-xl border border-border/70 bg-muted/20 p-4 sm:flex-row sm:items-start">
            {photoSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoSrc}
                alt={photoAlt || heroName}
                className="h-20 w-20 shrink-0 rounded-xl border border-border object-cover bg-background"
              />
            )}
            <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="prof-photo-src">Portrait Image URL / Path</Label>
                <Input
                  id="prof-photo-src"
                  value={photoSrc}
                  onChange={(e) => setPhotoSrc(e.target.value)}
                  placeholder="https://res.cloudinary.com/... or /images/avatar.webp"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prof-photo-alt">Alt Text</Label>
                <Input
                  id="prof-photo-alt"
                  value={photoAlt}
                  onChange={(e) => setPhotoAlt(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="prof-photo-w">Width</Label>
                  <Input
                    id="prof-photo-w"
                    type="number"
                    min={0}
                    value={photoWidth}
                    onChange={(e) => setPhotoWidth(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="prof-photo-h">Height</Label>
                  <Input
                    id="prof-photo-h"
                    type="number"
                    min={0}
                    value={photoHeight}
                    onChange={(e) => setPhotoHeight(e.target.value)}
                  />
                </div>
              </div>
              {photoPublicId && (
                <p className="sm:col-span-4 font-mono text-[11px] text-muted-foreground">
                  Linked Cloudinary ID: {photoPublicId}
                </p>
              )}
            </div>
          </div>

          {/* Hero Tech Badges */}
          <div className="space-y-2.5 border-t border-border/60 pt-4">
            <div className="flex items-center justify-between">
              <Label>Hero Tech Stack Pills ({heroTechBadges.length}/16)</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={heroTechBadges.length >= 16}
                onClick={() =>
                  setHeroTechBadges((prev) => [...prev, { label: "", short: "" }])
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Badge</span>
              </Button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {heroTechBadges.map((badge, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded-xl border border-border/60 bg-muted/15 p-2.5"
                >
                  <Input
                    aria-label={`Tech badge label ${idx + 1}`}
                    value={badge.label}
                    onChange={(e) =>
                      setHeroTechBadges((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="TypeScript"
                  />
                  <Input
                    aria-label={`Tech badge short key ${idx + 1}`}
                    value={badge.short}
                    onChange={(e) =>
                      setHeroTechBadges((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, short: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="TS"
                    className="w-20"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() =>
                      setHeroTechBadges((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove tech badge ${idx + 1}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          </div>

          {/* Stored CTA Buttons */}
          <div className="space-y-2.5 border-t border-border/60 pt-4">
            <div className="flex items-center justify-between">
              <Label>Stored Profile CTA Links ({ctaButtons.length}/6)</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={ctaButtons.length >= 6}
                onClick={() =>
                  setCtaButtons((prev) => [
                    ...prev,
                    { label: "", href: "/", variant: "outline" },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add CTA</span>
              </Button>
            </div>
            <div className="space-y-2">
              {ctaButtons.map((btn, idx) => (
                <div
                  key={idx}
                  className="grid items-center gap-2 rounded-xl border border-border/60 bg-muted/15 p-2.5 sm:grid-cols-12"
                >
                  <Input
                    aria-label={`CTA label ${idx + 1}`}
                    value={btn.label}
                    onChange={(e) =>
                      setCtaButtons((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="Label"
                    className="sm:col-span-4"
                  />
                  <Input
                    aria-label={`CTA href ${idx + 1}`}
                    value={btn.href}
                    onChange={(e) =>
                      setCtaButtons((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, href: e.target.value } : item,
                        ),
                      )
                    }
                    placeholder="/projects or https://..."
                    className="sm:col-span-4"
                  />
                  <select
                    aria-label={`CTA variant ${idx + 1}`}
                    value={btn.variant}
                    onChange={(e) =>
                      setCtaButtons((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                variant: e.target.value as ICTAButton["variant"],
                              }
                            : item,
                        ),
                      )
                    }
                    className="h-9 rounded-lg border border-input bg-background px-2 text-xs text-foreground sm:col-span-3"
                  >
                    <option value="primary">Primary</option>
                    <option value="secondary">Secondary</option>
                    <option value="outline">Outline</option>
                  </select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() =>
                      setCtaButtons((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label={`Remove CTA ${idx + 1}`}
                    className="sm:col-span-1"
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Contact Info & Footer Settings */}
        <section className="glass-panel rounded-2xl border border-border p-6 space-y-5">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Public Contact Info &amp; Footer Display
            </h3>
            <p className="text-xs text-muted-foreground">
              Displayed on the Contact page and global site footer.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="prof-email">Contact Email *</Label>
              <Input
                id="prof-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-location">Location</Label>
              <Input
                id="prof-location"
                value={contactLocation}
                onChange={(e) => setContactLocation(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-response">Typical Response Time</Label>
              <Input
                id="prof-response"
                value={contactResponseTime}
                onChange={(e) => setContactResponseTime(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="prof-footer-copy">Footer Copyright Notice *</Label>
              <Input
                id="prof-footer-copy"
                value={footerCopyright}
                onChange={(e) => setFooterCopyright(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-footer-status">Footer Status Label *</Label>
              <Input
                id="prof-footer-status"
                value={footerStatusLabel}
                onChange={(e) => setFooterStatusLabel(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1 text-sm text-foreground">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={contactFormEnabled}
                onChange={(e) => setContactFormEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Enable public Contact form</span>
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={footerShowSocialLinks}
                onChange={(e) => setFooterShowSocialLinks(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Show social links in Footer</span>
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={footerShowNavigation}
                onChange={(e) => setFooterShowNavigation(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span>Show sitemap links in Footer</span>
            </label>
          </div>
        </section>

        {/* About Narrative */}
        <section className="glass-panel rounded-2xl border border-border p-6 space-y-6">
          <div>
            <h3 className="text-base font-bold text-foreground">About Page Narrative</h3>
            <p className="text-xs text-muted-foreground">
              Directly populates sections rendered on <code>/about</code>.
            </p>
          </div>

          <StringListInput
            id="about-biography"
            label="Biography Paragraphs (at least 1 required)"
            items={biography}
            onChange={setBiography}
            placeholder="Write a biography paragraph..."
            maxItems={15}
            displayMode="rows"
          />

          <div className="space-y-1.5">
            <Label htmlFor="about-youtube-video-url">
              YouTube Introduction Video URL (optional)
            </Label>
            <Input
              id="about-youtube-video-url"
              type="url"
              value={youtubeVideoUrl}
              onChange={(event) => setYoutubeVideoUrl(event.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              aria-invalid={Boolean(err("about.youtubeVideoUrl"))}
            />
            <p className="text-xs text-muted-foreground">
              Watch, youtu.be, and YouTube embed links are accepted and normalized.
            </p>
            {err("about.youtubeVideoUrl") && (
              <p className="text-xs text-destructive">
                {err("about.youtubeVideoUrl")}
              </p>
            )}
          </div>

          <StringListInput
            id="about-journey"
            label="Programming Journey Steps"
            items={programmingJourney}
            onChange={setProgrammingJourney}
            placeholder="Add a milestone in your coding journey..."
            maxItems={20}
            displayMode="rows"
          />

          <StringListInput
            id="about-goals"
            label="Career Goals"
            items={careerGoals}
            onChange={setCareerGoals}
            placeholder="Add a career objective..."
            maxItems={20}
            displayMode="rows"
          />

          <StringListInput
            id="about-interests"
            label="Interests & Focus Areas"
            items={interests}
            onChange={setInterests}
            placeholder="Add focus area (e.g. Web Development, AI)..."
            maxItems={30}
            displayMode="tags"
          />

          <StringListInput
            id="about-personality"
            label="Personality & Approach"
            items={personality}
            onChange={setPersonality}
            placeholder="Add working style trait..."
            maxItems={20}
            displayMode="rows"
          />

          <div className="grid gap-6 sm:grid-cols-2">
            <StringListInput
              id="about-values"
              label="Core Values (optional metadata)"
              items={coreValues}
              onChange={setCoreValues}
              placeholder="Add value..."
              maxItems={20}
              displayMode="rows"
            />
            <StringListInput
              id="about-facts"
              label="Fun Facts (optional metadata)"
              items={funFacts}
              onChange={setFunFacts}
              placeholder="Add fun fact..."
              maxItems={20}
              displayMode="rows"
            />
          </div>

          <div className="space-y-2.5 border-t border-border/60 pt-4">
            <div className="flex items-center justify-between">
              <Label>Hobbies ({hobbies.length}/20)</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={hobbies.length >= 20}
                onClick={() => setHobbies((prev) => [...prev, { name: "" }])}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Hobby</span>
              </Button>
            </div>
            {hobbies.map((hobby, idx) => (
              <div
                key={idx}
                className="grid items-center gap-2 rounded-xl border border-border/60 bg-muted/15 p-2.5 sm:grid-cols-12"
              >
                <Input
                  aria-label={`Hobby name ${idx + 1}`}
                  value={hobby.name}
                  onChange={(e) =>
                    setHobbies((prev) =>
                      prev.map((h, i) => (i === idx ? { ...h, name: e.target.value } : h)),
                    )
                  }
                  placeholder="Hobby name"
                  className="sm:col-span-4"
                />
                <Input
                  aria-label={`Hobby description ${idx + 1}`}
                  value={hobby.description ?? ""}
                  onChange={(e) =>
                    setHobbies((prev) =>
                      prev.map((h, i) =>
                        i === idx ? { ...h, description: e.target.value } : h,
                      ),
                    )
                  }
                  placeholder="Optional short note"
                  className="sm:col-span-7"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setHobbies((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove hobby ${idx + 1}`}
                  className="sm:col-span-1"
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </div>
        </section>

        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={isSaving}
            className="rounded-lg font-semibold text-[#030712] light:text-white"
            style={{ backgroundColor: "var(--cyan-accent)" }}
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isSaving ? "Saving..." : "Save Profile & About"}</span>
          </Button>
        </div>
      </form>

      <MediaPickerDialog
        open={pickerOpen}
        title="Select Profile Portrait from Media Library"
        resourceType="image"
        assets={libraryAssets}
        cloudinaryConfigured={cloudinaryConfigured}
        defaultEntityType="profile"
        defaultEntitySlug="avatar"
        onAssetUploaded={(asset) => setLibraryAssets((prev) => [asset, ...prev])}
        onSelect={(asset) => {
          setPhotoSrc(asset.secureUrl);
          if (!photoAlt) setPhotoAlt(asset.alt);
          setPhotoWidth(String(asset.width || 400));
          setPhotoHeight(String(asset.height || 400));
          setPhotoPublicId(asset.publicId);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
