import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import * as permissions from "../lib/auth/permissions.ts";
import * as workflow from "../lib/inventory/workflows.ts";
import { submitPendingInventoryWorkflow } from "../lib/inventory/pending-workflow.ts";

function load(path, modules) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  runInThisContext(`(function (require, exports) { ${outputText}\n})`)(name => {
    assert.ok(Object.hasOwn(modules, name), name);
    return modules[name];
  }, exports);
  return exports;
}

const id = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const line = { material_id: other, quantity: "1.125", unit_cost: "9.99" };

test("balance pagination provides a stable continuation and handles an API cap", () => {
  const { balancePage, parseBalanceCursor } = load("../lib/inventory/pagination.ts", { "./workflows": workflow });
  const rows = Array.from({ length: 101 }, (_, index) => ({
    warehouse_id: id,
    material_id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  }));
  const page = balancePage(rows, 101);
  assert.deepEqual(page.rows, rows.slice(0, 100));
  assert.deepEqual(parseBalanceCursor(page.next), { warehouse: id, material: rows[99].material_id });
  assert.ok(balancePage(rows.slice(0, 10), 101).next);
  assert.equal(balancePage(rows.slice(100), 1).next, null);
  assert.equal(parseBalanceCursor(`${id}.or(sql)`), null);
});

test("catalogue pagination advances by actual results and propagates later failures", async () => {
  const { readAllInventoryRows } = load("../lib/inventory/pagination.ts", { "./workflows": workflow });
  const offsets = [];
  const read = async from => {
    offsets.push(from);
    return { data: [from], count: 3, error: null };
  };
  assert.deepEqual(await readAllInventoryRows(read), { data: [0, 1, 2], error: null });
  assert.deepEqual(offsets, [0, 1, 2]);
  const error = { code: "42501" };
  assert.deepEqual(await readAllInventoryRows(from => from ? { data: null, error, count: null } : read(from)), { data: null, error });
});

test("lost responses retain the original actor, payload and ID across reloads", async () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const calls = [];
  const base = { actor: id, storage, lock: (_key, run) => run(), newId: () => other };
  const draft = { operation: "request", input: { p_project: id }, lines: [line] };
  await assert.rejects(submitPendingInventoryWorkflow({ ...base, draft, send: async pending => {
    calls.push(pending);
    throw Error("Response lost");
  } }), /Response lost/);
  const send = async pending => { calls.push(pending); return { ok: true }; };
  assert.equal((await submitPendingInventoryWorkflow({ ...base, draft: { ...draft, lines: [] }, send })).ok, false);
  assert.equal((await submitPendingInventoryWorkflow({ ...base, actor: other, send })).ok, false);
  assert.equal((await submitPendingInventoryWorkflow({ ...base, send })).ok, true);
  assert.deepEqual(calls, [{ ...draft, id: other }, { ...draft, id: other }]);
  assert.equal(values.size, 0);
  const rejected = await submitPendingInventoryWorkflow({ ...base, draft, send: async () => ({ ok: false, rejected: true, message: "Invalid" }) });
  assert.equal(rejected.ok, false);
  assert.equal(values.size, 0);
});

test("concurrent workflow submissions send only once and storage failures send nothing", async () => {
  const entries = new Map();
  const storage = { getItem: k => entries.get(k), setItem: (k, v) => entries.set(k, v), removeItem: k => entries.delete(k) };
  let busy = false;
  const lock = async (_key, run) => {
    if (busy) return { ok: false, message: "Busy" };
    busy = true;
    try { return await run(); } finally { busy = false; }
  };
  let finish;
  let sends = 0;
  const args = {
    actor: id, draft: { operation: "request", input: {}, lines: [] }, storage, lock, newId: () => other,
    send: () => { sends++; return new Promise(resolve => { finish = resolve; }); },
  };
  const first = submitPendingInventoryWorkflow(args);
  assert.equal((await submitPendingInventoryWorkflow(args)).ok, false);
  finish({ ok: true });
  assert.equal((await first).ok, true);
  await assert.rejects(submitPendingInventoryWorkflow({ ...args, storage: { ...storage, setItem() { throw Error("Unavailable"); } } }), /Unavailable/);
  assert.equal(sends, 1);
});

