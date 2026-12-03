# Database, Media, and Backup Operations (`DB.md`)

This project uses **Neon PostgreSQL** (via Drizzle ORM) and **Cloudinary** for persistent portfolio content, contact submissions, and media storage, with automatic static-data fallback when `DATABASE_URL` is not configured.

---

## 1. Architecture Overview

- **ORM & Migrations**: `drizzle-orm` + `drizzle-kit` (`src/db/schema.ts`, `src/db/migrations/`).
- **Driver Auto-Detection** (`src/db/index.ts`):
  - Uses `@neondatabase/serverless` (`neon-http`) automatically when `DATABASE_URL` targets `*.neon.tech` or `*.neon.build` (or `DATABASE_DRIVER=neon-http`).
  - Uses `pg` (`node-postgres`) for standard/local PostgreSQL instances (or `DATABASE_DRIVER=pg`).
- **Cached Server Reads & Graceful Fallback** (`src/db/queries.ts`):
  - Guarded with `server-only`.
  - When `DATABASE_URL` is unset, all `get*Data()` functions return the static snapshot from `src/data/*` and `src/config/*` via `getLegacyPortfolioSnapshot()` without opening a database connection.
  - When `DATABASE_URL` is configured, reads are cached via Next.js `unstable_cache` (`revalidate = 3600`) with granular `PORTFOLIO_CACHE_TAGS` (`portfolio:all`, `portfolio:projects`, `portfolio:profile`, etc.) ready for `revalidateTag(...)` in Admin mutations.
- **Media Delivery & Migration** (`src/lib/cloudinary.ts`, `src/db/media-migration.ts`):
  - `resolveMediaUrl()` optimizes Cloudinary-backed assets (`f_auto,q_auto`) while leaving local `/images/...` and non-Cloudinary URLs intact.

---

## 2. Database Schema (19 Tables)

| Table | Purpose |
|-------|---------|
| `profile_settings` | Singleton (`key = 'default'`) storing brand, hero, SEO/Open Graph (including optional default image), footer, and contact configuration |
| `social_links` | Ordered social links (`platform` unique) |
| `projects` | Full project catalog (`slug` unique, `published`, `featured`, `sort_order`, JSONB details/gallery) |
| `skill_categories` | Skill category groups (`slug`, `name` unique) |
| `skills` | Individual skills linked to `skill_categories` (`(category_id, name)` unique) |
| `educations` | Academic timeline entries (`slug` unique) |
| `experiences` | Career timeline entries (`slug` unique) |
| `about_content` | Singleton (`key = 'default'`) storing biography, journey, goals, interests, and traits |
| `homepage_items` | Philosophy, Why Work With Me, and Currently Learning cards (`(section_key, slug)` unique) |
| `problem_solving_platforms` | Competitive programming profiles (`slug` unique) |
| `resume_documents` | Singleton (`key = 'default'`) storing resume URL, Cloudinary `file_public_id`, availability |
| `media_assets` | Cloudinary upload ledger (`public_id` unique) linked by `entity_type` / `entity_slug`, with a deletion-in-progress guard |
| `media_asset_tombstones` | Retains deleted Cloudinary IDs/URLs so stale CMS forms cannot reattach a deleted asset |
| `contact_messages` | Submitted contact form messages with IP hash, content hash, status, user agent |
| `contact_rate_limits` | Atomic per-IP rate limit buckets (`ip_hash` primary key) for contact form throttling; expired buckets are pruned on requests |
| `contact_duplicate_limits` | Atomic recent-content suppression buckets keyed by a salted HMAC of the canonical message hash; expired claims are pruned on requests |
| `admin_users` | Portfolio owner authentication record (`email`, `username` unique, Argon2id `password_hash`, `role`, `is_active`) |
| `admin_sessions` | Server-side revocable admin sessions (`expires_at`, `last_rotated_at`, `revoked_at`, `ip_hash`) |
| `auth_rate_limits` | Atomic DB brute-force buckets (`bucket_key` primary key for IP and known account IDs); expired buckets are pruned on requests |

---

## 3. Environment Setup

Copy `.env.example` to `.env.local` and configure:

```env
# Required for local development & runtime
DATABASE_URL="postgresql://neondb_owner:password@ep-example-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require"
AUTH_SECRET="<generate with: openssl rand -hex 32>"

# Required for production & media operations
NEXT_PUBLIC_SITE_URL="https://portfolio-rafi.vercel.app"
CONTACT_RATE_LIMIT_SALT="<generate with: openssl rand -hex 32>"
CLOUDINARY_CLOUD_NAME="..."
CLOUDINARY_API_KEY="..."
CLOUDINARY_API_SECRET="..."
CLOUDINARY_FOLDER="portfolio"
```

