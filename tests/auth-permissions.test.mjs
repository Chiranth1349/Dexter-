import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  canAccessRoute,
  canReadAllCustomers,
  canReadAllProjects,
  hasPermission,
  isActiveProfile,
  needsProjectMembershipScope,
} from "../lib/auth/permissions.ts";

test("active profile check requires an explicit true value", () => {
  assert.equal(isActiveProfile({ is_active: true }), true);
  assert.equal(isActiveProfile({ is_active: false }), false);
  assert.equal(isActiveProfile({ is_active: null }), false);
  assert.equal(isActiveProfile(null), false);
});

test("only administrators have roster mutation and project deletion permissions", () => {
  const operations = ["project_members:create", "project_members:update", "project_members:delete", "projects:delete"];
  for (const operation of operations) {
    assert.equal(hasPermission(["Administrator"], operation), true);
    for (const role of ["Project Manager", "Accounts / Finance", "Field Staff", "Sales Executive"]) {
      assert.equal(hasPermission([role], operation), false, `${role} ${operation}`);
    }
    assert.equal(hasPermission(["Project Manager", "Accounts / Finance"], operation), false);
  }
  assert.equal(hasPermission(["Project Manager"], "projects:create"), true);
  assert.equal(hasPermission(["Project Manager"], "projects:update"), true);
  assert.equal(hasPermission(["Project Manager"], "tasks:update"), true);
  assert.equal(hasPermission(["Project Manager"], "inventory:review"), true);
  assert.equal(hasPermission(["Accounts / Finance"], "expenses:update"), true);
  assert.equal(hasPermission(["Field Staff"], "inventory:request"), true);
});

test("proposed core authorization requires active callers and gates both roster writes and cascade entry point", () => {
  const sql = readFileSync(new URL("../supabase/proposed-migrations/20261127_active_admin_helper.sql", import.meta.url), "utf8");
  for (const [name, source] of [["is_admin", "user_roles"], ["has_role", "user_roles"], ["is_project_member", "project_members"]]) {
    const definition = sql.split(`CREATE OR REPLACE FUNCTION public.${name}(`)[1]?.split("$function$;")[0];
    assert.ok(definition, name);
    assert.match(definition, /SECURITY DEFINER\s+SET search_path = ''/);
    assert.ok(definition.includes(`FROM public.${source}`));
    assert.match(definition, /JOIN public\.profiles AS p ON p\.id = \w+\.user_id/);
    assert.match(definition, /auth\.uid\(\)/);
    assert.match(definition, /p\.is_active IS TRUE/);
  }
  for (const [table, command] of [["project_members", "INSERT"], ["project_members", "UPDATE"], ["project_members", "DELETE"], ["projects", "DELETE"]]) {
    const policy = sql.split(`CREATE POLICY ${table}_active_admin_${command.toLowerCase()} ON public.${table}`)[1]?.split(";")[0];
    assert.ok(policy, `${table} ${command}`);
    assert.ok(policy.includes(`AS RESTRICTIVE FOR ${command} TO PUBLIC`));
    if (command !== "INSERT") assert.match(policy, /USING \(\(SELECT public\.is_admin\(\)\)\)/);
    if (command !== "DELETE") assert.match(policy, /WITH CHECK \(\(SELECT public\.is_admin\(\)\)\)/);
  }
  assert.match(sql, /BEGIN;/);
  assert.match(sql, /COMMIT;\s*$/);
});

test("Sales Executive receives approved customer and read-only project permissions", () => {
  const roles = ["Sales Executive"];
  assert.equal(hasPermission(roles, "customers:create"), true);
  assert.equal(hasPermission(roles, "customers:delete"), true);
  assert.equal(hasPermission(roles, "projects:read"), true);
  assert.equal(hasPermission(roles, "projects:update"), false);
  assert.equal(hasPermission(roles, "expenses:read"), false);
  assert.equal(hasPermission(roles, "sales_opportunities:create"), true);
  assert.equal(hasPermission(roles, "sales_opportunities:update"), true);
  assert.equal(hasPermission(roles, "sales_opportunities:delete"), false);
  assert.equal(hasPermission(roles, "quotations:create"), true);
  assert.equal(canAccessRoute(roles, "/sales-quotations"), true);
});

