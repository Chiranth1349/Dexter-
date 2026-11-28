import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import * as permissions from "../lib/auth/permissions.ts";
import * as statuses from "../lib/statuses.ts";

function load(path, dependencies) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  runInThisContext(`(function (require, exports) { ${outputText}\n})`)((name) => {
    assert.ok(Object.hasOwn(dependencies, name), name);
    return dependencies[name];
  }, exports);
  return exports;
}

const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const id = "00000000-0000-4000-8000-000000000003";
const input = {
  customer_id: owner, project_id: "", title: "Opportunity", description: "",
  stage: "Lead", estimated_value: 10, probability: 20, expected_close_date: "",
};

function fixture(role, { active = true, rowOwner = owner, projectCustomer = owner } = {}) {
  const writes = [];
  const row = { id, owner_id: rowOwner, archived_at: null };
  const supabase = {
    auth: { getUser: async () => ({ data: { user: { id: owner } } }) },
    from(table) {
      const filters = {};
      let mutation;
      const query = {
        select: () => query,
        eq(key, value) { filters[key] = value; return query; },
        is(key, value) { return query.eq(key, value); },
        limit: async () => ({ data: [] }),
        insert: async (value) => { writes.push(value); return {}; },
        update(value) { mutation = value; return query; },
        delete() { mutation = "delete"; return query; },
        then(resolve) { resolve({ data: [{ role }] }); },
        async maybeSingle() {
          if (table === "profiles") return { data: { is_active: active } };
          if (table === "customers") return { data: { id: owner } };
          if (table === "projects") return { data: { id, customer_id: projectCustomer } };
          if (Object.entries(filters).some(([key, value]) => row[key] !== value)) return { data: null };
          writes.push(mutation);
          if (typeof mutation === "object") Object.assign(row, mutation);
          return { data: { id } };
        },
      };
      return query;
    },
  };
  const auth = load("../lib/auth/server.ts", {
    "server-only": {},
    react: { cache: (fn) => fn },
    "next/navigation": { redirect: (path) => { throw new Error(path); } },
    "@/lib/auth/permissions": permissions,
    "@/lib/supabase/server": { createClient: async () => supabase },
  });
  const actions = load("../app/(workspace)/sales-quotations/actions.ts", {
    "@/lib/statuses": statuses,
    "@/lib/auth/server": auth,
  });
  return { ...auth, ...actions, writes, row };
}

test("Every server permission rejects an inactive or NULL-active profile", async () => {
  for (const active of [false, null]) {
    const inactive = fixture("Administrator", { active });
    await assert.rejects(inactive.requireActiveUser(), /reason=inactive/);
    for (const permission of permissions.APP_PERMISSIONS) {
      await assert.rejects(inactive.requireServerPermission(permission), { status: 403 });
    }
    assert.deepEqual(inactive.writes, []);
  }
});

