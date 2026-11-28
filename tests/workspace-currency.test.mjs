import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";
import React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { saveBrowserPreference } from "../lib/settings/browser-preferences.ts";
import { CURRENCY_STORAGE_KEY, moneyFormatter, savedCurrency } from "../lib/settings/currency.ts";
import { serializeReportCsv } from "../lib/reports/csv.ts";

test("browser currency defaults to INR and can be read back after switching either way", (t) => {
  const storage = new Map();
  const browserStorage = new EventTarget();
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (oldWindow) Object.defineProperty(globalThis, "window", oldWindow); else delete globalThis.window;
    if (oldStorage) Object.defineProperty(globalThis, "localStorage", oldStorage); else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, "window", { configurable: true, value: browserStorage });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  } });
  const afterReload = () => savedCurrency(localStorage.getItem(CURRENCY_STORAGE_KEY));
  assert.equal(afterReload(), "INR");
  for (const currency of ["USD", "INR"]) {
    assert.equal(saveBrowserPreference(CURRENCY_STORAGE_KEY, currency), true);
    assert.equal(afterReload(), currency);
  }
});

test("formatter and CSV preserve numeric values while changing the displayed currency", () => {
  const amount = 1234567.89;
  const rate = { rate: 80, date: "2026-11-28", source: "Frankfurter", fetchedAt: "2026-11-28T00:00:00Z" };
  const row = Object.freeze({ date: "2026-11-27", title: "Test", category: "", status: "", amount, detail: "" });
  assert.equal(moneyFormatter("INR")(row.amount), "₹12,34,567.89");
  assert.equal(moneyFormatter("USD", rate)(row.amount), "$15,432.10");
  assert.match(serializeReportCsv([row], "INR"), /"1234567\.89","1234567\.89","INR"/);
  assert.match(serializeReportCsv([row], "USD", rate), /"1234567\.89","15432\.1","USD"/);
  assert.equal(row.amount, amount);
});

test("Finance, Quotations and Reports render both currency formats from the same amounts", () => {
  const amount = 1234567.89;
  const rate = { rate: 80, date: "2026-11-28", source: "Frankfurter", fetchedAt: "2026-11-28T00:00:00Z" };
  const permissions = { create: false, update: false, delete: false };
  const cases = [
    ["../components/expenses/expense-list.tsx", "ExpenseList", {
      expenses: [{ id: "expense", description: "Site work", category: "Labor", expense_date: "2026-11-27", amount }],
      projects: [], permissions,
    }],
    ["../components/sales/quotation-list.tsx", "QuotationList", {
      quotations: [{ id: "quote", title: "Site work", status: "Draft", valid_until: "2026-11-27", grand_total: amount }],
      customers: [], projects: [], opportunities: [], permissions,
    }],
    ["../components/reports/report-center.tsx", "ReportCenter", {
      rows: [{ id: "report", report: "Projects", title: "Site work", category: "", status: "", date: "2026-11-27", amount, detail: "" }],
      reportTypes: ["Projects"], sourceErrors: {}, canExport: true,
    }],
  ];
  const wrapper = ({ children }) => children;
  const icon = () => null;
  for (const [file, name, props] of cases) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    });
    const evaluate = runInThisContext(`(function (require, exports) { ${outputText}\n})`);
    for (const currency of ["INR", "USD"]) {
      const mocks = {
        react: React,
        "react/jsx-runtime": jsxRuntime,
        "next/navigation": { useRouter: () => ({}) },
        "lucide-react": new Proxy({}, { get: () => icon }),
        "@/components/settings/workspace-currency": {
          useMoney: () => moneyFormatter(currency, rate),
          useWorkspaceCurrency: () => ({ currency, rate, stale: false }),
        },
        "@/components/dashboard/dialog": { Dialog: wrapper },
        "@/components/ui/module-header": { ModuleHeader: icon },
        "@/components/ui/directory-toolbar": { DirectoryToolbar: wrapper },
        "@/lib/quotations/totals": {},
        "@/lib/statuses": { QUOTATION_STATUSES: ["Draft"] },
        "@/lib/settings/currency": { moneyFormatter },
        "@/lib/reports/csv": { serializeReportCsv },
        "@/app/(workspace)/finance/actions": {},
        "@/app/(workspace)/sales-quotations/quotation-actions": {},
      };
      const exports = {};
      evaluate(key => { assert.ok(Object.hasOwn(mocks, key), key); return mocks[key]; }, exports);
      const html = renderToStaticMarkup(React.createElement(exports[name], props));
      assert.ok(html.includes(currency === "INR" ? "₹12,34,567.89" : "$15,432.10"), `${name} ${currency}`);
    }
  }
});
