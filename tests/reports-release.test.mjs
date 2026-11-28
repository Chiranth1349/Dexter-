import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import * as permissions from "../lib/auth/permissions.ts";

const source = readFileSync(new URL("../app/(workspace)/reports/page.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
});
const evaluate = runInThisContext(`(function (require, exports) { ${outputText}\n})`);
const core = ["projects", "customers", "tasks", "site_visits", "expenses"];

function fixture({ results = {}, canExport = true } = {}) {
  const queried = [];
  const exports = {};
  const mocks = {
    "react/jsx-runtime": { jsx: (_component, props) => props },
    "next/server": { connection: async () => {} },
    "@/components/reports/report-center": { ReportCenter: () => {} },
    "@/lib/auth/permissions": {
      ...permissions,
      hasPermission: (roles, permission) =>
        permission === "reports:export" ? canExport : permissions.hasPermission(roles, permission),
    },
    "@/lib/auth/server": {
      requireRouteAccess: async (path) => {
        assert.equal(path, "/reports");
        if (permissions.isDeferredReleaseRoute(path)) throw new Error("release-deferred");
      },
      requireServerPermission: async (permission) => {
        assert.equal(permission, "reports:read");
        assert.equal(permissions.isDeferredReleasePermission(permission), false);
        return {
          roles: ["Administrator"],
          supabase: {
            from(table) {
              return { select: () => ({
                order(column) { assert.equal(column, "id"); return this; },
                limit(size) {
                  assert.equal(size, 250);
                  const read = async (cursor) => {
                    const result = results[table];
                    if (!cursor) queried.push(table);
                    if (typeof result === "function") return result(cursor);
                    return cursor ? { data: [], error: null } : result ?? { data: [], error: null };
                  };
                  return Object.assign({ then: (resolve, reject) => read().then(resolve, reject) }, {
                    gt(column, cursor) { assert.equal(column, "id"); return read(cursor); },
                  });
                },
              }) };
            },
          },
        };
      },
    },
  };
  evaluate((specifier) => {
    assert.ok(Object.hasOwn(mocks, specifier), specifier);
    return mocks[specifier];
  }, exports);
  return { run: exports.default, queried };
}

