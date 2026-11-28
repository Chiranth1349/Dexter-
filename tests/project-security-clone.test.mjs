import assert from "node:assert/strict";
import test from "node:test";

// Only run against a disposable local clone with the proposal already rehearsed.
test("disposable clone enforces core authorization through PostgREST", {
  skip: process.env.GRIDLINE_TEST_DISPOSABLE_PROJECT_SECURITY !== "yes",
}, async () => {
  const base = new URL(process.env.GRIDLINE_CLONE_URL);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
  assert.ok(["http:", "https:"].includes(base.protocol));
  const fixture = JSON.parse(process.env.GRIDLINE_CLONE_FIXTURE);
  const { projectA, projectB, membershipB, memberB, fieldUser, managerUser, financeUser, projectToDelete } = fixture;
  const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  for (const id of [projectA, projectB, membershipB, memberB, fieldUser, managerUser, financeUser, projectToDelete]) assert.match(id, uuid);
  assert.equal(new Set([projectA, projectB, projectToDelete]).size, 3);
  const apiKey = process.env.GRIDLINE_CLONE_PUBLISHABLE_KEY;
  assert.ok(apiKey);

  async function request(actor, path, method = "GET", body) {
    const token = fixture.tokens[actor];
    assert.ok(token, actor);
    const response = await fetch(new URL(`/rest/v1/${path}`, base), {
      method, redirect: "error",
      headers: { apikey: apiKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }

  function denied(result) {
    if (result.status === 200) assert.deepEqual(result.body, []);
    else {
      assert.equal(result.status, 403);
      assert.equal(result.body.code, "42501");
    }
  }

  const membership = `project_members?id=eq.${membershipB}`;
  const project = `projects?id=eq.${projectToDelete}`;
  const cascade = `project_members?project_id=eq.${projectToDelete}&select=id`;
  const previous = await request("admin", membership);
  assert.equal(previous.status, 200);
  assert.equal(previous.body.length, 1);
  assert.equal(previous.body[0].project_id, projectB);
  assert.equal(previous.body[0].user_id, memberB);
  const cascadeBefore = await request("admin", cascade);
  assert.equal(cascadeBefore.status, 200);
  assert.ok(cascadeBefore.body.length > 0);
  for (const [actor, user] of [["manager", managerUser], ["finance", financeUser], ["field", fieldUser], ["inactiveAdmin", fixture.inactiveAdminUser]]) {
    assert.match(user, uuid);
    denied(await request(actor, "project_members", "POST", { project_id: projectB, user_id: user }));
    denied(await request(actor, membership, "PATCH", { project_id: projectA, user_id: user }));
    denied(await request(actor, membership, "DELETE"));
    denied(await request(actor, project, "DELETE"));
  }
  denied(await request("manager", "project_members", "POST", { project_id: projectB, user_id: fieldUser }));
  assert.deepEqual(await request("admin", membership), previous);
  assert.deepEqual(await request("admin", cascade), cascadeBefore);

  for (const actor of ["inactiveAdmin", "inactiveManager", "nullActive", "missingProfile"]) {
    for (const [rpc, args] of [
      ["is_admin", {}], ["has_role", { _role: actor === "inactiveAdmin" ? "Administrator" : "Project Manager" }],
      ["is_project_member", { _project_id: projectA }],
    ]) assert.deepEqual(await request(actor, `rpc/${rpc}`, "POST", args), { status: 200, body: false });
  }
  assert.deepEqual(await request("admin", "rpc/is_admin", "POST", {}), { status: 200, body: true });
  assert.deepEqual(await request("manager", "rpc/has_role", "POST", { _role: "Project Manager" }), { status: 200, body: true });
  assert.deepEqual(await request("field", "rpc/is_project_member", "POST", { _project_id: projectA }), { status: 200, body: true });
  assert.deepEqual(await request("field", "rpc/is_project_member", "POST", { _project_id: projectB }), { status: 200, body: false });

  const added = await request("admin", "project_members", "POST", { project_id: projectB, user_id: fieldUser });
  assert.equal(added.status, 201);
  const newId = added.body[0].id;
  assert.match(newId, uuid);
  const updated = await request("admin", `project_members?id=eq.${newId}`, "PATCH", { project_id: projectToDelete });
  assert.equal(updated.status, 200);
  assert.equal(updated.body[0].project_id, projectToDelete);
  const removed = await request("admin", `project_members?id=eq.${newId}`, "DELETE");
  assert.equal(removed.status, 200);
  assert.equal(removed.body[0].id, newId);
  const deleted = await request("admin", project, "DELETE");
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body[0].id, projectToDelete);
  assert.deepEqual(await request("admin", cascade), { status: 200, body: [] });
});
