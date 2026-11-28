import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import { isAppRole } from "../lib/auth/permissions.ts";
import { normalizeProfile } from "../lib/settings/profile.ts";
import { isCurrency } from "../lib/settings/currency.ts";

const actor = "aaaaaaaa-0000-4000-8000-000000000001";
const member = "aaaaaaaa-0000-4000-8000-000000000002";
const source = readFileSync(new URL("../app/(workspace)/settings/actions.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const evaluate = runInThisContext(`(function (require, exports) { ${outputText}\n})`);

function fixture({ deny = false, admin = false, rpcMissing = false } = {}) {
  const actions = {};
  const calls = [];
  const query = {
    update(fields) { calls.push(["update", fields]); return this; },
    insert(fields) { calls.push(["insert", fields]); return Promise.resolve({ error: null }); },
    eq(column, value) { calls.push([column, value]); return this; },
    select() { return this; },
    async maybeSingle() { return { data: { id: actor, currency: "USD" } }; },
  };
  const modules = {
    "@/lib/auth/permissions": { isAppRole },
    "@/lib/settings/profile": { normalizeProfile },
    "@/lib/settings/currency": { isCurrency },
    "@/lib/auth/server": {
      async requireServerPermission(permission) {
        calls.push(permission);
        if (deny || (["user_roles:manage", "profiles:manage"].includes(permission) && !admin)) throw new Error("denied");
        return {
          user: { id: actor },
          roles: admin ? ["Administrator"] : ["Field Staff"],
          supabase: {
            async rpc(name, args) {
              calls.push([name, args]);
              return rpcMissing ? { error: { code: "PGRST202" } } : { data: true };
            },
            from(table) { calls.push(table); return query; },
          },
        };
      },
    },
  };
  evaluate(name => modules[name], actions);
  return { actions, calls };
}

test("shared currency save validates the choice and changes only the preference row", async () => {
  const staff = fixture();
  assert.equal((await staff.actions.saveWorkspaceCurrency("EUR")).ok, false);
  assert.deepEqual(staff.calls, []);
  assert.equal((await staff.actions.saveWorkspaceCurrency("USD")).ok, false);
  assert.deepEqual(staff.calls, ["profiles:manage"]);
  const admin = fixture({ admin: true });
  assert.equal((await admin.actions.saveWorkspaceCurrency("USD")).ok, true);
  assert.deepEqual(admin.calls, ["profiles:manage", "workspace_preferences", ["update", { currency: "USD" }], ["id", 1]]);
});

test("settings profile validates before writing and submits only editable fields", async () => {
  const { actions, calls } = fixture();
  assert.equal((await actions.saveMyProfile(" ", "12")).ok, false);
  assert.equal((await actions.saveMyProfile("Valid", "invalid")).ok, false);
  assert.deepEqual(calls, []);
  assert.equal((await actions.saveMyProfile("  Ada  ", " +1 (555) 123-4567 ")).ok, true);
  assert.deepEqual(calls, ["profiles:read_own", ["update_my_profile", {
    p_full_name: "Ada", p_phone: "+1 (555) 123-4567",
  }]]);
});

test("missing self-service RPC falls back only for active administrators and only to their profile", async () => {
  const staff = fixture({ rpcMissing: true });
  assert.match((await staff.actions.saveMyProfile("Ada", "")).message, /database update/);
  assert.equal(staff.calls.includes("profiles"), false);
  const admin = fixture({ admin: true, rpcMissing: true });
  assert.equal((await admin.actions.saveMyProfile("Ada", "")).ok, true);
  assert.deepEqual(admin.calls.slice(-4), ["profiles", ["update", { full_name: "Ada", phone: null }],
    ["id", actor], ["is_active", true]]);
  const denied = fixture({ deny: true });
  assert.equal((await denied.actions.saveMyProfile("Ada", "")).ok, false);
  assert.deepEqual(denied.calls, ["profiles:read_own"]);
});

test("role management rejects non-admins, elevated assignments and self-assignment", async () => {
  const staff = fixture();
  assert.equal((await staff.actions.changeMemberRole(member, "Field Staff", "add")).ok, false);
  assert.deepEqual(staff.calls, ["user_roles:manage"]);
  const admin = fixture({ admin: true });
  assert.equal((await admin.actions.changeMemberRole(member, "Administrator", "add")).ok, false);
  assert.equal((await admin.actions.changeMemberRole(actor.toUpperCase(), "Field Staff", "add")).ok, false);
  assert.equal(admin.calls.includes("user_roles"), false);
  assert.equal((await admin.actions.changeMemberRole(member, "Field Staff", "add")).ok, true);
  assert.deepEqual(admin.calls.at(-1), ["insert", { user_id: member, role: "Field Staff" }]);
});