test("proposed SQL preflights every named object and uses actor-scoped receipts", () => {
  const sql = readFileSync(new URL("../supabase/proposed-migrations/20261124_materials_inventory.sql", import.meta.url), "utf8");
  const preflight = sql.slice(0, sql.indexOf("CREATE TABLE"));
  for (const [, object] of sql.matchAll(/^CREATE (?:UNIQUE )?(?:TABLE|VIEW|SEQUENCE|INDEX) (?:public\.)?(\w+)/gm)) {
    assert.ok(preflight.includes(`'${object}'`), object);
  }
  const functions = [...sql.matchAll(/^CREATE FUNCTION public\.(\w+)\(([^)]*)\)/gm)];
  assert.equal(functions.length, 28);
  for (const [, name, args] of functions) {
    const types = args.trim().split(",").filter(Boolean).map(arg => arg.trim().split(/\s+/)[1]);
    assert.ok(preflight.includes(`'${name}(${types.join(",")})'`), name);
  }
  assert.match(preflight, /'material_stock_movements', 'stock_movements'/);
  assert.match(sql, /UNIQUE \(created_by, receipt_key\)/);
  assert.match(sql, /PRIMARY KEY \(actor_id, request_id\)/);
  assert.match(sql, /ON CONFLICT \(actor_id, request_id\) DO NOTHING/);
  assert.match(sql, /ERRCODE = 'PT409'/);
});
function fixture(role, active = true) {
  const calls = [];
  const supabase = {
    auth: { getUser: async () => ({ data: { user: { id } } }) },
    from(table) {
      const query = {
        select: () => query, eq: () => query,
        maybeSingle: async () => ({ data: { is_active: active } }),
        then(resolve) { resolve({ data: [{ role }] }); },
        async insert(payload) { calls.push({ table, payload }); return {}; },
      };
      return query;
    },
    async rpc(name, payload) { calls.push({ name, payload }); return {}; },
  };
  const auth = load("../lib/auth/server.ts", {
    "server-only": {}, react: { cache: fn => fn },
    "next/navigation": { redirect: path => { throw new Error(path); } },
    "@/lib/auth/permissions": permissions, "@/lib/supabase/server": { createClient: async () => supabase },
  });
  return {
    auth, calls,
    actions: load("../app/(workspace)/materials/actions.ts", {
      "@/lib/auth/server": auth, "@/lib/inventory/workflows": workflow,
    }),
  };
}

test("Inventory validates precision and duplicate material lines", () => {
  assert.deepEqual(workflow.inventoryLines([line], true), [{ material_id: other, quantity: 1.125, unit_cost: 9.99 }]);
  assert.throws(() => workflow.inventoryLines([line, line], true), /once/);
  assert.throws(() => workflow.inventoryLines([{ ...line, quantity: "0.0001" }], true), /quantity/);
  assert.throws(() => workflow.inventoryLines([{ ...line, unit_cost: "-1" }], true), /unit cost/);
  assert.throws(() => workflow.inventoryFields(workflow.workflows.request.fields, {
    p_project: id, p_required_by: "2026-02-30",
  }), /valid date/);
});

test("Inventory gate and active-role guards protect catalogue and ledger RPCs", async t => {
  const flag = "NEXT_PUBLIC_INVENTORY_ENABLED";
  const previous = process.env[flag];
  t.after(() => {
    if (previous === undefined) delete process.env[flag];
    else process.env[flag] = previous;
  });
  const finance = fixture("Accounts / Finance");
  const input = { p_supplier: id, p_warehouse: other, p_notes: "", forged_quantity: "100" };
  process.env[flag] = "false";
  await assert.rejects(finance.auth.requireRouteAccess("/materials"), /release-deferred/);
  assert.equal((await finance.actions.runInventoryWorkflow("purchase", id, input, [line], id)).ok, false);
  assert.deepEqual(finance.calls, []);

  process.env[flag] = "true";
  await finance.auth.requireRouteAccess("/materials");
  assert.equal(permissions.isDeferredReleasePermission("quotations:read"), true);
  assert.equal(permissions.isDeferredReleasePermission("stock_movements:create"), true);
  for (const active of [false, null]) {
    const inactive = fixture("Administrator", active);
    assert.equal((await inactive.actions.runInventoryWorkflow("purchase", id, input, [line], id)).ok, false);
    assert.deepEqual(inactive.calls, []);
  }
  const field = fixture("Field Staff");
  assert.equal((await field.actions.runInventoryWorkflow("purchase", id, input, [line], id)).ok, false);
  assert.equal((await field.actions.runInventoryWorkflow("request", id, { p_project: id }, [line], id)).ok, true);
  assert.equal(Object.hasOwn(field.calls[0].payload.p_payload.p_items[0], "unit_cost"), false);

  const sameWarehouse = await finance.actions.runInventoryWorkflow("transfer", id, { p_source: other, p_destination: other }, [line], id);
  assert.equal(sameWarehouse.ok, false);
  for (let i = 0; i < 2; i++) {
    assert.equal((await finance.actions.runInventoryWorkflow("purchase", id, input, [line], id)).ok, true);
  }
  assert.deepEqual(finance.calls[0], finance.calls[1]);
  assert.equal(finance.calls[0].name, "execute_inventory_workflow");
  assert.equal(finance.calls[0].payload.p_request_id, id);
  assert.equal(Object.hasOwn(finance.calls[0].payload.p_payload, "forged_quantity"), false);

  const admin = fixture("Administrator");
  assert.equal((await admin.actions.saveInventoryCatalogue("materials", null, {
    material_code: "mat01", name: "Material", category: "Supply", unit: "each",
    low_stock_threshold: "0.125", default_unit_cost: "9.99", is_active: "true", stock_quantity: "500",
  })).ok, true);
  assert.equal(Object.hasOwn(admin.calls[0].payload, "stock_quantity"), false);
  assert.equal(admin.calls[0].payload.material_code, "MAT01");
});
