import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import * as statuses from "../lib/statuses.ts";

const id = "00000000-0000-4000-8000-000000000001";
const cases = [
  ["customers", "customers", "deleteCustomer"],
  ["projects", "projects", "deleteProject"],
  ["tasks", "tasks", "deleteTask"],
  ["site-visits", "site_visits", "deleteSiteVisit"],
  ["finance", "expenses", "deleteExpense"],
];

for (const [route, table, action] of cases) {
  const source = readFileSync(new URL(`../app/(workspace)/${route}/actions.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const evaluate = runInThisContext(`(function (require, exports) { ${outputText}\n})`);

  test(`${route} deletion requires permission and an affected row`, async () => {
    const actions = {};
    const calls = [];
    class AuthorizationError extends Error {}
    let denied = true;
    let response = { data: null, error: null };
    const query = {
      delete() { calls.push("delete"); return this; },
      eq(column, value) { calls.push([column, value]); return this; },
      select(column) { calls.push(column); return this; },
      async maybeSingle() { return response; },
    };
    evaluate((specifier) => {
      if (specifier === "@/lib/statuses") return statuses;
      assert.equal(specifier, "@/lib/auth/server");
      return {
        AuthorizationError,
        async requireServerPermission(permission) {
          calls.push(permission);
          if (denied) throw new AuthorizationError();
          return { supabase: { from(name) { calls.push(name); return query; } } };
        },
      };
    }, actions);
    assert.equal((await actions[action](id)).ok, false);
    assert.deepEqual(calls.splice(0), [`${table}:delete`]);
    denied = false;
    assert.equal((await actions[action](id)).ok, false);
    assert.deepEqual(calls.splice(0), [`${table}:delete`, table, "delete", ["id", id], "id"]);
    response = { data: { id }, error: null };
    assert.deepEqual(await actions[action](id), { ok: true });
  });
}
