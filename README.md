
# Dexter – Gridline Technologies

## Sales and Project Management System

A centralized business management application developed for Gridline Technologies as part of an academic industry-collaboration project.

### Project Overview

The system aims to digitize and streamline business operations through a centralized platform for managing:

- Customer information
- Sales quotations and tenders
- Project progress and tracking
- Site visit reports
- Material usage and manpower allocation
- Purchase records
- Cost estimation and financial analysis
- Invoices and business reports

### Technology Stack

| Component | Technology |
|---|---|
| Frontend | Next.js 16 |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Backend | Supabase |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| Version Control | Git and GitHub |

### Current Features

- Initial business dashboard UI
- Employee login interface
- Supabase project configuration
- Initial database schema
- Administrator profile and role assignment

### Project Structure

```text
gridline-app/
├── app/
│   ├── login/
│   ├── layout.tsx
│   ├── page.tsx
│   └── globals.css
├── lib/
│   └── supabase/
├── public/
├── .env.local
└── package.json
```

Note: `.env.local` contains local credentials and must never be committed.

### Getting Started

Clone the repository:

```bash
git clone https://github.com/Chiranth1349/Dexter-.git
```

Navigate to the application:

```bash
cd Dexter-/gridline-app
```

Install dependencies:

```bash
npm install
```

Create a `.env.local` file in the `gridline-app` directory:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
```

Start the development server:

```bash
npm run dev
```

Open http://localhost:3000 in your browser.

### Development Status

The project is under active development. Authentication integration, role-based access control, business modules, database integration and deployment are ongoing tasks.

### Project Identity

**Repository:** Dexter-

**Application:** Gridline

**Organization:** Gridline Technologies
