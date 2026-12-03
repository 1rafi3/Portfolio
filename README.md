# Developer Portfolio

A professional, production-quality, multi-page developer portfolio built with Next.js, TypeScript, and Tailwind CSS. Designed for the SCIC assignment and future personal use.

## Tech Stack

- **Framework**: Next.js 14+ (App Router)
- **Language**: TypeScript (strict mode)
- **Styling**: Tailwind CSS
- **Components**: shadcn/ui
- **Animation**: Framer Motion
- **Icons**: Lucide React
- **Forms**: React Hook Form + Zod
- **Linting**: ESLint + Prettier

## Features

- Multi-page site (Home, About, Projects, Blog, Contact)
- Responsive design (mobile-first)
- Dark theme with consistent brand colors
- Framer Motion animations and page transitions
- Contact form with validation
- Data-driven project and article listings
- Accessibility compliant (WCAG AA)
- SEO optimized
- Performance optimized (SSG, lazy loading, optimized images)

## Installation

```bash
# Clone the repository
git clone <repository-url>
cd portfolio

# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

## Folder Structure

```
src/
├── app/                 # Next.js App Router pages
├── components/
│   ├── ui/              # shadcn/ui primitives
│   ├── layout/          # Navigation, Header, Footer
│   ├── sections/        # Page sections
│   └── shared/          # Reusable components
├── data/                # Static content files
├── hooks/               # Custom React hooks
├── lib/                 # Utility functions
├── types/               # TypeScript type definitions
└── config/              # Site configuration
```

## Database, Media & Admin Setup

See [DB.md](./DB.md) and [.env.example](./.env.example) for PostgreSQL migrations (`npm run db:migrate`), content seeding (`npm run db:seed`), JSON backup/restore (`npm run db:export`, `npm run db:import`), Cloudinary media migration (`npm run media:migrate`), and first-owner admin setup (`npm run admin:bootstrap`).

Once signed in via `/login`, manage portfolio content directly from `/dashboard`:
- `/dashboard/projects` (list, filter, publish/feature toggles, create/edit/delete, media picker)
- `/dashboard/skills` (categories, skills, ordering, FK-protected category deletion)
- `/dashboard/education` & `/dashboard/experience` (ordered timeline CRUD)
- `/dashboard/profile` (Profile identity, availability, photo picker, & About page narrative)
- `/dashboard/homepage` & `/dashboard/social-links` (homepage cards, social URLs, active state & ordering)
- `/dashboard/resume` (active CV URL/PDF switcher, highlights, versions & preview)
- `/dashboard/media` (browse/filter `media_assets`, reference-protected delete/replace, authenticated server-validated Cloudinary uploads when `CLOUDINARY_*` credentials are configured)
- `/dashboard/messages` (private contact inbox with search, status filters, pagination, read/reply/archive workflow, and confirmed deletion; owner/admin only)
- `/dashboard/settings` (site identity, SEO/Open Graph defaults, canonical URL, and robots/sitemap settings)

```bash
# Run unit tests (no database required)
npm test

# Run PostgreSQL integration tests (requires DATABASE_URL)
npm run test:db
```

## Deployment

Deploy to Vercel with zero configuration:

```bash
npm run build
```

Or connect your GitHub repository to Vercel for automatic deployments.
