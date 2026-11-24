# Gridline Project Hub

Gridline Project Hub is an authenticated business-management workspace for customers, projects, tasks, site operations, expenses, sales, tenders, inventory, and reporting. It is built with Next.js and Supabase, with server-side authorization and Row Level Security as the data-access boundary.

## Technology

- Next.js 16 App Router and React 19
- TypeScript
- Tailwind CSS 4 and shared application design tokens
- Supabase Auth, Postgres, Storage integration contracts, and `@supabase/ssr`
- Recharts and Lucide React

## Current functionality

### Connected operational modules

- Supabase email/password authentication and protected workspace routes.
- Role and permission-aware server actions.
- Customer directory and CRUD.
- Project directory and CRUD, including customer relationships and canonical status filters.
- Task directory and CRUD, including project, assignee, status, due-date, and overdue filters.
- Site-visit directory and CRUD.
- Expense directory and CRUD.
- Interactive dashboard KPIs backed by the same predicates as their destination filters.
- Responsive workspace navigation, global search, notifications, profile menu, and account settings.

### Application-ready modules awaiting database integration

- Sales opportunities.
- Quotations and quotation line items.
- Tenders and tender-document metadata.
- Materials catalogue, stock movements, low-stock tracking, and project allocations.
- Cross-module reports with date filters and CSV export.

These interfaces contain forms, validation, details, filters, permission checks, loading states, feedback, and missing-schema guards. They do not write against missing tables. Their SQL files are proposals and are not automatically applied.

## Appearance and accessibility

- Light, AMOLED Black, and System appearance modes.
- Persisted appearance preference with system fallback.
- Responsive tables, forms, dialogs, navigation, dropdowns, and account menus.
- Keyboard-accessible directory rows, dialogs, focus states, filters, and dashboard links.
- Shared loading, empty, error, success, status-badge, and form conventions.

## Authorization

Application roles currently recognized:

- Administrator
- Sales Executive
- Project Manager
- Accounts / Finance
- Field Staff

Permissions are defined in `lib/auth/permissions.ts` and enforced by server routes and actions through `lib/auth/server.ts`. Administrators receive the complete application permission set. Other roles receive explicitly assigned permissions only.

Application permission checks supplement rather than replace Supabase RLS. Every production table and Storage bucket must retain matching database policies.

## Database integration

Existing application modules use these verified operational tables:

- `profiles`
- `user_roles`
- `customers`
- `projects`
- `project_members`
- `tasks`
- `site_visits`
- `expenses`

Proposed migrations are stored under `supabase/proposed-migrations/`:

- `20261124_sales_opportunities.sql`
- `20261124_quotations.sql`
- `20261124_tenders.sql`
- `20261124_materials_inventory.sql`
- `20261124_reports.sql`

The proposals describe expected tables, relationships, constraints, indexes, reference generators, permissions, RLS policies, and the atomic material-stock-movement function. Review them against the live Supabase environment before applying them.

The Reports proposal intentionally creates no reporting tables. Reports aggregate operational records under their existing access policies.

## Security

- Authentication is verified server-side with the cookie-aware Supabase client.
- Inactive, missing, or unauthorized profiles are redirected to an access-denied route.
- Mutating server actions require explicit application permissions.
- Proposed-module actions verify schema availability before attempting mutations.
- The application does not use or require a Supabase service-role key.
- `.env*`, private-key files, build output, logs, dependencies, and local caches are excluded from Git.
- Never place a service-role key or another private credential in a `NEXT_PUBLIC_` variable.

## Repository structure

```text
app/
  (workspace)/
    customers/          Customer route and server actions
    projects/           Project route and server actions
    tasks/              Task route and server actions
    site-visits/        Site-visit route and server actions
    finance/            Expense route and server actions
    sales-quotations/   Opportunity and quotation application layer
    tenders/            Tender application layer
    materials/          Inventory application layer
    reports/            Aggregated reports
    settings/           Account settings
  login/                Authentication page
components/             Feature and shared UI components
lib/auth/               Roles, permissions, and server authorization
lib/supabase/           Browser and server Supabase clients
supabase/proposed-migrations/
tests/                  Authorization tests
proxy.ts                Authentication session gate
```

## Local setup

### Requirements

- Node.js compatible with Next.js 16
- npm
- A Supabase project containing the connected operational schema and matching RLS policies

### Install

```bash
git clone https://github.com/Chiranth1349/Dexter-.git
cd Dexter-
npm install
```

### Configure the environment

Create `.env.local` in the repository root:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

`.env.local` is ignored by Git. Use the public project URL and publishable key only.

### Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Validation

```bash
npx tsc --noEmit
npm run lint
npm run build
git diff --check
node --test --test-isolation=none tests/auth-permissions.test.mjs
```

The repository does not currently define an `npm test` script; the authorization tests use Node's test runner directly.

## Database rollout sequence

1. Review proposed migrations against the live schema and role policies.
2. Apply approved migrations through the managed Supabase workflow.
3. Confirm table grants, RLS behavior, reference generation, triggers, and Storage policies.
4. Test each module with Administrator and applicable non-administrator accounts.
5. Validate create, update, delete, filtering, reporting, and failure states before production rollout.

Do not apply proposed migrations automatically from the application runtime.
