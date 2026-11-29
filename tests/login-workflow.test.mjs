import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInThisContext } from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../app/login/page.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
});
const evaluate = runInThisContext(`(function (require, exports) { ${outputText}\n})`);

test("login suppresses duplicate requests, recovers from a thrown failure, and retries", async () => {
  const exports = {};
  const changes = [];
  const requests = [];
  const routes = [];
  const state = [" student@example.test ", "password", false, ""];
  let hook = 0;
  let reject;
  const first = new Promise((_, fail) => { reject = fail; });
  const element = (type, props) => ({ type, props });
  evaluate((module) => ({
    react: {
      useRef: (current) => ({ current }),
      useState: () => {
        const index = hook++;
        return [state[index], (value) => changes.push([index, value])];
      },
    },
    "react/jsx-runtime": { jsx: element, jsxs: element },
    "next/navigation": { useRouter: () => ({ replace: (path) => routes.push(path) }) },
    "@/components/brand/company-brand": {
      APPLICATION_NAME: "Gridline Technologies — Infra Partner",
      CompanySymbol: (props) => element("img", props),
    },
    "@/lib/supabase/client": {
      createClient: () => ({ auth: {
        signInWithPassword(input) {
          requests.push(input);
          return requests.length === 1 ? first : Promise.resolve({ error: null });
        },
      } }),
    },
  })[module], exports);
  function findForm(node) {
    if (node?.type === "form") return node;
    return [node?.props?.children].flat().filter(Boolean).map(findForm).find(Boolean);
  }
  const submit = findForm(exports.default()).props.onSubmit;
  const event = { preventDefault() {} };
  const pending = submit(event);
  await submit(event);
  assert.equal(requests.length, 1);
  reject(new Error("offline"));
  await pending;
  assert.deepEqual(changes.slice(-2), [
    [3, "Sign-in is unavailable. Check your connection and try again."], [2, false],
  ]);
  await submit(event);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].email, "student@example.test");
  assert.deepEqual(routes, ["/"]);
});
