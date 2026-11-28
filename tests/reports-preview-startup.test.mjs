import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import ts from "typescript";
import * as permissions from "../lib/auth/permissions.ts";

const source = readFileSync(new URL("../next.config.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
});

function loadConfig() {
  const exports = {};
  runInThisContext(`(function (require, exports) { ${outputText}\n})`)(
    (specifier) => {
      if (specifier === "next/constants") {
        return {
          PHASE_DEVELOPMENT_SERVER: "phase-development-server",
          PHASE_PRODUCTION_BUILD: "phase-production-build",
          PHASE_PRODUCTION_SERVER: "phase-production-server",
        };
      }
      throw new Error(`Unexpected import: ${specifier}`);
    },
    exports,
  );
  return exports.default;
}

test("the exact dev startup flag resolves identically for route and permission gates", (t) => {
  const inputKey = "NEXT_PUBLIC_REPORTS_ENABLED";
  const resolvedKey = "NEXT_PUBLIC_REPORTS_PREVIEW_ENABLED";
  const previous = [inputKey, resolvedKey, "NODE_ENV"].map((key) => [key, process.env[key]]);
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  process.env.NODE_ENV = "development";
  process.env[inputKey] = "true";
  const config = loadConfig()("phase-development-server");
  assert.equal(config.env[resolvedKey], "true");

  process.env[resolvedKey] = config.env[resolvedKey];
  assert.equal(permissions.isDeferredReleaseRoute("/reports"), false);
  assert.equal(permissions.isDeferredReleasePermission("reports:read"), false);
  assert.equal(permissions.isDeferredReleasePermission("reports:export"), false);
});

test("production Reports requires explicit release opt-in and uses the same route and action gates", (t) => {
  for (const key of ["NODE_ENV", "NEXT_PUBLIC_REPORTS_ENABLED", "GRIDLINE_REPORTS_RELEASE", "NEXT_PUBLIC_REPORTS_RELEASE_ENABLED"]) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  process.env.NODE_ENV = "production";
  process.env.NEXT_PUBLIC_REPORTS_ENABLED = "true";
  const configure = loadConfig();
  for (const phase of ["phase-production-build", "phase-production-server"]) {
    for (const requested of ["", "TRUE", "true"]) {
      process.env.GRIDLINE_REPORTS_RELEASE = requested;
      const config = configure(phase);
      assert.equal(config.env.NEXT_PUBLIC_REPORTS_PREVIEW_ENABLED, "false");
      assert.equal(config.env.NEXT_PUBLIC_REPORTS_RELEASE_ENABLED, String(requested === "true"));
      process.env.NEXT_PUBLIC_REPORTS_RELEASE_ENABLED = config.env.NEXT_PUBLIC_REPORTS_RELEASE_ENABLED;
      assert.equal(permissions.isDeferredReleaseRoute("/reports"), requested !== "true");
      assert.equal(permissions.isDeferredReleasePermission("reports:read"), requested !== "true");
      assert.equal(permissions.isDeferredReleasePermission("reports:export"), requested !== "true");
    }
  }
});