### Neon Best Practices
- Use the **pooled** Neon connection string (`-pooler...`) for Vercel / serverless runtime (`DATABASE_URL`).
- Use an unpooled/direct Neon URL only if required for `drizzle-kit` schema pushes/migrations in restricted environments, though `drizzle-kit migrate` works over SSL with standard Neon strings as well.

---

## 4. Migrations & Seeding Commands

Migrations `0006_polite_energizer.sql` and `0007_broken_fenris.sql` add indexed expiry cleanup, the media deletion-state field, persistent Cloudinary tombstones, and database triggers that serialize media-reference writes against deletion. Apply them only after reviewing the target database and taking the required backup; this project does not apply migrations during builds.

```bash
# 1. Generate migration SQL after schema changes (do not hand-edit generated files)
npm run db:generate

# 2. Apply pending migrations to the configured DATABASE_URL
npm run db:migrate

# 3. Seed PostgreSQL from src/data/* & src/config/* (idempotent upsert, preserves uploaded Cloudinary URLs)
npm run db:seed

# 4. Verify 100% content parity between legacy static files and PostgreSQL
npm run db:verify

# Optional: inspect database visually with Drizzle Studio
npm run db:studio
```

Seed flags:
- `npm run db:seed -- --force-media`: overwrite existing Cloudinary media fields in `profile_settings`, `projects`, and `resume_documents` with values from the static snapshot.
- `npm run db:seed -- --skip-verify`: skip the automatic post-seed parity verification check.

---

## 5. Cloudinary Media Migration

Upload existing portfolio images and resume PDF to Cloudinary and record them in `media_assets`:

```bash
# Uploads local assets (> 1 KB) and remote hero avatar to Cloudinary, then updates DB references
npm run media:migrate

# Re-upload and overwrite even if already hosted on Cloudinary
npm run media:migrate -- --force
```

Notes:
- Small placeholder files under `1024` bytes (such as stub `public/images/profile/profile.jpg` if referenced) are automatically skipped with a warning instead of failing or overwriting with broken media.
- Subsequent runs of `npm run db:seed` preserve uploaded Cloudinary URLs unless `--force-media` is passed.

---

## 6. Backup & Recovery Runbook

### Application-Level JSON Backup & Restore (Recommended for Content Portability)

Export portfolio content, media ledger entries, and media deletion tombstones (profile, social links, projects, skills, educations, experiences, about, homepage items, platforms, and resume) to a schema-validated JSON snapshot:

```bash
# Export full database snapshot to disk
npm run db:export -- --out backups/portfolio-$(date +%F).json

# Restore / upsert from a JSON backup (preserves Cloudinary URLs unless --force-media is passed)
npm run db:import -- --file backups/portfolio-2026-11-29.json

# Verify imported contents against the baseline snapshot (when restoring initial content)
npm run db:verify
```

> **Note**: Keep exported JSON backups out of public git history if you include sensitive draft content; `backups/` is recommended to remain untracked or stored securely offline. Application backups via `db:export` exclude `contact_messages`, `contact_rate_limits`, and `contact_duplicate_limits` (which store user submissions or expiring derived hashes).

### Full Database Backup & Restore (`pg_dump` / `pg_restore` — Includes `contact_messages`)

```bash
# Full compressed logical dump (all 19 application tables + sequences)
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges -f backups/portfolio-full-$(date +%F).dump

# Restore into an empty target PostgreSQL / Neon database
pg_restore --no-owner --no-privileges --clean --if-exists -d "$TARGET_DATABASE_URL" backups/portfolio-full-YYYY-MM-DD.dump
```

### Neon Point-in-Time Recovery (PITR) & Branching

1. **Instant Branch Rollback**: Before risky schema migrations or bulk imports, create a Neon branch snapshot in the Neon Console (`Branches -> Create branch`) pointing to `main`.
2. **Time Travel Recovery**: Neon preserves write-ahead log (WAL) history (retention depends on your Neon plan). Create a branch from a specific timestamp *before* accidental deletion, verify data using `npm run db:export` or `npm run db:studio`, and either promote/swap the connection string or re-import the recovered JSON via `npm run db:import`.

---

## 7. Contact Form Persistence & Spam Controls

Endpoint: `POST /api/contact` (`src/app/api/contact/route.ts` -> `src/lib/contact-service.ts`).

