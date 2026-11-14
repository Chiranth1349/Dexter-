# Gridline Business Management

Gridline is an academic project for a sales and project management platform for Gridline Technologies. The application is being developed under the repository name **Dexter**.

## Project overview

The application provides an authenticated workspace for viewing customer and project records, reviewing account identity, and navigating between business modules. Customer and project reads use the signed-in user's Supabase session, so returned rows are subject to the database's Row Level Security (RLS) policies.

The project is under active development. The implementation status below distinguishes connected features from temporary UI and planned work.

## Technology stack

- **Framework:** Next.js 16 App Router
- **Language:** TypeScript
- **UI:** React 19, Tailwind CSS 4, custom CSS
- **Icons:** Lucide React
- **Authentication and database:** Supabase Auth, Supabase Postgres, `@supabase/ssr`, and `@supabase/supabase-js`
- **Version control:** Git and GitHub

## Feature status

### Implemented

- Email and password sign-in with Supabase Auth.
- Cookie-aware server-side Supabase access and authenticated workspace gating.
- Workspace shell with responsive sidebar navigation, profile menu, and logout.
- Profile and assigned-role reads for the signed-in user, displayed in the workspace and Settings page.
- Dashboard customer and project counts and recent project records from Supabase, subject to the current user's RLS visibility.
- Customer directory with search and record details.
- Project directory with search, status filtering, customer-name association, and record details.
- Loading, empty, and database error states for connected customer and project views.
- Coming Soon pages for Sales & Quotations, Tenders, Materials, Finance, and Reports.
- Global search, sample notifications, and dashboard sample activity presentation.

### Partially implemented

- Profile and role information is fetched and displayed, but application routes and UI actions do not yet have a complete role-based authorization matrix. The proxy checks authentication; it does not authorize by role. Database RLS remains the enforcement boundary for data access.
- The dashboard's project creation dialog adds a temporary browser-session entry only. It does not insert a project into Supabase and disappears after a reload.
- Global search uses bundled sample project/customer entries. Notifications and their read state are in component memory only; they are not persisted or connected to an event source.
- Recent Activity is illustrative sample content, not a live activity feed.
- Quotations and revenue are marked Coming Soon; no live quotation or finance data is connected.

### Planned

- Implement and connect Sales & Quotations, Tenders, Materials, Finance, and Reports workflows to confirmed data models.
- Define and implement a role-based authorization matrix for routes, actions, and data operations.
- Replace sample search and activity content with persisted, permission-aware application data.
- Add automated unit, integration, and end-to-end tests.
- Prepare and document a production deployment process.

## User roles

Role assignments are stored in `public.user_roles` and loaded for the authenticated user's profile. The UI displays all assigned role values returned by the database. Role names and assignments are data-driven; route-level role authorization has not yet been completed. Administrators have database management permissions for profiles and roles as configured by the Supabase policies.

## Security implementation

- Supabase Auth is used for sign-in and sign-out.
- The Next.js proxy validates the current user with Supabase Auth and redirects unauthenticated requests to `/login`.
- Server-side data reads use the cookie-aware Supabase server client and the user's authenticated session.
- Browser-side authentication uses the existing Supabase browser client and publishable key.
- The application does not use a service-role key. Data access must continue to rely on authenticated requests and database RLS.
- Profile and role reads are scoped to the current user's Auth UUID. The configured policies allow users to read their own profile and role; administrators can manage profiles and roles.
- Customer and project visibility depends on the policies configured in the connected Supabase project. Do not treat UI navigation or displayed roles as authorization controls.

Database policies and Supabase project configuration are managed outside this repository; review them in the target environment before deployment.

## Database overview

The application currently reads these tables and columns:

| Table | Current application use | Columns used or available |
| --- | --- | --- |
| `profiles` | Current user's identity and Settings | `id`, `full_name`, `email`, `phone`, `is_active`, `created_at` |
| `user_roles` | Current user's assigned roles | `id`, `user_id`, `role` |
| `customers` | Customer directory, dashboard count, project customer names | `id`, `name`, `contact_person`, `email`, `phone`, `address`, `company_name`, `created_by`, `created_at` |
| `projects` | Project directory, dashboard count, recent projects | `id`, `project_code`, `name`, `customer_id`, `description`, `status`, `start_date`, `end_date`, `estimated_cost`, `created_by`, `created_at` |

`profiles.id` identifies the authenticated user. `user_roles.user_id` references `profiles.id`; `projects.customer_id` associates a project with a customer. No schema migrations are included in this application repository. Confirm the deployed schema and RLS policies before changing database-dependent code.

## Repository structure

```text
.
├── app/
│   ├── (workspace)/       # Authenticated dashboard and business module routes
│   │   ├── customers/     # Customer list route and loading state
│   │   ├── projects/      # Project list route and loading state
│   │   ├── finance/       # Coming Soon page
│   │   ├── materials/     # Coming Soon page
│   │   ├── reports/       # Coming Soon page
│   │   ├── sales-quotations/
│   │   ├── settings/      # Current user's profile and roles
│   │   └── tenders/       # Coming Soon page
│   ├── login/             # Sign-in page
│   ├── globals.css
│   └── layout.tsx         # Global layout and metadata
├── components/
│   ├── customers/         # Customer directory UI
│   ├── dashboard/         # Dashboard, shell, dialogs, search, and sample UI data
│   ├── modules/           # Shared Coming Soon page
│   ├── projects/          # Project directory UI
│   └── settings/          # Profile and role display
├── lib/supabase/          # Browser and cookie-aware server clients
├── public/                # Static assets
├── proxy.ts               # Authentication session gate
├── next.config.ts
├── package.json
└── README.md
```

## Getting started

### Requirements

- Node.js compatible with the installed Next.js 16 release
- npm
- A Supabase project with the required tables and RLS policies configured

### Installation

```bash
git clone https://github.com/Chiranth1349/Dexter-.git
cd Dexter-
npm install
```

### Environment configuration

Create `.env.local` in the repository root. Use values from the Supabase project settings; never commit this file.

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

These are the public project URL and publishable key expected by the existing client setup. Do not put a Supabase service-role key or other server secret in a `NEXT_PUBLIC_` variable or commit credentials to Git.

### Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The configured proxy sends unauthenticated requests to the login page. The application does not currently include an automated test script; TypeScript, lint, and production build checks are available:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Development roadmap

1. Agree and document the permissions matrix for all roles, then enforce authorization at server operations and through RLS.
2. Implement persistent create, update, and delete workflows for customer and project records where permitted.
3. Confirm database models and implement Sales & Quotations, Tenders, Materials, and Finance.
4. Connect Reports to verified business data and define the metrics they represent.
5. Replace sample search, sample activity, and local-only notification state with persisted, access-controlled data.
6. Add automated test coverage and document deployment configuration and operational checks.
