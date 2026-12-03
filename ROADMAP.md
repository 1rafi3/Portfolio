# Roadmap

## Version 1.0 — Core Portfolio

**Goal**: SCIC-compliant, production-ready portfolio with all required pages.

### Milestone 1 — Foundation
- [ ] Initialize Next.js project with TypeScript and Tailwind
- [ ] Configure ESLint, Prettier, and path aliases
- [ ] Set up shadcn/ui with custom brand colors
- [ ] Configure `next/font` for typography
- [ ] Set up folder structure

### Milestone 2 — Layout Shell
- [ ] Root layout with metadata and SEO
- [ ] Responsive navigation (Header + Navbar)
- [ ] Footer with social links
- [ ] Skip-to-content link
- [ ] Page transition wrapper with Framer Motion

### Milestone 3 — Home Page
- [ ] Hero section with animated introduction
- [ ] Featured projects preview
- [ ] Call-to-action buttons

### Milestone 4 — About Page
- [ ] Biography section
- [ ] Skills grid with icons
- [ ] Experience timeline

### Milestone 5 — Projects Page
- [ ] Project data file
- [ ] Project card component
- [ ] Project listing grid
- [ ] Filtering by technology/category (optional)

### Milestone 6 — Blog Page
- [ ] Article data file
- [ ] Article card component
- [ ] Article listing page
- [ ] Individual article page (dynamic routes)

### Milestone 7 — Contact Page
- [x] Contact form with React Hook Form + Zod
- [x] Form validation
- [x] Success/error states
- [x] Submit handler (PostgreSQL-backed `/api/contact` API route with spam & rate-limit protection)

---

## Phase 2 — Database & Media Infrastructure (Completed)

- [x] Neon PostgreSQL + Drizzle ORM schema (`14` tables) and SQL migration generation (`src/db/schema.ts`, `src/db/migrations/`)
- [x] Driver auto-detection (`@neondatabase/serverless` HTTP for Neon, `pg` pool for standard PostgreSQL)
- [x] Cached server-side repository & queries (`src/db/queries.ts`) with automatic static-data fallback when `DATABASE_URL` is unset
- [x] Public layout & site sections refactored to consume database/snapshot props
- [x] Idempotent seed, export, import, and migration parity verification CLI scripts (`db:seed`, `db:export`, `db:import`, `db:verify`)
- [x] Cloudinary integration and idempotent media migration (`src/lib/cloudinary.ts`, `npm run media:migrate`)
- [x] PostgreSQL contact form persistence, strict Zod validation, honeypot, fill-time check, duplicate suppression, and DB rate limiting (`src/lib/contact-service.ts`)
- [x] Automated unit & PostgreSQL integration tests (`tests/`)
- [x] Database backup, restore, and operations documentation ([DB.md](./DB.md))

## Phase 3 — Private Authentication & Dashboard Shell (Completed)

- [x] Minimal extensible single-owner schema (`admin_users`, `admin_sessions`, `auth_rate_limits`) and Drizzle migration
- [x] Argon2id password hashing (`@node-rs/argon2`) with constant-time dummy verification on missing accounts
- [x] Encrypted/signed `HttpOnly`, `SameSite=lax`, `Secure` cookie transport via `iron-session` backed by server-side DB sessions & 1h sliding ID rotation
- [x] Shared DB-backed rate limiter (`src/lib/rate-limit.ts`) reused cleanly across contact and login endpoints
- [x] Same-origin CSRF guards on auth API mutations and Edge `middleware.ts` early redirect optimization + security headers
- [x] Secure local bootstrap CLI (`npm run admin:bootstrap`) with hidden interactive prompt and zero password logging
- [x] Accessible `/login` page, protected `/dashboard` shell with sidebar/header/logout, and live PostgreSQL summary cards
- [x] Automated unit & PostgreSQL integration tests for auth, sessions, rate limiting, CSRF, and route protection

## Phase 4 — Core CMS CRUD & Targeted Cache Invalidation (Completed)

