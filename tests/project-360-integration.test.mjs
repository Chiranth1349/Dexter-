import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as jsxRuntime from "react/jsx-runtime";
import * as permissions from "../lib/auth/permissions.ts";
import { moneyFormatter } from "../lib/settings/currency.ts";

// Supabase/PostgreSQL UUIDs are not required to carry RFC version/variant bits.
// This mirrors the deterministic project IDs used by the deployed workspace.
const projectId = "20000000-0000-0000-0000-000000000001";
const actor = "00000000-0000-4000-8000-000000000002";
const customerId = "00000000-0000-4000-8000-000000000003";
const materialId = "00000000-0000-4000-8000-000000000004";
const params = { params: Promise.resolve({ id: projectId }) };
const project = { id: projectId, name: "Fixture project", customer_id: customerId, estimated_cost: null };
const flags = {
  sales: "NEXT_PUBLIC_SALES_OPPORTUNITIES_ENABLED",
  quotations: "NEXT_PUBLIC_QUOTATIONS_ENABLED",
  tenders: "NEXT_PUBLIC_TENDERS_ENABLED",
  materials: "NEXT_PUBLIC_INVENTORY_ENABLED",
};

function flagFixture(t) {
  const saved = Object.values(flags).map(key => [key, process.env[key]]);
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  return (...active) => {
    for (const [module, key] of Object.entries(flags)) process.env[key] = active.includes(module) ? "true" : "false";
  };
}

function compile(path, exportName = "default") {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const evaluate = runInThisContext(`(function (require, exports) { ${outputText}\n})`);
  return (mocks) => {
    const exports = {};
    evaluate(name => {
      assert.ok(Object.hasOwn(mocks, name), name);
      return mocks[name];
    }, exports);
    return exports[exportName];
  };
}

const compileProject = compile("../app/(workspace)/projects/[id]/page.tsx");
const compileQuotations = compile("../app/(workspace)/sales-quotations/page.tsx");
const compileView = compile("../components/projects/project-360.tsx", "Project360");

function fixture({ roles = ["Administrator"], member = true, results = {} } = {}) {
  const queries = [];
  const supabase = {
    from(table) {
      const call = { table, filters: {}, select: "" };
      queries.push(call);
      const result = () => {
        if (table === "project_members" && call.filters.user_id) {
          return { data: member ? { project_id: projectId } : null, error: null };
        }
        return results[table] ?? { data: table === "projects" && call.filters.id ? project : [], error: null };
      };
      const query = {
        select(values) { call.select = values; return query; },
        eq(key, value) { call.filters[key] = value; return query; },
        in(key, value) { call.filters[key] = value; return query; },
        order() { return query; },
        async maybeSingle() {
          if (table === "customers" && !results.customers) return { data: null, error: null };
          return result();
        },
        then(resolve) { resolve(result()); },
      };
      return query;
    },
  };
  const context = { supabase, user: { id: actor }, roles };
  const mocks = {
    "react/jsx-runtime": {
      jsx: (type, props) => type === "div" ? props : props.data ?? { type, ...props },
      jsxs: (_type, props) => props,
    },
    "next/server": { connection: async () => {} },
    "next/navigation": {
      notFound: () => { throw new Error("not-found"); },
      redirect: path => { throw new Error(path); },
    },
    "@/components/projects/project-360": { Project360: "Project360" },
    "@/components/sales/opportunity-list": { OpportunityList: "OpportunityList" },
    "@/components/sales/quotation-list": { QuotationList: "QuotationList" },
    "@/lib/auth/permissions": permissions,
    "@/lib/auth/server": {
      async requireServerPermission(permission) {
        assert.equal(permission, "projects:read");
        assert.ok(permissions.hasPermission(roles, permission));
        return context;
      },
      async requireRouteAccess(route) {
        assert.equal(route, "/sales-quotations");
        if (permissions.isDeferredReleaseRoute(route)) throw new Error("release-deferred");
        return context;
      },
    },
  };
  return { run: () => compileProject(mocks)(params), quotePage: () => compileQuotations(mocks)(), queries };
}

test("Project 360 queries core data and each optional source independently", async t => {
  const enable = flagFixture(t);
  const core = ["projects", "customers", "project_members", "tasks", "site_visits", "expenses"];
  const sources = [
    ["sales", ["sales_opportunities"]],
    ["quotations", ["quotations"]],
    ["tenders", ["tenders"]],
    ["materials", ["stock_transactions", "material_requests", "inventory_project_allocation"]],
  ];
  for (let mask = 0; mask < 2 ** sources.length; mask++) {
    const selected = sources.filter((_, index) => mask & (1 << index));
    const modules = selected.map(([module]) => module);
    const tables = selected.flatMap(([, sourceTables]) => sourceTables);
    enable(...modules);
    const setup = fixture();
    const data = await setup.run();
    assert.deepEqual(setup.queries.map(row => row.table).sort(), [...core, ...tables].sort());
    assert.deepEqual(Object.keys(data.releases).filter(key => data.releases[key]), modules);
    assert.equal(data.errors.core, false);
    for (const query of setup.queries.filter(row => [...tables, "tasks", "site_visits", "expenses"].includes(row.table))) {
      assert.equal(query.filters.project_id, projectId);
    }
  }
});

