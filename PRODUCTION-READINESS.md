# Gridline Project Hub production readiness

Production approval is pending. The working tree includes existing module work across Sales, Quotations, Tenders, Inventory, Reports and Project 360.

## 1. Local application work

- Completed. Added repeatable npm test and typecheck commands. The suite has 54 tests, with 53 passing and the opt-in disposable database test skipped. Typecheck, lint and the production build pass.
- Pending. Exercise the core dashboard, customer, project, task, site-visit, expense and settings flows in a browser against a disposable environment. Verify keyboard navigation, mobile layout, error recovery and loading states.
- Completed. Added five core action regressions covering authorization denial, zero affected rows and successful deletion for customers, projects, tasks, site visits and expenses.
- Completed. Shared dialogs now skip hidden, inert and disabled controls when trapping keyboard focus, recover when the current control is no longer tabbable, and account for mobile bottom safe areas. Physical viewport and keyboard verification remains open.
- Completed. Reports has a default-off production build opt-in through `GRIDLINE_REPORTS_RELEASE=true`. Tests cover the build and server configuration, shared route/read/export gates, and development preview isolation. Use the setting when building an approved release artifact. Authenticated production-mode totals, source isolation and CSV output still need a disposable backend.
- Completed. Reports CSV export neutralizes formula-like text and preserves numeric amounts, commas, quotes and multiline fields. Two serializer tests cover these cases. Browser download and spreadsheet import checks remain open.
- Completed. Reports reads each source in ID order across API pages. A later-page failure retains already loaded rows and marks that report incomplete, suppressing its total and export. The regression covers a one-row API cap and a failure after the first page.
- Verified. The loopback production build served Login with HTTP 200 and redirected unauthenticated requests on 13 workspace and document routes to Login. Authenticated workflows, interactive viewport and keyboard checks, and real Auth, RLS and Storage behavior still need a disposable fixture environment.
- Completed. Sign-in blocks duplicate submissions and recovers from rejected authentication requests with an announced error. A mocked form test verifies failure, retry and navigation.
- Completed. Dashboard expense totals paginate beyond the API cap. Finance shows legacy expenses with no project for users already entitled to broad expense access, while preserving membership filters on scoped queries. A mocked Finance page test covers the case where no project exists.
- Prepared. The [demonstration walkthrough](DEMONSTRATION.md) covers linked records across modules, role handoffs, CSV and mobile keyboard checks.
- Completed. Expense and site-visit row shortcuts now leave keyboard activation of nested Edit and Delete buttons to those buttons. Browser verification remains open.
- Completed. Field Staff can reach the Finance route to record expenses on assigned projects and see their own records within that scope. Project Managers see read-only Customer and Site Visit controls, consistent with the extracted RLS policies. Mocked workflow and role tests passed. Authenticated browser and live RLS checks remain deferred.
- Completed. Project 360 links to Tasks, Site Visits and Finance with the current project preselected when it is present in the destination's authorized project list. Rendered navigation assertions passed.
- Completed. Quotation previews round each line and then round tax using the same rules as the proposal. A half-cent regression passed. Tender upload cleanup now runs after a transport exception and tells the user to check the document list when the outcome is uncertain. The mocked Storage regression passed.
- Completed. The desktop sidebar and mobile drawer share the same role-filtered navigation. Project 360 opens from the selected project's details dialog and its routes remain available. The localhost flags are development-only. Signed-in browser verification remains open.
- Completed. Quotations and Tenders withhold Create when setup or required data is unavailable. Inventory distinguishes missing or incompatible schema sources from other load errors. The approval package includes Quotations and Tenders, and the Tender preflight delimiter is corrected. The real database and Storage workflows remain unrehearsed.
- Completed. Settings includes profile, security, appearance, notifications, workspace settings, workspace overview and system information. Role management is out of the interface and the existing backend is retained. Non-administrator profile saves require the separate Settings profile RPC proposal. Verify hosted Auth behavior and mobile/desktop layouts with disposable accounts before sign-off.
- Completed. The currency selector defaults to INR and persists locally until the optional workspace currency migration adds an Administrator-managed shared preference. Screens use currency-aware formatting and Reports CSV keeps numeric values with a separate currency-code column. Tests cover browser-storage readback, permission and write scope, and rendered Finance, Quotations and Reports. Live shared persistence remains unrehearsed.
- Reviewed. Sales uses the existing opportunity table. Quotations uses the atomic `save_quotation` RPC, Tenders uses private Storage and Inventory uses the retry-safe `execute_inventory_workflow` RPC. Current local tests exercise action contracts with doubles. Live policy and integration verification remain open.

