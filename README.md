# Gridline Technologies — Project Hub

**Infra Partner**

A centralized project and business management platform built to streamline customer management, project execution, sales operations, inventory, finance, and reporting.

[![Live Application](https://img.shields.io/badge/Live%20Application-Visit%20Website-2563EB?style=for-the-badge)](https://gridlinehub.vercel.app)
![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=for-the-badge&logo=supabase)

---

## Overview

Gridline Project Hub is an integrated business management application designed to bring essential business and project operations into a single workspace.

The platform provides tools for managing customers, projects, tasks, site visits, sales opportunities, quotations, tenders, materials, inventory, expenses, and operational reports.

Built using Next.js and Supabase, the application combines a responsive user interface with server-side authorization, database-backed workflows, and role-based access control.

**Live Application:** https://gridlinehub.vercel.app

## Key Features

### Project and Operations Management
- Customer directory and management.
- Project creation, tracking, and management.
- Task assignment, status tracking, and due-date monitoring.
- Site visit scheduling and tracking.
- Project-related operational workflows.

### Sales and Business Management
- Sales opportunity tracking and ownership management.
- Quotation creation with line items, tax calculations, and totals.
- Tender management with private PDF document uploads.
- Customer, project, and opportunity relationships.

### Materials and Inventory
- Material catalogue and warehouse management.
- Supplier and purchase-order management.
- Material requests and project allocations.
- Stock transfers and returns.
- Inventory consumption tracking.
- Immutable stock transaction ledger.

### Finance and Reporting
- Expense management.
- Interactive dashboard with operational KPIs.
- Cross-module reports and date-based filters.
- Protected CSV report exports.
- INR and USD display preferences with currency conversion.

### User Experience
- Responsive dashboard and workspace navigation.
- Global search and notifications.
- User profile and account settings.
- Light, AMOLED Black, and System appearance modes.
- Consistent loading, empty, error, and success states.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js 16, React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Backend | Next.js Server Actions and server-side application logic |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth, `@supabase/ssr` |
| File Storage | Supabase Storage |
| Charts | Recharts |
| Icons | Lucide React |
| Deployment | Vercel |
| Version Control | Git and GitHub |

## Application Modules

| Module | Description |
|---|---|
| Overview | Dashboard and operational KPIs |
| Customers | Customer information and management |
| Sales Opportunities | Sales pipeline and opportunity tracking |
| Quotations | Quotation creation and management |
| Tenders | Tender records and document management |
| Projects | Project planning and tracking |
| Tasks | Task assignment and progress tracking |
| Site Visits | Site visit records and operations |
| Materials & Inventory | Materials, warehouses, purchasing, and stock management |
| Finance | Expense management |
| Reports | Operational reporting and CSV exports |
| Settings | Profile, security, appearance, notifications, and workspace preferences |

## Role-Based Access Control

The application uses role-based permissions to control access to workspace operations.

Currently recognized roles include:

- **Administrator** — Full application permissions.
- **Sales Executive** — Sales-related operations according to assigned permissions.
- **Project Manager** — Project and task-related operations according to assigned permissions.
- **Accounts / Finance** — Finance-related operations according to assigned permissions.
- **Field Staff** — Assigned operational and field-related permissions.

Authorization is enforced through server-side permission checks and Supabase Row Level Security (RLS).

Application-level permissions supplement database policies rather than replacing them.

## Architecture

The application follows a modular architecture using Next.js App Router and Supabase.

```text
                  User Interface
                        |
                        v
                 Next.js App Router
                        |
             Authentication & Sessions
                        |
                        v
              Server-Side Authorization
                        |
                 Permission Checks
                        |
                        v
                  Supabase Client
                        |
             +----------+----------+
             |          |          |
             v          v          v
         PostgreSQL   Storage    Auth
             |
             v
       Row Level Security
```

## Project Structure

```text
app/
  (workspace)/
    customers/
    projects/
    tasks/
    site-visits/
    finance/
    sales-quotations/
    tenders/
    materials/
    reports/
    settings/
  login/

components/
  brand/
  dashboard/
  settings/

lib/
  auth/
  supabase/

public/
  brand/

supabase/
  proposed-migrations/

tests/

proxy.ts
```

### Important Directories

- `app/` — Application routes, pages, and server actions.
- `components/` — Shared interface and feature components.
- `components/brand/` — Centralized company branding.
- `lib/auth/` — Authentication, roles, and permission management.
- `lib/supabase/` — Supabase browser and server clients.
- `supabase/proposed-migrations/` — Reviewed database migration proposals.
- `tests/` — Automated application and authorization tests.

## Local Development Setup

### Prerequisites

- Node.js compatible with Next.js 16.
- npm.
- A Supabase project with the required database schema and policies.

### 1. Clone the Repository

```bash
git clone https://github.com/Chiranth1349/Dexter-.git
cd Dexter-
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env.local` file in the project root.

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

Use your own Supabase project credentials.

Never commit `.env.local` or private credentials to GitHub.

### 4. Start the Development Server

```bash
npm run dev
```

Open:

http://localhost:3000

## Testing and Validation

The project includes automated tests and development validation commands.

Run the following:

```bash
npm run typecheck
npm run lint
npm test
npm run build
git diff --check
```

The standard test suite is non-destructive.

An additional project-security integration test is opt-in and requires a disposable local database clone. Never run destructive test fixtures against a production Supabase project.

## Database and Deployment

The application uses Supabase for authentication, PostgreSQL data storage, and private document storage.

Database migrations are maintained separately under:

```text
supabase/proposed-migrations/
```

The application does not automatically apply database migrations during deployment.

Before enabling optional modules in a deployment:

1. Review the relevant migration.
2. Verify database schema and relationships.
3. Confirm grants and Row Level Security policies.
4. Verify Storage permissions where applicable.
5. Test workflows with the relevant user roles.
6. Validate the module before production release.

Production deployment is hosted on Vercel.

## Security Considerations

- Authentication is verified server-side.
- Protected workspace routes use session-aware authentication.
- Server actions enforce application permissions.
- Supabase Row Level Security provides database-level access control.
- Inactive or unauthorized profiles are denied workspace access.
- Tender documents use private storage and authenticated access.
- Private credentials must never be exposed through `NEXT_PUBLIC_` environment variables.
- The application does not require a Supabase service-role key for its normal application workflows.

## Contributors

Developed collaboratively as part of an engineering project.

- **Chiranth Mallikarjun** — Development, application integration, database workflows, security, testing, and deployment.
- **Aliya Jamshad** — Frontend development and project contributions.
- **Kavana Basavaraju** — Project development and implementation contributions.

## Deployment

The application is deployed using Vercel.

**Live Project:** https://gridlinehub.vercel.app

---

**Gridline Technologies — Infra Partner**

*Bringing project and business operations together in one workspace.*