test("Project 360 applies customer and commercial ownership independently of project access", async t => {
  flagFixture(t)("sales", "quotations", "tenders", "materials");
  const sales = fixture({ roles: ["Sales Executive"] });
  const result = await sales.run();
  for (const table of ["sales_opportunities", "quotations", "tenders"]) {
    assert.deepEqual(sales.queries.find(row => row.table === table).filters, { project_id: projectId, owner_id: actor });
  }
  assert.deepEqual(sales.queries.find(row => row.table === "customers").filters, { id: customerId, created_by: actor });
  assert.equal(result.access.expenses, false);
  assert.equal(sales.queries.some(row => ["expenses", "site_visits", "stock_transactions"].includes(row.table)), false);

  const field = fixture({ roles: ["Field Staff"], member: false });
  await assert.rejects(field.run(), /reason=unauthorized/);
  assert.deepEqual(field.queries.map(row => row.table), ["project_members"]);

  const mixed = fixture({ roles: ["Sales Executive", "Field Staff"], member: false });
  const mixedResult = await mixed.run();
  assert.equal(mixedResult.access.materials, false);
  assert.equal(mixed.queries.some(row => row.table === "stock_transactions"), false);
});

test("Project 360 preserves successful material sources and reads balance views only", async t => {
  flagFixture(t)("materials");
  const results = {
    stock_transactions: { data: null, error: { code: "42501" } },
    material_requests: { data: [{ id: projectId, status: "Pending", material_request_items: [{ id: actor, material_id: materialId }] }], error: null },
    inventory_project_allocation: { data: [{ issue_transaction_id: actor, material_id: materialId, remaining: 1 }], error: null },
    materials: { data: [{ id: materialId, name: "Material", low_stock_threshold: 5 }], error: null },
    inventory_material_summary: { data: [{ material_id: materialId, available_quantity: 3 }], error: null },
  };
  const setup = fixture({ results });
  const data = await setup.run();
  assert.equal(data.errors.materials, "error");
  assert.equal(data.errors.materialRequests, null);
  assert.equal(data.materialRequests[0].material.name, "Material");
  assert.equal(data.materialAllocations[0].remaining, 1);
  assert.equal(data.lowStockMaterials[0].available_quantity, 3);
  assert.equal(setup.queries.filter(row => row.table === "stock_transactions").length, 1);

  const field = fixture({ roles: ["Field Staff"], results });
  assert.equal((await field.run()).lowStockMaterials.length, 0);
  assert.equal(field.queries.some(row => row.table === "inventory_material_summary"), false);

  const Placeholder = () => null;
  const View = compileView({
    "react/jsx-runtime": jsxRuntime,
    "next/link": { default: ({ children, ...props }) => createElement("a", props, children) },
    "lucide-react": new Proxy({}, { get: () => Placeholder }),
    "@/components/ui/page-heading": { PageHeading: Placeholder },
    "@/components/dashboard/project-table": { StatusBadge: Placeholder },
    "@/components/settings/workspace-currency": { useMoney: () => moneyFormatter("INR") },
  });
  const markup = renderToStaticMarkup(createElement(View, { data }));
  for (const route of ["/tasks", "/site-visits", "/finance"]) {
    assert.ok(markup.includes(`href="${route}?project=${projectId}"`), route);
  }
  assert.match(markup, /Some inventory sources are unavailable/);
  assert.match(markup, /1 remaining/);
  assert.match(markup, /Stock movements: Data unavailable/);
  assert.doesNotMatch(markup, /Sales opportunities|Quotations|Submission deadline/);
});

test("Quotations preview never reads the Sales table with Sales disabled", async t => {
  const enable = flagFixture(t);
  enable("sales");
  const denied = fixture();
  await assert.rejects(denied.quotePage(), /release-deferred/);
  assert.deepEqual(denied.queries, []);

  enable("quotations");
  const preview = fixture({ roles: ["Sales Executive"] });
  assert.equal((await preview.quotePage()).type, "QuotationList");
  assert.deepEqual(preview.queries.map(row => row.table), ["customers", "quotations", "projects"]);
  assert.equal(preview.queries.find(row => row.table === "quotations").filters.owner_id, actor);

  enable("quotations", "sales");
  const integrated = fixture();
  assert.equal((await integrated.quotePage()).type, "QuotationList");
  assert.ok(integrated.queries.some(row => row.table === "sales_opportunities"));
  assert.ok(!integrated.queries.some(row => row.table === "profiles"));
});