## 2. Database proposals ready for rehearsal

The [migration approval package](supabase/FINAL-MIGRATION-PACKAGE.md) gives the order, exact commands, recovery considerations and post-stage checks for Core Security, both in-place Sales patches and Inventory.

| Proposal | Local preparation and next step |
|---|---|
| Core Security | Use the consolidated active-profile helper and roster proposal. Verify existing direct own-row policy behavior against the intended deactivation rules. Rehearse all role combinations and project delete cascades. |
| Sales | Skip the foundation on the existing database. Rehearse the separate active-profile patch and the in-place hardening proposal. Check existing grants, any privileged writers, reference continuity and existing rows before approval. |
| Quotations | Verify opportunity, customer and project constraints and RPC grants. Rehearse atomic line-item replacement, retries, conflicting edits, totals and cross-owner access. |
| Tenders | Verify table and private Storage prerequisites. Exercise upload, download, metadata and failure cleanup across owners and roles. |
| Inventory | Revocation now targets exact routine signatures. Rehearse every workflow, grants, retry behavior, stock reconciliation and restrict-delete dependencies. |
| Reports | Verify source permissions and data contracts before enabling production access. The reports proposal creates no reporting tables. |

## 3. Evidence required for approval

- Reuse the confirmed postgres bypass and schema rights, Sales topology, empty Inventory routine check and single active Administrator candidate. Confirm that the candidate has a working session with administrator access.
- Request only missing result sets from the existing audit. Sections 2–4 cover effective role membership, grants and creator defaults. Section 5 identifies enabled DDL hooks. Sections 6–7 establish live legacy object collisions and baseline drift. Section 8 covers inactive profiles and incomplete project memberships.
- For Sales hardening, check named trigger/function availability against recent results, direct and inherited column write privileges, and any integrations that currently assign reference numbers or edit attribution. A table-level revoke alone leaves existing column grants intact.
- Inventory needs a signed-off determination of where legacy stock and history live. If present, reconcile against a dated opening snapshot before any ledger installation.

## 4. Integration and deployment

- Restore the verified backup or a sanitized equivalent to an approved disposable environment. Rehearse migration ordering there without the full Sales foundation. Capture pre/post schema, role matrix, failure and rollback evidence.
- Verify authenticated end-to-end workflows and direct API authorization with Administrator, Sales Executive, Project Manager, Finance, Field Staff, inactive, unassigned and anonymous cases as applicable. Include Storage, stock concurrency, quote retries and existing Sales data.
- Run lint, typecheck, all tests, a production build and a production-mode smoke test on the release revision. Confirm backup recovery, environment configuration, monitoring, response ownership and the approved rollout sequence.
- Obtain explicit approval for production changes. Apply reviewed changes in stages and verify each stage before enabling the corresponding module.
# Currency provenance and conversion

- Settings now offers Automatic and Manual USD/INR rate modes. Automatic reads the dated Frankfurter reference rate, refreshes after 24 hours, and retains the previous cached rate with a stale notice on failure. Manual accepts a positive finite rate, saves it in the existing browser preference storage, and overrides automatic conversion until switched back. The observation date and save/fetch time are shown separately. Manual rate persistence is per browser; a shared database preference would need separate approval and schema support.

- Implemented a student-project INR display conversion path. The workspace provider fetches a dated USD/INR reference rate from Frankfurter, caches the last valid response in browser storage, labels cached fallback as stale, and shows an unavailable state when no verified rate exists. Shared `useMoney` now converts INR database amounts to USD for module displays without writing amounts back.
- Reports display and CSV use the same rate. CSV includes original INR amount, displayed amount, selected currency, rate, and rate date. Settings shows the rate and observation date. Local tests, typecheck, lint, and a Reports-enabled build passed after this change.
- This path follows the newly stated INR-canonical project convention. Historical records whose original currency is genuinely unknown cannot be identified from the current schema. They require explicit review before their USD display can be asserted correct. The earlier multi-currency provenance proposal remains unapproved and was not applied.

- A central money utility now represents original amount and currency, validates sourced dated exchange rates, converts to INR or USD, rejects mixed-currency totals, and formats the stated currency.
- A local-only additive provenance proposal adds nullable original-currency fields and a rate snapshot table. Existing rows are not assigned a guessed currency. This proposal has not been applied.
- Existing screens and CSV exports still use the workspace currency as a display label for legacy values. Until original currencies are established and all queries, calculations, and exports use the central utility, cross-currency reporting is not verified and should not be described as converted.