Protections:
- **Graceful Unconfigured Mode**: Returns `503 DATABASE_UNAVAILABLE` if `DATABASE_URL` is missing.
- **Payload Size Guard**: Rejects bodies larger than `32 KB` with `413 PAYLOAD_TOO_LARGE`.
- **Bounded Streaming Read**: Uses the trusted `Content-Length` only as an early rejection hint, then enforces the same limit on actual streamed bytes before JSON parsing.
- **Content-Type**: Requires `application/json` (optional parameters such as `charset` are accepted); unsupported and missing types receive `415`.
- **Strict Zod Validation** (`src/lib/validators.ts`): Trims fields, rejects control characters, forbids URLs in `name`/`subject`, caps `message` at `4000` chars and max `3` URLs.
- **Honeypot & Fill-Time Traps**: Hidden `website` field and `formStartedAt` (`< 1200 ms`) return `400 SPAM_DETECTED`.
- **Disabled Form Enforcement**: The persisted `profile_settings.contact_form_enabled` value is checked server-side; disabled intake fails closed with a generic `503`.
- **Serverless-Safe Rate Limiting**: Atomic `INSERT ... ON CONFLICT DO UPDATE` in `contact_rate_limits` keyed by salted HMAC-SHA256 (`CONTACT_RATE_LIMIT_SALT`) of client IP (`5` attempts per `15` minutes -> `429 RATE_LIMITED` + `Retry-After`).
- **Atomic Duplicate Suppression**: A `contact_duplicate_limits` upsert atomically claims each canonical message hash for the 15-minute window, preventing concurrent duplicate requests from both persisting (`409 DUPLICATE_SUBMISSION`).
- **Bounded Limiter Storage**: Expired contact/auth buckets and duplicate claims are deleted using indexed window-start columns before new buckets are written. `CONTACT_RATE_LIMIT_SALT` (or `AUTH_SECRET` as the configured fallback) must be set; rate limiting fails closed if neither is configured.

---

## 8. Cache Invalidation

Phase 4 CMS mutations in `src/lib/cms/actions.ts` trigger targeted Next.js invalidation helpers from `src/lib/cms/cache.ts` (`revalidateTag(...)` + `revalidatePath(...)`) scoped strictly to the modified domain:

- `invalidateProjectsCache(slugs)` -> `PORTFOLIO_CACHE_TAGS.projects`, `/`, `/projects`, `/sitemap.xml`, `/dashboard`, `/dashboard/projects`, and affected `/projects/[slug]` routes
- `invalidateSkillsCache()` -> `PORTFOLIO_CACHE_TAGS.skills`, `/`, `/skills`, `/dashboard`, `/dashboard/skills`
- `invalidateEducationCache()` -> `PORTFOLIO_CACHE_TAGS.education`, `/`, `/education`, `/dashboard`, `/dashboard/education`
- `invalidateExperienceCache()` -> `PORTFOLIO_CACHE_TAGS.experience`, `/experience`, `/dashboard`, `/dashboard/experience`
- `invalidateProfileAndAboutCache()` -> `PORTFOLIO_CACHE_TAGS.profile`, `PORTFOLIO_CACHE_TAGS.problemSolving`, `PORTFOLIO_CACHE_TAGS.about`, `(site)` layout, `/`, `/about`, `/contact`, `/resume`, `/dashboard`, `/dashboard/profile`
- `invalidateHomepageCache()` -> `PORTFOLIO_CACHE_TAGS.homepage`, `/`, `/dashboard`, `/dashboard/homepage`
- `invalidateSocialLinksCache()` -> `PORTFOLIO_CACHE_TAGS.social`, `PORTFOLIO_CACHE_TAGS.profile`, `(site)` layout, `/`, `/contact`, `/dashboard`, `/dashboard/social-links`
- `invalidateResumeCache()` -> `PORTFOLIO_CACHE_TAGS.resume`, `/resume`, `/`, `/dashboard`, `/dashboard/resume`
- `invalidateMediaAffectedCaches(affected)` -> invalidates only affected entity domains (projects/profile/resume/education/experience) plus `/dashboard/media`

When updating content directly in PostgreSQL outside of Next.js:
- Trigger on-demand tag revalidation (`revalidateTag(PORTFOLIO_CACHE_TAGS.all)` or section-specific tags) in Next.js, **or**
- Wait for the `3600`s ISR revalidation window, **or** redeploy on Vercel.

---

## 9. Admin Authentication & First-Owner Bootstrap

