# Gridline student project demonstration

Use a disposable Supabase project or clone populated with fictional records. Configure the app with that project's public URL and publishable key. Prepare an active Administrator, a Sales Executive, Project Manager, Finance user and Field Staff member. Assign each a matching profile and role, then assign the Field Staff account to the demo project. Keep sign-in credentials outside the repository.

## Main demonstration

1. Sign in as Administrator and open Dashboard. Create a customer and a project for that customer. Add a task with a due date, record a site visit, and enter an expense. Open the project detail and confirm those records appear alongside the linked customer.
2. Open Dashboard again. Follow a KPI into its filtered directory and compare the expense total with Reports for the same records. Apply a report date filter and download its CSV. Compare the row count and amounts to the visible report.
3. Open Sales Opportunities. Create an opportunity for the same customer and project, then change its stage. Archive it and restore it. In Quotations, link a quote with two line items to that opportunity and compare the persisted totals after reloading.
4. Open Tenders. Create a linked tender, attach a small fictional document, then download it. Verify that another Sales Executive cannot retrieve it.
5. In Inventory, create a material, supplier and warehouse. Approve and receive a purchase as Finance. Have assigned Field Staff request material, the assigned Project Manager approve it, and Finance issue it. Record consumption and confirm the updated project allocation in Project 360.
6. Sign in as Field Staff. Verify the assigned project is available and another project is denied. Sign out and open a protected route to demonstrate the authentication redirect.
7. Repeat a create flow at a narrow viewport with only the keyboard. Verify focus on dialog open, Tab and Shift+Tab wrapping, Escape, return focus, and access to submit with the mobile keyboard visible.

## Environment prerequisites

For localhost development, set the five module flags in an ignored `.env.development.local` file and restart `npm run dev` after changing them.

```dotenv
NEXT_PUBLIC_SALES_OPPORTUNITIES_ENABLED=true
NEXT_PUBLIC_QUOTATIONS_ENABLED=true
NEXT_PUBLIC_TENDERS_ENABLED=true
NEXT_PUBLIC_INVENTORY_ENABLED=true
NEXT_PUBLIC_REPORTS_ENABLED=true
```

The sidebar shows modules according to the signed-in account's roles. From Projects, select a record and choose **Open Project 360** in its details dialog. Pages that depend on missing database objects show their setup or unavailable states.

Enable optional modules only after their matching schema and grants have been rehearsed in the demo environment. Build Reports with `GRIDLINE_REPORTS_RELEASE=true`. On an existing Sales table, use the reviewed in-place proposal and active-profile policy. Keep the full Sales foundation out of that rollout. See the [readiness tracker](PRODUCTION-READINESS.md) for the remaining database gates and role checks.

If a disposable environment is unavailable, demonstrate the connected modules on an authorized test workspace and use the local test suite to show the optional module contracts. Label test doubles and pending integration explicitly.
