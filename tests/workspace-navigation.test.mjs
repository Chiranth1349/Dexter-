import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { canAccessRoute, isDeferredReleaseRoute } from "../lib/auth/permissions.ts";

const modules = [
  ["/sales-opportunities", "NEXT_PUBLIC_SALES_OPPORTUNITIES_ENABLED", ["Sales Executive"]],
  ["/sales-quotations", "NEXT_PUBLIC_QUOTATIONS_ENABLED", ["Sales Executive"]],
  ["/tenders", "NEXT_PUBLIC_TENDERS_ENABLED", ["Sales Executive"]],
  ["/materials", "NEXT_PUBLIC_INVENTORY_ENABLED", ["Accounts / Finance", "Project Manager", "Field Staff"]],
  ["/reports", "NEXT_PUBLIC_REPORTS_PREVIEW_ENABLED", []],
];

test("workspace navigation links point to implemented pages and preserve role and release gates", t => {
  const shell = readFileSync(new URL("../components/dashboard/workspace-shell.tsx", import.meta.url), "utf8");
  const roles = ["Sales Executive", "Project Manager", "Field Staff", "Accounts / Finance"];
  const saved = ["NODE_ENV", ...modules.map(([, flag]) => flag).filter(Boolean)]
    .map(key => [key, process.env[key]]);
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.NODE_ENV = "development";
  for (const [path, flag, allowed] of modules) {
    assert.ok(existsSync(new URL(`../app/(workspace)${path}/page.tsx`, import.meta.url)), path);
    assert.ok(shell.includes(`href: "${path}"`), path);
    if (flag) {
      process.env[flag] = "false";
      assert.equal(isDeferredReleaseRoute(path), true);
      process.env[flag] = "true";
    }
    assert.equal(isDeferredReleaseRoute(path), false, path);
    assert.equal(canAccessRoute(["Administrator"], path), true);
    assert.equal(canAccessRoute([], path), false);
    for (const role of roles) assert.equal(canAccessRoute([role], path), allowed.includes(role), `${path} ${role}`);
  }
  assert.ok(existsSync(new URL("../app/(workspace)/projects/[id]/page.tsx", import.meta.url)));
  assert.ok(existsSync(new URL("../app/(workspace)/project-360/page.tsx", import.meta.url)));
  assert.ok(!shell.includes('href: "/project-360"'));
  const projectList = readFileSync(new URL("../components/projects/project-list.tsx", import.meta.url), "utf8");
  assert.match(projectList, /href=\{\x60\/projects\/\$\{selectedProject\.id\}\x60\}[^>]+>Open Project 360/);
});
