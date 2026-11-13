
# GRIDLINE – Business Management System

**Project Name:** Dexter-  
**Organization:** Gridline Technologies  
**Project Type:** Sales and Project Management System

## Project Overview

GRIDLINE is a web-based Business Management System designed for Gridline Technologies to streamline and manage business operations, including sales, customer management, project tracking, quotations, tenders, materials and finance.

The system aims to provide a centralized platform for managing business activities efficiently.

## Technology Stack

- **Frontend:** Next.js
- **Programming Language:** TypeScript
- **Styling:** CSS
- **Backend / Database:** Supabase
- **Authentication:** Supabase Auth
- **Version Control:** Git and GitHub

## Current Project Structure

```text
gridline-app/
├── app/
│   ├── login/
│   │   └── page.tsx
│   ├── favicon.ico
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── lib/
│   └── supabase/
│       ├── client.ts
│       └── server.ts
├── public/
├── .gitignore
├── package.json
├── next.config.ts
└── tsconfig.json
```

## Current Development Progress

- Next.js application initialized.
- Supabase project configured and connected.
- Supabase client and server utilities created.
- Login page UI implemented.
- Supabase email and password authentication integrated.
- User profiles and role management configured.
- Administrator role assigned and verified in the database.
- GitHub version control configured.

## Planned Modules

1. Dashboard
2. Customer Management
3. Sales and Quotations
4. Tender Management
5. Project Management
6. Materials Management
7. Finance Management
8. Reports and Analytics
9. User and Role Management

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/Chiranth1349/Dexter-.git
cd Dexter-/gridline-app
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env.local` file in the project root.

Add your Supabase credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

### 4. Run the Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Version Control

The project is maintained using Git and GitHub.

**Repository:** https://github.com/Chiranth1349/Dexter-

## Project Status

**Status:** Under Development

**Organization:** Gridline Technologies