- [x] Private CRUD management under `/dashboard/projects`, `/dashboard/skills`, `/dashboard/education`, and `/dashboard/experience`
- [x] Strict Zod v4 validation schemas (`src/lib/cms/validators.ts`) with slug normalization and URL protocol sanitization
- [x] Server Actions (`src/lib/cms/actions.ts`) and `server-only` admin query wrappers (`src/db/cms-queries.ts`) gated by `requireAdminApiSession()` / `requireAdminSession()`
- [x] Referential integrity migration `0002_gigantic_molly_hayes.sql` (`skills.category_id` `ON DELETE restrict`) and atomic `CASE` batch reordering compatible with `neon-http`
- [x] Safe `media_assets` linkage updates on project slug rename and explicit detach (`entity_slug = NULL`) on project delete
- [x] Targeted `revalidateTag()` and `revalidatePath()` invalidation (`src/lib/cms/cache.ts`) reflecting edits live on public portfolio pages
- [x] Automated unit and PostgreSQL CRUD integration tests (`tests/cms-services-and-actions.test.ts`, `tests/integration/postgres-cms-phase4.integration.ts`)

## Phase 5 — Secondary CMS, Resume Management & Media Library (Completed)

- [x] Profile & About singleton editor (`/dashboard/profile`) preserving untouched SEO/settings columns
- [x] Homepage sections manager (`/dashboard/homepage`) with atomic per-section reordering
- [x] Social Links CRUD (`/dashboard/social-links`) with active toggle, reordering, and `isSafeSocialUrl` (`https`/`http`/`/`/safe `mailto:`) validation
- [x] Resume management (`/dashboard/resume`) with PDF URL/version/highlight editing, active PDF switching, preview/open, and Cloudinary raw PDF integration
- [x] Media Library (`/dashboard/media`) and authenticated, bounded Cloudinary upload API (`POST /api/admin/media/upload`) with grid/list browse, search/filters, safe replace, and reference-protected deletion
- [x] Coherent `<MediaPickerDialog />` integration across Projects, Profile photo, and Resume PDF editors
- [x] Automated Phase 5 unit, PostgreSQL integration, and HTTP E2E tests (`tests/cms-phase5-unit.test.ts`, `tests/integration/postgres-cms-phase5.integration.ts`)
- [x] *Environment note*: External Cloudinary upload/destroy calls remain credential-gated (`503 CLOUDINARY_UNCONFIGURED` when unset locally); upload size enforcement and deletion failure handling are tested without production credentials or assets.

### Phase 6 — Contact Inbox & Global SEO (Implementation Complete)
- [x] Admin-only contact inbox with search, status filters, pagination, status changes, and confirmed deletion (`contact_messages`)
- [x] Stream-bounded public contact request parsing while retaining server validation, honeypot, duplicate suppression, and database rate limits
- [x] Global site identity, SEO, Open Graph image, canonical base URL, robots, and sitemap settings editor (`profile_settings`)
- [x] Server-rendered page metadata with global fallbacks and per-route canonical URLs
- [x] Additive `0004_striped_giant_man.sql` migration and export/seed parity for the optional Open Graph image
- [x] Atomic concurrent duplicate suppression, server-side disabled-form enforcement, JSON content-type validation, and Media Library Open Graph image picker/reference tracking (`0005_atomic_contact_duplicate_limits.sql`)

### Milestone 8 — Polish & QA
- [ ] Accessibility audit (keyboard nav, screen reader, contrast)
- [ ] Lighthouse performance audit
- [ ] Responsive testing at all breakpoints
- [ ] Production build verification
- [ ] README and documentation finalization

### Milestone 9 — Deployment
- [ ] Deploy to Vercel
- [ ] Custom domain (optional)
- [ ] CI/CD pipeline

---

## Version 2.0 — Enhanced Content

- [ ] Dark/light mode toggle
- [ ] Blog CMS integration (MDX, Contentlayer, or Sanity)
- [ ] Search functionality
- [ ] Pagination for projects and articles
- [ ] Tag/category filtering

## Version 3.0 — Advanced Features

- [ ] i18n support (English + additional language)
- [ ] Resume/CV download page
- [ ] Testimonials section
- [ ] GitHub activity integration
- [ ] Analytics dashboard

## Version 4.0 — Performance & Scale

- [ ] ISR for dynamic content
- [ ] Image CDN migration
- [ ] Advanced animation system
- [ ] Component library storybook
- [ ] E2E testing with Playwright
- [ ] PWA support
