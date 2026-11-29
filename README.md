# Gridline Technologies — Infra Partner

![Gridline Technologies GT symbol](public/brand/gridline-technologies-symbol.png)

Gridline Technologies — Infra Partner is an authenticated project and business-management workspace for customers, projects, tasks, site operations, expenses, sales, tenders, inventory, and reporting. It is built with Next.js and Supabase, with server-side authorization and Row Level Security as the data-access boundary.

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
- Sales-opportunity workflow with ownership and archive controls.
- Quotations with line items, totals, tax calculation, stable retries, and project/opportunity relationships.
- Tenders with private PDF document upload and authenticated download handling.
- Materials, warehouses, suppliers, purchasing, project requests, transfers, returns, consumption, and immutable stock-ledger workflows.
- Cross-module reports with date filters and protected CSV export.
- Interactive dashboard KPIs backed by the same predicates as their destination filters.
- Responsive workspace navigation, global search, notifications, profile menu, and account settings.
- Workspace currency preferences with INR/USD display conversion and verified-rate fallback handling.

### Release-gated modules

The connected optional modules remain explicitly release-gated so an incomplete deployment cannot expose a route without its approved database contract:

- `NEXT_PUBLIC_SALES_OPPORTUNITIES_ENABLED=true`
- `NEXT_PUBLIC_QUOTATIONS_ENABLED=true`
- `NEXT_PUBLIC_TENDERS_ENABLED=true`
- `NEXT_PUBLIC_INVENTORY_ENABLED=true`
- `NEXT_PUBLIC_REPORTS_ENABLED=true` enables Reports preview during development only.
- `GRIDLINE_REPORTS_RELEASE=true` enables Reports in a production build/server configuration.

The application does not apply migrations automatically. A deployment must enable only modules whose schema, grants, RLS policies, functions, and Storage configuration have been reviewed and verified.

## Appearance and accessibility

- Light, AMOLED Black, and System appearance modes.
- Persisted appearance preference with system fallback.
- Responsive tables, forms, dialogs, navigation, dropdowns, and account menus.
- Keyboard-accessible directory rows, dialogs, focus states, filters, and dashboard links.
- Shared loading, empty, error, success, status-badge, and form conventions.
- Official Gridline Technologies GT symbol shared across the sidebar, authentication and access-denied experiences, with a dedicated browser favicon.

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

The application integrates with these operational data families:

- `profiles`
- `user_roles`
- `customers`
- `projects`
- `project_members`
- `tasks`
- `site_visits`
- `expenses`
- `sales_opportunities`
- `quotations`
- `quotation_line_items`
- `quotation_save_requests`
- `tenders`
- `tender_documents`
- `materials`
- `warehouses`
- `suppliers`
- purchase-order and material-request records
- stock transactions, transfers, allocations, returns, workflow receipts, and inventory reporting views
- `workspace_preferences`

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
components/brand/       Centralized Gridline Technologies branding
components/             Feature and shared UI components
public/brand/            Official shared logo assets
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

Create `.env.development.local` when previewing optional modules locally, and set only the required release flags from the list above. Production flags belong in the approved deployment environment; do not commit environment files.

### Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Validation

```bash
npm run typecheck
npm run lint
npm test
npm run build
git diff --check
```

The database integration test is opt-in and uses a disposable local clone. See the [production readiness checklist](PRODUCTION-READINESS.md) for release gates.

The normal test suite is non-destructive. The separately opt-in project-security clone test performs writes and must run only against disposable loopback fixtures—never the active Supabase workspace.

## Database rollout sequence

1. Review proposed migrations against the live schema and role policies.
2. Apply approved migrations through the managed Supabase workflow.
3. Confirm table grants, RLS behavior, reference generation, triggers, and Storage policies.
4. Test each module with Administrator and applicable non-administrator accounts.
5. Validate create, update, delete, filtering, reporting, and failure states before production rollout.

Do not apply proposed migrations automatically from the application runtime.

### Core authorization proposal review

`supabase/proposed-migrations/20261127_active_admin_helper.sql` now contains the single consolidated core authorization proposal. It supersedes the earlier unapplied admin-only version. Before approving it, capture the current three helper definitions, ownership and ACLs, the four altered policies, role grants and RLS status. Review live callers in policy expressions, views, functions, triggers and Storage. Verify the migration runner can replace the postgres-owned functions, that postgres can read the underlying tables without recursive RLS, and that there is a verified active Administrator account.