test("Reports preview passes the real route and permission guards only in development", async t => {
  const inputKey = "NEXT_PUBLIC_REPORTS_ENABLED";
  const resolvedKey = "NEXT_PUBLIC_REPORTS_PREVIEW_ENABLED";
  const saved = [inputKey, resolvedKey, "NODE_ENV"].map(name => [name, process.env[name]]);
  t.after(() => {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  const devPhase = "phase-development-server";
  const config = load("../next.config.ts", {
    "next/constants": { PHASE_DEVELOPMENT_SERVER: devPhase },
  }).default;
  const admin = fixture("Administrator");
  process.env.NODE_ENV = "development";
  delete process.env[inputKey];
  process.env[resolvedKey] = config(devPhase).env[resolvedKey];
  assert.equal(process.env[resolvedKey], "false");
  await assert.rejects(admin.requireRouteAccess("/reports"), /release-deferred/);

  process.env[inputKey] = "true";
  process.env[resolvedKey] = config(devPhase).env[resolvedKey];
  assert.equal(process.env[resolvedKey], "true");
  assert.equal(config("phase-production-build").env[resolvedKey], "false");
  await admin.requireRouteAccess("/reports");
  await admin.requireServerPermission("reports:read");
  await admin.requireServerPermission("reports:export");
  const sales = fixture("Sales Executive");
  await assert.rejects(sales.requireRouteAccess("/reports"), /reason=unauthorized/);
  await assert.rejects(sales.requireServerPermission("reports:export"), { status: 403 });
  await assert.rejects(fixture("Administrator", { active: false }).requireRouteAccess("/reports"), /reason=inactive/);

  process.env.NODE_ENV = "production";
  await assert.rejects(admin.requireRouteAccess("/reports"), /release-deferred/);
  await assert.rejects(admin.requireServerPermission("reports:read"), { status: 403 });
  await assert.rejects(admin.requireServerPermission("reports:export"), { status: 403 });
});

test("Sales release enforces direct route and action access independently from Quotations", async (t) => {
  const flag = "NEXT_PUBLIC_SALES_OPPORTUNITIES_ENABLED";
  const previous = process.env[flag];
  t.after(() => {
    if (previous === undefined) delete process.env[flag];
    else process.env[flag] = previous;
  });
  process.env[flag] = "false";
  const admin = fixture("Administrator", { rowOwner: other });
  await assert.rejects(admin.requireRouteAccess("/sales-opportunities"), /release-deferred/);
  assert.equal((await admin.createOpportunity(input)).ok, false);

  process.env[flag] = "true";
  await admin.requireRouteAccess("/sales-opportunities");
  await assert.rejects(admin.requireRouteAccess("/sales-quotations"), /release-deferred/);
  await assert.rejects(admin.requireServerPermission("quotations:create"), { status: 403 });
  assert.equal((await admin.createOpportunity({ ...input, owner_id: other })).ok, true);
  assert.equal(admin.writes[0].owner_id, owner);
  assert.equal((await admin.updateOpportunity(id, { ...input, owner_id: owner, opportunity_number: "forged" })).ok, true);
  assert.equal(admin.row.owner_id, other);
  assert.equal(Object.hasOwn(admin.writes[1], "opportunity_number"), false);
  assert.equal((await admin.setOpportunityArchived(id, true)).ok, true);
  assert.equal((await admin.setOpportunityArchived(id, false)).ok, true);
  assert.equal((await admin.deleteOpportunity(id)).ok, true);

  const sales = fixture("Sales Executive");
  await sales.requireRouteAccess("/sales-opportunities");
  assert.equal((await sales.createOpportunity(input)).ok, true);
  assert.equal((await sales.updateOpportunity(id, input)).ok, true);
  assert.equal((await sales.setOpportunityArchived(id, true)).ok, true);
  assert.ok(sales.row.archived_at);
  assert.equal((await sales.updateOpportunity(id, input)).ok, false);
  assert.equal((await sales.setOpportunityArchived(id, false)).ok, true);
  assert.equal(sales.row.archived_at, null);
  assert.equal((await sales.deleteOpportunity(id)).ok, false);

  const crossOwner = fixture("Sales Executive", { rowOwner: other });
  assert.equal((await crossOwner.updateOpportunity(id, input)).ok, false);
  assert.equal((await crossOwner.setOpportunityArchived(id, true)).ok, false);
  assert.equal((await crossOwner.setOpportunityArchived(id, false)).ok, false);
  assert.deepEqual(crossOwner.writes, []);

  const inactive = fixture("Administrator", { active: false });
  await assert.rejects(inactive.requireRouteAccess("/sales-opportunities"), /inactive/);
  assert.equal((await inactive.createOpportunity(input)).ok, false);
  assert.equal((await inactive.deleteOpportunity(id)).ok, false);
  assert.deepEqual(inactive.writes, []);

  const finance = fixture("Accounts / Finance");
  await assert.rejects(finance.requireRouteAccess("/sales-opportunities"), /unauthorized/);
  assert.equal((await finance.updateOpportunity(id, input)).ok, false);

  const mismatch = fixture("Sales Executive", { projectCustomer: other });
  assert.match((await mismatch.createOpportunity({ ...input, project_id: id })).message, /must belong/);
  assert.match((await mismatch.updateOpportunity(id, { ...input, project_id: id })).message, /must belong/);
  assert.deepEqual(mismatch.writes, []);
});