Authentication uses **Argon2id** password hashing (`@node-rs/argon2`), sealed `HttpOnly` cookies via **`iron-session`**, and PostgreSQL-backed session validation/revocation (`admin_users` + `admin_sessions`).

### First-Admin Setup (`npm run admin:bootstrap`)

Never commit passwords or `AUTH_SECRET` into source code, migrations, or git. To create your single-owner admin account in PostgreSQL:

1. Ensure `DATABASE_URL` and `AUTH_SECRET` (`>= 32` chars) are configured in `.env.local` and migrations (`npm run db:migrate`) have been applied.
2. Run the bootstrap CLI interactively (prompts securely without echoing or saving your password to shell history):

```bash
ADMIN_EMAIL="you@example.com" \
ADMIN_USERNAME="rafi_admin" \
ADMIN_NAME="MD Sheik Rafiwol Karim Rafi" \
npm run admin:bootstrap
```

- **Idempotency**: Running `admin:bootstrap` again when an owner already exists exits cleanly with `status: "unchanged"` and leaves the existing password untouched.
- **Password Reset**: Pass `--reset-password` to rotate the owner password and automatically revoke all active `admin_sessions`.
- **Login Rate Limits**: `POST /api/auth/login` shares the Drizzle fixed-window rate limiter (`src/lib/rate-limit.ts`) backed by `auth_rate_limits` (`10` attempts / `15`m per IP hash, `5` attempts / `15`m per known account ID). Unknown login identifiers do not create persistent identifier buckets. IP-limit responses are `429`; account-limit responses remain generic `401` to avoid account enumeration.

---

## 10. Core CMS CRUD & Referential Integrity (Phase 4)

Database-backed admin CRUD is live for **Projects** (`/dashboard/projects`), **Skills & Categories** (`/dashboard/skills`), **Education** (`/dashboard/education`), and **Experience** (`/dashboard/experience`):

- **Authorization**: Every Admin read query (`src/db/cms-queries.ts`) enforces `requireAdminSession()`, and every CMS Server Action (`src/lib/cms/actions.ts`) enforces `requireAdminApiSession()` (`owner` or `admin` role) before acquiring `getDb()`.
- **Validation & Sanitization**: Strict Zod v4 schemas (`src/lib/cms/validators.ts`) normalize slugs, bound lengths, validate employment/project enums, and reject unsafe URL schemes (`javascript:`, `data:`, protocol-relative `//`).
- **Foreign Key & Media Safety**:
  - Migration `0002_gigantic_molly_hayes.sql` enforces `skills.category_id` `ON DELETE restrict`; both PostgreSQL (`23503`) and `deleteSkillCategory()` block deleting non-empty skill categories.
  - Project slug updates propagate to linked `media_assets.entity_slug`; project deletions explicitly detach linked rows (`media_assets.entity_slug = NULL`) rather than deleting remote Cloudinary CDN assets.
  - Because `drizzle-orm/neon-http` does not support interactive transactions, batch reordering (`reorderSkillCategories`, `reorderSkillsInCategory`, `reorderEducations`, `reorderExperiences`) runs as a single atomic `UPDATE ... CASE WHEN ... END` statement.
- **Current Scope**: Core Phase 4 entities plus secondary Phase 5 modules are active in PostgreSQL; Phase 6 adds the private contact inbox and global SEO/site settings.

## 11. Contact Inbox & Global SEO (Phase 6)

- **Inbox**: `/dashboard/messages` supports search across sender, email, subject, and message; status filtering (`unread`, `read`, `replied`, `archived`, `spam`); pagination; message detail; read/unread and status updates; and confirmed permanent deletion.
- **Authorization**: Inbox reads and mutations are restricted server-side to `owner` and `admin` roles. Editors do not receive inbox navigation or access.
- **Submission privacy**: Contact messages remain excluded from application JSON exports and are never exposed through public query routes. Contact submission persistence uses the honeypot, fill-time check, content-type and body-size guards, server-side form-enabled state, atomic duplicate suppression, and atomic database-backed rate limiter.
- **Global settings**: `/dashboard/settings` updates the existing `profile_settings` singleton for site identity, global SEO title/description, canonical base URL, default Open Graph title/description/image, keywords, and robots/sitemap flags. Existing Profile & About, Social Links, Resume, and About CMS fields remain separate and unchanged.
- **Metadata rendering**: Public routes generate server-side metadata from `profile_settings`, including `metadataBase`, canonical URLs, default Open Graph/Twitter cards, and page-specific title/description fallbacks.
- **Migrations**: `0004_striped_giant_man.sql` adds nullable `profile_settings.og_image_url`; `0005_atomic_contact_duplicate_limits.sql` adds the atomic duplicate-suppression table. Both are additive and preserve existing records. Apply them only to the intended environment through the documented migration step; neither migration is applied automatically during development.
- **Cache invalidation**: Saving global settings revalidates the profile cache, public layout, sitemap, robots, and settings dashboard. Inbox mutations revalidate the dashboard and affected inbox routes.