The observed helper callers cover profile and role administration, project reads and writes, and roster access. Project Managers keep project create and update permissions and existing task workflows. Finance and Field Staff keep their existing permissions. Inventory has its own active-profile checks and continues to trust Administrator-maintained membership for scoped work. Review external roster writers and maintenance RPCs separately, including privileged functions that can bypass RLS. Policies based only on matching a user ID still need their own review. No membership data is changed by this proposal.

**Disposable clone rehearsal.** Run the normal test suite first. The API regression in `tests/project-security-clone.test.mjs` is separately opt-in, issues writes to disposable fixtures, and accepts only a loopback URL. The harness requires `GRIDLINE_TEST_DISPOSABLE_PROJECT_SECURITY=yes`, `GRIDLINE_CLONE_URL`, `GRIDLINE_CLONE_PUBLISHABLE_KEY`, and `GRIDLINE_CLONE_FIXTURE` supplied through the local test environment. Never point it at a tunnel or proxy to a shared database. Use short-lived ordinary user JWTs, not a service-role token. The fixture JSON contains `projectA`, `projectB`, `membershipB`, `memberB`, `fieldUser`, `managerUser`, `financeUser`, `inactiveAdminUser`, `projectToDelete` and a `tokens` map keyed by `admin`, `manager`, `finance`, `field`, `inactiveAdmin`, `inactiveManager`, `nullActive` and `missingProfile`. Use distinct accounts, a manager assigned to A only, a Field Staff user assigned to A only, a B membership for another account, and a separate expendable project with a membership and no restrictive dependents. Give inactive and null-active fixtures roles and memberships whenever their FK constraints allow. Keep tokens out of source and logs. Run `node --test --test-isolation=none tests/project-security-clone.test.mjs` and reseed fixtures before each run.

Also verify signed-in project and task operations for the manager, Finance expense and Inventory operations, Field Staff assigned-project reads and requests, membership revocation on the next request, and Inventory approval within A versus denial in B. Check that the authenticated Administrator can still manage profiles and role assignments, and that inactive Administrator and manager sessions cannot use these write paths. Confirm effect on any additional live helper callers before rollout.

**Rollback.** A failure before commit rolls the proposal back. For a post-commit incident, stop affected writes, capture current policy definitions and roster changes, and prefer a forward correction that keeps the active-profile and membership restrictions. If restoration is approved, restore the captured function bodies and altered policies together and remove the four new restrictive policies in one reviewed transaction. Restoring the previous definitions reopens the known authorization gaps, so keep affected access closed until corrected. Policy restoration cannot recover a deleted project or its cascaded rows. Preserve the backup and use an approved recovery procedure for that data.

### Inventory cutover and recovery

The Inventory SQL remains a proposal. Run the [read-only prerequisite checklist](supabase/inventory-prerequisites.read-only.sql) through an approved connection before scheduling a rehearsal. Verify PostgreSQL 15 or later, core key types and constraints, role labels, core RLS and grants, and definer ownership against a clone. Verify the Data API exposed schemas in the project configuration if the setting is absent from the metadata connection. Audit broader legacy matches before treating this as a fresh install.

1. Keep Inventory writes closed and record a recoverable backup or restore point. Capture a dated, signed-off snapshot by material and warehouse, with units, counts, source IDs, and outstanding project allocations. Preserve existing catalogue IDs, warehouse IDs, project links and legacy movement references.
2. If history exists, stop the fresh install and design a separate reconciliation. For each warehouse/material pair, replay deduplicated movements **or** post one reconciled opening balance and retain the movements in a read-only archive. Include unlocated history and exceptions in the audit. Preserve a unique source-to-ledger mapping for a replay. Use a durable cutover manifest with the actor, stable request UUID, pair, quantity, snapshot and resulting ledger reference for each opening. Keep the same actor, ID and payload on retry. Zero balances require no opening posting.
3. Reconcile on-hand, project allocations and any in-transit stock against the snapshot. On a clone, retry the cutover and confirm it adds zero postings. Exercise the role matrix, direct grant denials, two workers submitting the same receipt, and two actors using the same request UUID. Compare row counts and totals before and after a rerun. For an ambiguous browser submission, keep site storage intact and use **Retry pending workflow** from the same browser and account. Escalate if confirmation stays blocked. Do not begin the same operation from another browser or account.
4. Before commit, an error aborts the migration transaction. After commit, stop new writes, capture the ledger and related business records, and choose a reviewed forward correction or the approved recovery point. Compare unrelated writes since that point before restoring. Preserve the original entries and reconciliation evidence. Never discard or edit posted history to make a balance match.