test("Reports sources remain independent of deferred modules and failed sources", async (t) => {
  const key = "NEXT_PUBLIC_SALES_OPPORTUNITIES_ENABLED";
  const previous = process.env[key];
  const tenderKey = "NEXT_PUBLIC_TENDERS_ENABLED";
  const previousTender = process.env[tenderKey];
  const inventoryKey = "NEXT_PUBLIC_INVENTORY_ENABLED";
  const previousInventory = process.env[inventoryKey];
  const reportsKey = "NEXT_PUBLIC_REPORTS_PREVIEW_ENABLED";
  const quotationsKey = "NEXT_PUBLIC_QUOTATIONS_ENABLED";
  const extra = [reportsKey, quotationsKey, "NODE_ENV"].map(key => [key, process.env[key]]);
  t.after(() => {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
    if (previousTender === undefined) delete process.env[tenderKey];
    else process.env[tenderKey] = previousTender;
    if (previousInventory === undefined) delete process.env[inventoryKey];
    else process.env[inventoryKey] = previousInventory;
    for (const [key, prior] of extra) {
      if (prior === undefined) delete process.env[key];
      else process.env[key] = prior;
    }
  });
  process.env[key] = "false";
  process.env[tenderKey] = "false";
  process.env[inventoryKey] = "false";
  process.env.NODE_ENV = "development";
  process.env[reportsKey] = "false";
  process.env[quotationsKey] = "false";
  const denied = fixture();
  await assert.rejects(denied.run(), /release-deferred/);
  assert.deepEqual(denied.queried, []);

  process.env.NODE_ENV = "production";
  process.env[reportsKey] = "true";
  const production = fixture();
  await assert.rejects(production.run(), /release-deferred/);
  assert.deepEqual(production.queried, []);

  process.env.NODE_ENV = "development";
  process.env[reportsKey] = "true";
  const coreOnly = fixture({
    canExport: false,
    results: {
      projects: { data: null, error: { code: "42501" } },
      customers: { data: [{ id: "customer", name: "Customer" }], error: null },
    },
  });
  const result = await coreOnly.run();
  assert.deepEqual(coreOnly.queried, core);
  assert.deepEqual(result.reportTypes, ["Projects", "Customers", "Tasks", "Site Visits", "Expenses"]);
  assert.deepEqual(result.sourceErrors, { Projects: "failed" });
  assert.equal(result.rows[0].report, "Customers");
  assert.equal(result.canExport, false);

  const cursors = [];
  const paged = await fixture({ results: {
    expenses(cursor) {
      cursors.push(cursor);
      if (!cursor) return { data: [{ id: "a", description: "First", amount: 10 }], error: null };
      if (cursor === "a") return { data: [{ id: "b", description: "Second", amount: 15 }], error: null };
      return { data: [], error: null };
    },
    tasks: (cursor) => cursor
      ? { data: null, error: { code: "42501" } }
      : { data: [{ id: "a", title: "Available task" }], error: null },
  } }).run();
  assert.deepEqual(cursors, [undefined, "a", "b"]);
  assert.equal(paged.rows.filter(row => row.report === "Expenses").reduce((sum, row) => sum + row.amount, 0), 25);
  assert.equal(paged.sourceErrors.Tasks, "failed");
  assert.ok(paged.rows.some(row => row.title === "Available task"));

  process.env[key] = "true";
  const sales = fixture({ results: { sales_opportunities: { data: null, error: { code: "PGRST205" } } } });
  const salesResult = await sales.run();
  assert.deepEqual(sales.queried, [...core, "sales_opportunities"]);
  assert.deepEqual(salesResult.reportTypes, [...result.reportTypes, "Sales Opportunities"]);
  assert.deepEqual(salesResult.sourceErrors, { "Sales Opportunities": "pending" });
  assert.equal(salesResult.canExport, true);

  process.env[key] = "false";
  process.env[tenderKey] = "true";
  const tenders = fixture();
  const tenderResult = await tenders.run();
  assert.deepEqual(tenders.queried, [...core, "tenders"]);
  assert.deepEqual(tenderResult.reportTypes, [...result.reportTypes, "Tenders"]);

  process.env[tenderKey] = "false";
  process.env[inventoryKey] = "true";
  const inventory = fixture();
  const ledgerResult = await inventory.run();
  assert.deepEqual(inventory.queried, [...core, "stock_transactions", "materials"]);
  assert.deepEqual(ledgerResult.reportTypes, [...result.reportTypes, "Inventory"]);

  process.env[inventoryKey] = "false";
  process.env[quotationsKey] = "true";
  const quotations = fixture();
  const quoteResult = await quotations.run();
  assert.deepEqual(quotations.queried, [...core, "quotations"]);
  assert.deepEqual(quoteResult.reportTypes, [...result.reportTypes, "Quotations"]);

  const sourceFlags = [
    [key, "Sales Opportunities", ["sales_opportunities"]],
    [quotationsKey, "Quotations", ["quotations"]],
    [tenderKey, "Tenders", ["tenders"]],
    [inventoryKey, "Inventory", ["stock_transactions", "materials"]],
  ];
  for (let mask = 0; mask < 2 ** (sourceFlags.length + 1); mask++) {
    const enabled = Boolean(mask & (1 << sourceFlags.length));
    process.env[reportsKey] = String(enabled);
    const selected = sourceFlags.filter(([flag], index) => {
      const active = Boolean(mask & (1 << index));
      process.env[flag] = String(active);
      return active;
    });
    const preview = fixture();
    if (!enabled) {
      await assert.rejects(preview.run(), /release-deferred/);
      assert.deepEqual(preview.queried, []);
      continue;
    }
    const rendered = await preview.run();
    assert.deepEqual(preview.queried, [...core, ...selected.flatMap(([, , tables]) => tables)]);
    assert.deepEqual(rendered.reportTypes, [...result.reportTypes, ...selected.map(([, label]) => label)]);
  }
});
