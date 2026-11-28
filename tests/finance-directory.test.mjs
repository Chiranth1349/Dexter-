import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import * as permissions from "../lib/auth/permissions.ts";

const source = readFileSync(new URL("../app/(workspace)/finance/page.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
});
const evaluate = runInThisContext(`(function (require, exports) { ${outputText}\n})`);

async function readFinance(role) {
  const exports = {};
  const calls = [];
  const modules = {
    "react/jsx-runtime": { jsx: (_, props) => props },
    "next/server": { connection: async () => {} },
    "@/components/expenses/expense-list": { ExpenseList: () => {} },
    "@/lib/auth/permissions": permissions,
    "@/lib/auth/server": {
      async requireRouteAccess(route) {
        assert.equal(route, "/finance");
        return {
          user: { id: "finance-user" },
          roles: [role],
          supabase: {
            from(table) {
              calls.push(table);
              const result = {
                error: null,
                data: table === "expenses"
                  ? [{ id: "legacy", project_id: role === "Field Staff" ? "assigned" : null, recorded_by: null, amount: 10 }]
                  : table === "project_members" ? [{ project_id: "assigned" }] : [],
              };
              const query = {
                order() { return this; },
                in(column, values) { calls.push([column, values]); return this; },
                eq(column, value) { calls.push([column, value]); return this; },
                then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
              };
              return { select: () => query };
            },
          },
        };
      },
    },
  };
  evaluate((name) => modules[name], exports);
  return { calls, result: await exports.default() };
}

test("Finance lists unassigned expenses even when there are no projects", async () => {
  const { calls, result } = await readFinance("Accounts / Finance");
  assert.deepEqual(calls, ["projects", "expenses"]);
  assert.equal(result.loadError, false);
  assert.equal(result.expenses[0].project_name, "No project");
});

test("Field Staff expense workflow is limited to own records on assigned projects", async () => {
  const { calls, result } = await readFinance("Field Staff");
  assert.deepEqual(calls, [
    "project_members", ["user_id", "finance-user"],
    "projects", ["id", ["assigned"]],
    "expenses", ["project_id", ["assigned"]], ["recorded_by", "finance-user"],
  ]);
  assert.deepEqual(result.permissions, { create: true, update: false, delete: false });
});
