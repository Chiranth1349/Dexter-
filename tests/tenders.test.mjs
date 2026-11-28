import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import * as permissions from "../lib/auth/permissions.ts";
import * as statuses from "../lib/statuses.ts";
import * as documents from "../lib/tenders/documents.ts";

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

const actor = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const id = "00000000-0000-4000-8000-000000000003";
const input = {
  title: "Tender", description: "", issuing_organization: "Issuer", customer_id: actor,
  project_id: id, submission_deadline: "2026-11-27T16:00:00.000Z",
  estimated_amount: 12.34, quoted_amount: 10, status: "Draft",
};

function fixture({ role = "Sales Executive", active = true, owner = actor, projectCustomer = actor, uploadError = false, uploadThrows = false, cleanupDenied = false } = {}) {
  const writes = [];
  const supabase = {
    auth: { getUser: async () => ({ data: { user: { id: actor } } }) },
    from(table) {
      let mutation;
      const filters = {};
      const query = {
        select: () => query,
        eq(key, value) { filters[key] = value; return query; },
        update(value) { mutation = value; return query; },
        delete() { mutation = "delete"; return query; },
        insert: async value => { writes.push([table, value]); return {}; },
        then(resolve) {
          if (table === "user_roles") return resolve({ data: [{ role }] });
          writes.push([table, mutation]);
          resolve({});
        },
        async maybeSingle() {
          if (table === "profiles") return { data: { is_active: active } };
          if (table === "customers") return { data: { id: actor } };
          if (table === "projects") return { data: { customer_id: projectCustomer } };
          if (filters.owner_id && filters.owner_id !== owner) return { data: null };
          if (mutation) writes.push([table, mutation]);
          if (table === "tender_documents" && mutation === "delete" && cleanupDenied) return { data: null };
          return { data: { id, file_name: "spec.pdf", storage_path: `${id}/${id}.pdf` } };
        },
      };
      return query;
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, documents.TENDER_BUCKET);
        return {
          async upload(path, _file, options) {
            writes.push(["upload", path, options]);
            if (uploadThrows) throw new Error("connection lost");
            return { error: uploadError ? new Error("upload failed") : null };
          },
          async remove(paths) { writes.push(["remove", paths]); return {}; },
          async download() { return { data: new Blob(["%PDF-test"]) }; },
        };
      },
    },
  };
  const auth = load("../lib/auth/server.ts", {
    "server-only": {},
    react: { cache: fn => fn },
    "next/navigation": { redirect: path => { throw new Error(path); } },
    "@/lib/auth/permissions": permissions,
    "@/lib/supabase/server": { createClient: async () => supabase },
  });
  const deps = { "@/lib/auth/server": auth, "@/lib/statuses": statuses, "@/lib/tenders/documents": documents };
  return {
    auth, writes,
    actions: load("../app/(workspace)/tenders/actions.ts", deps),
    download: load("../app/(workspace)/tenders/documents/[id]/route.ts", deps).GET,
  };
}

const route = { params: Promise.resolve({ id }) };
function upload(content = "%PDF-test") {
  const form = new FormData();
  form.set("document", new File([content], "spec.pdf", { type: "application/pdf" }));
  return form;
}

test("Tender CRUD and document access honor the independent gate, active profile and owner scope", async t => {
  const flag = "NEXT_PUBLIC_TENDERS_ENABLED";
  const previous = process.env[flag];
  t.after(() => {
    if (previous === undefined) delete process.env[flag];
    else process.env[flag] = previous;
  });
  process.env[flag] = "false";
  const own = fixture();
  await assert.rejects(own.auth.requireRouteAccess("/tenders"), /release-deferred/);
  assert.equal((await own.actions.createTender(input)).ok, false);
  assert.equal((await own.download(null, route)).status, 403);
  assert.deepEqual(own.writes, []);

  process.env[flag] = "true";
  assert.equal(permissions.isDeferredReleaseRoute("/sales-quotations"), true);
  assert.equal(permissions.isDeferredReleasePermission("quotations:read"), true);
  await own.auth.requireRouteAccess("/tenders");
  assert.equal((await own.actions.createTender({ ...input, owner_id: other })).ok, true);
  assert.equal(own.writes[0][1].owner_id, actor);
  assert.equal((await own.actions.updateTender(id, { ...input, created_by: other })).ok, true);
  assert.equal(Object.hasOwn(own.writes[1][1], "created_by"), false);
  assert.equal((await own.actions.deleteTender(id)).ok, true);
  assert.equal((await own.actions.uploadTenderDocument(id, upload("not PDF"))).ok, false);
  assert.equal((await own.actions.uploadTenderDocument(id, upload())).ok, true);
  assert.match(own.writes[3][1].storage_path, /^00000000-0000-4000-8000-000000000003\/[a-f0-9-]+\.pdf$/);
  assert.equal(own.writes[4][2].upsert, false);
  assert.equal((await own.actions.deleteTenderDocument(id, id)).ok, true);
  const response = await own.download(null, route);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.match(response.headers.get("content-disposition"), /^attachment/);

  const failedUpload = fixture({ uploadError: true });
  assert.equal((await failedUpload.actions.uploadTenderDocument(id, upload())).ok, false);
  assert.deepEqual(failedUpload.writes.at(-1), ["tender_documents", "delete"]);
  const lostUpload = fixture({ uploadThrows: true, cleanupDenied: true });
  const uncertain = await lostUpload.actions.uploadTenderDocument(id, upload());
  assert.equal(uncertain.ok, false);
  assert.match(uncertain.message, /Check the document list before retrying/);
  assert.deepEqual(lostUpload.writes.at(-1), ["tender_documents", "delete"]);
  const wrongProject = fixture({ projectCustomer: null });
  assert.equal((await wrongProject.actions.createTender(input)).ok, false);
  assert.equal((await wrongProject.actions.createTender({ ...input, quoted_amount: 1.234 })).ok, false);
  assert.deepEqual(wrongProject.writes, []);

  const crossOwner = fixture({ owner: other });
  assert.equal((await crossOwner.actions.updateTender(id, input)).ok, false);
  assert.equal((await crossOwner.actions.deleteTender(id)).ok, false);
  assert.equal((await crossOwner.actions.uploadTenderDocument(id, upload())).ok, false);
  assert.deepEqual(crossOwner.writes, []);
  const admin = fixture({ role: "Administrator", owner: other });
  assert.equal((await admin.actions.updateTender(id, input)).ok, true);
  assert.equal((await admin.actions.deleteTender(id)).ok, true);

  for (const active of [false, null]) {
    const inactive = fixture({ role: "Administrator", active });
    assert.equal((await inactive.actions.createTender(input)).ok, false);
    assert.equal((await inactive.download(null, route)).status, 403);
    assert.deepEqual(inactive.writes, []);
  }
});
test("Tender SQL uses a matched preflight delimiter and requires a private PDF bucket", () => {
  const sql = readFileSync(new URL("../supabase/proposed-migrations/20261124_tenders.sql", import.meta.url), "utf8");
  assert.match(sql, /DO \$tender_preflight\$[\s\S]+?\$tender_preflight\$;/);
  assert.match(sql, /b\.public IS FALSE[\s\S]+b\.file_size_limit = 921600[\s\S]+application\/pdf/);
});