---

## 11. Secondary CMS, Resume & Media Library Architecture (Phase 5)

Phase 5 adds full admin management using `profile_settings`, `about_content`, `homepage_items`, `social_links`, `resume_documents`, and `media_assets`. The optional YouTube introduction URL is stored in a nullable `about_content.youtube_video_url` column added by an additive migration.

- **Profile & About (`/dashboard/profile`)**: Updates singleton `key = "default"` rows in `profile_settings` (identity, status pill, availability, hero photo, CTAs, tech badges, contact summary, footer display controls) and `about_content`, including a normalized, trusted YouTube URL for the optional About-page embed, while leaving SEO/OpenGraph/Robots/ProblemSolving fields intact.
- **Homepage Sections (`/dashboard/homepage`)**: Constrained create/update/reorder/delete per existing `section_key` (`philosophy`, `why_work_with_me`, `current_learning`).
- **Social Links (`/dashboard/social-links`)**: CRUD, active visibility toggle, atomic reordering, and `isSafeSocialUrl()` enforcement (allows `https://`, `http://`, single-slash `/`, and valid `mailto:` while rejecting `javascript:`, `data:`, `vbscript:`, and `//`).
- **Resume Management (`/dashboard/resume`)**: Manages singleton `resume_documents` (`file_url`, `file_public_id`, `file_size`, `last_updated`, `available`, `versions[]`, `highlights[]`) without storing PDF binaries in PostgreSQL. Activation uses one guarded `UPDATE ... FROM media_assets` statement requiring a `raw` PDF, so concurrent activations replace the singleton pointer without an interactive transaction. Supports switching or uploading PDFs (`resource_type = "raw"`) tracked in `media_assets`.
- **Media Library & Cloudinary Uploads (`/dashboard/media`, `POST /api/admin/media/upload`)**:
  - **Upload Flow**: The browser posts raw image or PDF bytes to the CSRF-checked, `requireAdminApiSession()`-protected Node route. The route incrementally reads no more than 3 MiB before contacting Cloudinary, derives file size from the actual body (not client metadata), validates MIME/extension with Zod, checks PDF signatures, and passes Cloudinary `allowed_formats`; it then verifies Cloudinary's returned resource type, format, and byte count before returning metadata. Direct video uploads are disabled; existing video records remain browsable. The previous direct signed-browser flow was removed because its size check trusted client-supplied metadata and [Cloudinary upload presets do not support per-preset file-size limits](https://cloudinary.com/documentation/upload_presets). The authenticated `registerUploadedMediaAssetAction` still verifies the configured Cloudinary delivery host before persisting metadata in `media_assets`.
  - **Hosting Limit**: The 3 MiB raw-file limit stays below [Vercel's default function request-body limit of 4.5 MB](https://vercel.com/docs/errors/function_payload_too_large), with metadata sent separately in a bounded header; no larger function payload or memory configuration is required.
  - **Reference & Deletion Integrity**: `collectMediaReferencesMap()` inspects `projects` (`thumbnail`, `heroImage`, `gallery`), `profile_settings.professional_photo`, `educations.logo`, `experiences.company_logo`, and `resume_documents`. Deletion is blocked (`409 MEDIA_IN_USE`) while referenced; replacement (`replaceMediaAssetSafely`) registers the new asset and updates all referencing records before removing the old asset; unreferenced Cloudinary deletions invoke server-side `deleteAssetFromCloudinary` and preserve DB rows if Cloudinary fails.
  - **Project Media Integration**: Shared `<MediaPickerDialog />` lets `ProjectEditorForm`, `ProfileAboutEditor`, and `ResumeManager` pick or upload tracked assets preserving `publicId`.

---

## 12. Verification & Automated Tests

```bash
# Fast unit tests (no database required)
npm test

# PostgreSQL integration tests (requires DATABASE_URL pointing to a migrated test database)
DATABASE_URL="postgres://postgres:postgres@127.0.0.1:5433/portfolio_test" npm run test:db
```
