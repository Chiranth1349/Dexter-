# Gridline migration approval package

These files are the review candidates for the existing Gridline database. The full Sales foundation is excluded because the table already exists. Use an approved disposable target for the first run. Production approval is separate.

| Order | SQL file | Dependency and expected result |
|---|---|---|
| 1 | [Core Security](proposed-migrations/20261127_active_admin_helper.sql) | Existing helpers, RLS and named core policies. Restricts project deletion and roster writes to active Administrators and updates shared helpers. |
| 2 | [Sales active-profile](proposed-migrations/20261127_sales_active_profile.sql) | Existing Sales table, RLS, and the caller's profile-read access. Adds a restrictive gate to the existing Sales policies. |
| 3 | [Sales hardening in place](proposed-migrations/20261127_sales_existing_table_hardening.sql) | Existing Sales table, sequence, generator and update triggers. Moves reference generation to a before-insert trigger and restricts API write columns. |
| 4 | [Inventory](proposed-migrations/20261124_materials_inventory.sql) | Existing profile, role, project and member tables. Install after Core Security so roster writes are restricted before Inventory trusts membership. Requires a fresh ledger target or a separately reviewed legacy reconciliation. |
| 5 | [Quotations](proposed-migrations/20261124_quotations.sql) | Existing Sales table with `archived_at`, profile and customer keys, and the `projects(id, customer_id)` unique key. Installs quotations, line items, the revision and retry ledger, and `save_quotation(uuid,uuid,uuid,jsonb)`. |
| 6 | [Tenders](proposed-migrations/20261124_tenders.sql) | Existing customers, profiles and projects. Provision the private `gridline-tender-documents` bucket via the approved Storage interface first. Set the maximum to 921600 bytes and restrict MIME types to `application/pdf`. Confirm the Storage operation helpers and permissions to install the Storage policies. |

The Sales patches touch separate objects. The active-profile patch adds one policy. Hardening changes the reference default, insert trigger, generator and grants. It preserves the Sales policies and two existing update triggers. Running the policy first closes the active-profile gap before changing write privileges. Both files require fresh application to their expected baseline.

## Before authorizing a run

Use the existing audits and collect only missing evidence. Confirm a usable active Administrator, expected helper definitions and policy names, Sales caller access to its profile, candidate insert-trigger name availability, and Inventory relation, routine and legacy collisions. Confirm the actual migration role owns or can manage existing objects and will own the new definer functions.

Capture the current Sales generator, column default, reference sequence state, triggers, table and column ACLs, and inherited rights. The hardening file revokes table privileges on named roles and grants a column allowlist. Independently granted column rights and inherited privileges can survive. If they defeat the allowlist, stop and review their exact owners and recipients before approving any targeted revocation. Confirm that existing reference numbers will not collide with the next sequence values and identify integrations that supply references or edit attribution. Keep an approved recovery point and pause affected writes for cutover.

## Commands for the approved target

Run from the repository root in PowerShell with PostgreSQL client tools. Configure the approved connection as a libpq service named `gridline-approved` outside this repository. Supply credentials through your approved credential store. Inspect the connection identity and compare database, role and target host with the approved target before the first write.

```powershell
psql "service=gridline-approved" -X -v ON_ERROR_STOP=1 -c '\conninfo'
psql "service=gridline-approved" -X -v ON_ERROR_STOP=1 -c "select current_database(), current_user, current_setting('server_version');"
```

Run each line separately in order. Check that the process returned exit code zero and the transaction committed. Stop on any error or mismatch. Run the read-only verification file after each stage and assess only the objects expected at that stage.

```powershell
psql "service=gridline-approved" -X -v ON_ERROR_STOP=1 -f supabase/proposed-migrations/20261127_active_admin_helper.sql
psql "service=gridline-approved" -X -v ON_ERROR_STOP=1 -f supabase/proposed-migrations/20261127_sales_active_profile.sql
psql "service=gridline-approved" -X -v ON_ERROR_STOP=1 -f supabase/proposed-migrations/20261127_sales_existing_table_hardening.sql
psql "service=gridline-approved" -X -v ON_ERROR_STOP=1 -f supabase/proposed-migrations/20261124_materials_inventory.sql
psql "service=gridline-approved" -X -v ON_ERROR_STOP=1 -f supabase/proposed-migrations/20261124_quotations.sql
psql "service=gridline-approved" -X -v ON_ERROR_STOP=1 -f supabase/proposed-migrations/20261124_tenders.sql
# After each stage
psql "service=gridline-approved" -X -v ON_ERROR_STOP=1 -f supabase/verify-final-migrations.read-only.sql
```

Each migration manages its own transaction. A later failure leaves earlier commits in place. Record each result so recovery or resumption starts at the correct stage.

## Module-specific approval checks

Run the [module readiness queries](verify-module-backends.read-only.sql) before and after installation. Undefined relations or missing embedded foreign-key relationships can produce setup errors even when the parent table exists. An empty catalog check for Quotations or Tenders on the audited baseline is expected before installation. If a partial module already exists, compare it to the proposal before executing any file. The Quotations proposal supports only a fresh install or the exact original Quotations schema.

- Quotations must expose both tables for authorized reads and grant execution of the atomic save RPC. Verify create and edit with line items, retry deduplication, revision conflict, and cross-owner denial.
- Tenders must expose both tables and the bucket policies must cover download, upload, and removal. On the clone, use a real PDF and verify download and removal under the owner's session plus cross-owner denial. For recovery, pause writes and preserve both Storage objects and their metadata. Reconcile through the Storage API.
- Inventory must expose its catalogue and workflow tables, stock ledger, balance and allocation views, and `execute_inventory_workflow(text,uuid,jsonb)`. Verify a legitimate operation through the wrapper and verify direct ledger writes remain denied.

## Verification and recovery

- Review [catalog verification](verify-final-migrations.read-only.sql). On the disposable target use ordinary signed-in accounts to verify manager write denial, active Administrator access, inactive Sales denial, reference generation and column allowlists, plus Inventory grants, role and membership scope, concurrent receipts and retry deduplication.
- Compare Sales row counts and existing references while writes are paused. Confirm sample inserts generate unique references and the application can archive and restore. Validate Inventory balances against the agreed opening snapshot before enabling workflows.
- Core recovery uses the captured helper definitions and policy bodies. Restore them together and remove the newly added restrictive policies only under an approved incident decision. Previously allowed access can reopen.
- Sales recovery restores the captured generator, reference default and exact ACLs in one reviewed transaction, and removes the new assignment trigger and its function if their removal is approved. Keep the active-profile gate unless it is the diagnosed cause. Preserve assigned references and sequence progress. Sequence numbers consumed by failed writes can leave gaps.
- Inventory recovery starts by closing writes and preserving ledger and workflow receipts. Prefer a forward correction after any posting. Use a reviewed restore only after comparing unrelated writes made since the recovery point. Never reset or delete ledger history to force balances to match.
