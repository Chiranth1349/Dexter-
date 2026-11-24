import assert from "node:assert/strict";
import test from "node:test";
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

test("Sales Executive receives approved customer and read-only project permissions", () => {
  const roles = ["Sales Executive"];
  assert.equal(hasPermission(roles, "customers:create"), true);
  assert.equal(hasPermission(roles, "customers:delete"), true);
  assert.equal(hasPermission(roles, "projects:read"), true);
  assert.equal(hasPermission(roles, "projects:update"), false);
  assert.equal(hasPermission(roles, "expenses:read"), false);
  assert.equal(hasPermission(roles, "sales_opportunities:create"), true);
  assert.equal(hasPermission(roles, "sales_opportunities:delete"), true);
  assert.equal(hasPermission(roles, "quotations:create"), true);
  assert.equal(canAccessRoute(roles, "/sales-quotations"), true);
});

test("Administrator receives all approved permissions and routes", () => {
  const roles = ["Administrator"];
  assert.equal(hasPermission(roles, "user_roles:manage"), true);
  assert.equal(hasPermission(roles, "site_visits:delete"), true);
  assert.equal(canAccessRoute(roles, "/reports"), true);
  assert.equal(hasPermission(roles, "sales_opportunities:update"), true);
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
  assert.equal(hasPermission(roles, "site_visits:update"), true);
  assert.equal(hasPermission(roles, "site_visits:delete"), false);
});

test("Project Manager can read expenses but cannot enter the general Finance module", () => {
  const roles = ["Project Manager"];
  assert.equal(hasPermission(roles, "expenses:read"), true);
  assert.equal(hasPermission(roles, "expenses:update"), false);
  assert.equal(canAccessRoute(roles, "/finance"), false);
  assert.equal(hasPermission(roles, "materials:read"), false);
  assert.equal(hasPermission(roles, "reports:read"), false);
});

test("multiple roles union their permissions", () => {
  const salesAndPm = ["Sales Executive", "Project Manager"];
  assert.equal(hasPermission(salesAndPm, "customers:delete"), true);
  assert.equal(hasPermission(salesAndPm, "site_visits:delete"), true);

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
