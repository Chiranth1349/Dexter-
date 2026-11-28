import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import { QUOTATION_STATUSES } from "../lib/statuses.ts";

const source = readFileSync(new URL("../app/(workspace)/sales-quotations/quotation-actions.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const evaluate = runInThisContext(`(function (require, exports) { ${outputText}\n})`);
const id = "00000000-0000-4000-8000-000000000001";
const revision = "00000000-0000-4000-8000-000000000002";
const requestId = "00000000-0000-4000-8000-000000000003";
const draft = {
  customer_id: id, project_id: "", opportunity_id: "", title: " Example ", notes: "",
  issue_date: "2026-11-27", valid_until: "2026-12-27", status: "Draft", tax_rate: 7.5,
  line_items: [{ description: "Work", quantity: 1.125, unit_price: 12.34 }],
};

function fixture({ error, deny = false } = {}) {
  const calls = [];
  const exports = {};
  class AuthorizationError extends Error {}
  const modules = {
    "@/lib/statuses": { QUOTATION_STATUSES },
    "@/lib/auth/server": {
      AuthorizationError,
      async requireServerPermission(permission) {
        calls.push(permission);
        if (deny) throw new AuthorizationError();
        return {
          supabase: {
            async rpc(name, payload) {
              calls.push({ name, payload });
              return { error };
            },
          },
        };
      },
    },
  };
  evaluate((specifier) => {
    assert.ok(Object.hasOwn(modules, specifier), specifier);
    return modules[specifier];
  }, exports);
  return { actions: exports, calls };
}

test("Quotation saves issue exactly one RPC per attempt with stable retry metadata and only input fields", async () => {
  const { actions, calls } = fixture();
  const input = { ...draft, owner_id: id, grand_total: 0, line_items: [{ ...draft.line_items[0], line_total: 0 }] };
  assert.equal((await actions.updateQuotation(id, input, requestId, revision)).ok, true);
  assert.equal((await actions.updateQuotation(id, input, requestId, revision)).ok, true);
  const request = {
    name: "save_quotation",
    payload: {
      p_id: id, p_expected_revision: revision, p_request_id: requestId,
      p_payload: { ...draft, title: "Example", notes: null, project_id: null, opportunity_id: null },
    },
  };
  assert.deepEqual(calls, ["quotations:update", request, "quotations:update", request]);
  assert.equal((await actions.createQuotation(draft, requestId)).ok, true);
  assert.equal(calls[4], "quotations:create");
  assert.equal(calls[5].payload.p_expected_revision, null);
});

test("Quotation actions stop before the RPC on denial or invalid input and surface conflicts", async () => {
  const denied = fixture({ deny: true });
  assert.equal((await denied.actions.createQuotation(draft, requestId)).ok, false);
  assert.deepEqual(denied.calls, ["quotations:create"]);

  const invalid = fixture();
  assert.equal((await invalid.actions.updateQuotation(id, draft, requestId, "")).ok, false);
  assert.equal((await invalid.actions.createQuotation({ ...draft, line_items: [] }, requestId)).ok, false);
  assert.deepEqual(invalid.calls, ["quotations:update", "quotations:create"]);

  const conflict = fixture({ error: { code: "PT409" } });
  assert.match((await conflict.actions.updateQuotation(id, draft, requestId, revision)).message, /Reload/);
});