test("Administrator receives all approved permissions and routes", () => {
  const roles = ["Administrator"];
  assert.equal(hasPermission(roles, "user_roles:manage"), true);
  assert.equal(hasPermission(roles, "site_visits:delete"), true);
  assert.equal(canAccessRoute(roles, "/reports"), true);
  assert.equal(hasPermission(roles, "sales_opportunities:update"), true);
  assert.equal(hasPermission(roles, "sales_opportunities:delete"), true);
  assert.equal(hasPermission(roles, "tenders:delete"), true);
  assert.equal(hasPermission(roles, "stock_movements:create"), true);
  assert.equal(hasPermission(roles, "reports:export"), true);
});

test("Accounts / Finance is limited to expenses and the Finance route", () => {
  const roles = ["Accounts / Finance"];
  assert.equal(hasPermission(roles, "expenses:delete"), true);
  assert.equal(hasPermission(roles, "customers:read"), false);
  assert.equal(hasPermission(roles, "projects:read"), false);
  assert.equal(canAccessRoute(roles, "/finance"), true);
  assert.equal(canAccessRoute(roles, "/projects"), false);
});

test("Field Staff access is limited to assigned/read and own-write permissions", () => {
  const roles = ["Field Staff"];
  assert.equal(hasPermission(roles, "projects:read"), true);
  assert.equal(hasPermission(roles, "projects:update"), false);
  assert.equal(hasPermission(roles, "tasks:read"), true);
  assert.equal(hasPermission(roles, "expenses:create"), true);
  assert.equal(hasPermission(roles, "expenses:update"), false);
  assert.equal(canAccessRoute(roles, "/finance"), true);
  assert.equal(hasPermission(roles, "site_visits:update"), true);
  assert.equal(hasPermission(roles, "site_visits:delete"), false);
});

test("Project Manager can read expenses but cannot enter the general Finance module", () => {
  const roles = ["Project Manager"];
  assert.equal(hasPermission(roles, "customers:create"), false);
  assert.equal(hasPermission(roles, "site_visits:update"), false);
  assert.equal(hasPermission(roles, "expenses:read"), true);
  assert.equal(hasPermission(roles, "expenses:update"), false);
  assert.equal(canAccessRoute(roles, "/finance"), false);
  assert.equal(hasPermission(roles, "materials:read"), true);
  assert.equal(hasPermission(roles, "inventory:review"), true);
  assert.equal(hasPermission(roles, "inventory:issue"), false);
  assert.equal(hasPermission(roles, "reports:read"), false);
});

test("multiple roles union their permissions", () => {
  const salesAndPm = ["Sales Executive", "Project Manager"];
  assert.equal(hasPermission(salesAndPm, "customers:delete"), true);
  assert.equal(hasPermission(salesAndPm, "site_visits:delete"), false);

  const fieldAndFinance = ["Field Staff", "Accounts / Finance"];
  assert.equal(hasPermission(fieldAndFinance, "expenses:update"), true);
  assert.equal(hasPermission(fieldAndFinance, "site_visits:update"), true);
  assert.equal(canAccessRoute(fieldAndFinance, "/finance"), true);
  assert.equal(canReadAllCustomers(fieldAndFinance), false);
  assert.equal(canReadAllProjects(fieldAndFinance), false);
});

test("customer and project row scopes also combine as a role union", () => {
  assert.equal(canReadAllCustomers(["Sales Executive"]), false);
  assert.equal(canReadAllCustomers(["Sales Executive", "Accounts / Finance"]), false);
  assert.equal(canReadAllCustomers(["Sales Executive", "Project Manager"]), true);
  assert.equal(canReadAllProjects(["Field Staff"]), false);
  assert.equal(canReadAllProjects(["Field Staff", "Sales Executive"]), true);
});

test("dashboard project-scoped reads stay membership-scoped for mixed finance roles", () => {
  assert.equal(needsProjectMembershipScope(["Field Staff"]), true);
  assert.equal(needsProjectMembershipScope(["Accounts / Finance"]), false);
  assert.equal(needsProjectMembershipScope(["Accounts / Finance", "Field Staff"]), true);
  assert.equal(needsProjectMembershipScope(["Accounts / Finance", "Project Manager"]), false);
});

test("missing or unknown roles receive no route or operation permissions", () => {
  assert.equal(hasPermission([], "projects:read"), false);
  assert.equal(hasPermission(["Unknown Role"], "projects:read"), false);
  assert.equal(canAccessRoute([], "/"), false);
  assert.equal(canAccessRoute(["Field Staff"], "/customers"), false);
});

test("Finance and Field Staff permissions do not expose customer or project writes", () => {
  const roles = ["Accounts / Finance", "Field Staff"];
  assert.equal(hasPermission(roles, "expenses:create"), true);
  assert.equal(hasPermission(roles, "customers:read"), false);
  assert.equal(hasPermission(roles, "projects:update"), false);
});
