import assert from "node:assert/strict";
import test from "node:test";
import { convertInr, fetchAutomaticRate, manualRate, moneyFormatter, parseSavedRate, selectUsdInrRate } from "../lib/settings/currency.ts";
import { serializeReportCsv } from "../lib/reports/csv.ts";

const rate = { rate: 80, date: "2026-11-28", source: "Frankfurter", fetchedAt: "2026-11-28T10:00:00Z" };

test("INR values stay unchanged and USD display uses the verified rate", () => {
  assert.equal(convertInr(8000, "INR", null), 8000);
  assert.equal(convertInr(8000, "USD", rate), 100);
  assert.match(moneyFormatter("INR", null)(8000), /8,000/);
  assert.match(moneyFormatter("USD", rate)(8000), /100\.00/);
  assert.equal(moneyFormatter("USD", null)(8000), "Rate unavailable");
});

test("CSV keeps original INR and reports converted amount and applied rate", () => {
  const csv = serializeReportCsv([{ date: "2026-11-28", title: "Demo", category: "", status: "", amount: 8000, detail: "" }], "USD", rate);
  assert.match(csv, /"8000","100","USD","80","2026-11-28"/);
});

test("manual rate persists as a valid dated rate and changes USD display", () => {
  const saved = JSON.stringify(manualRate("100", new Date("2026-11-28T10:00:00Z")));
  const restored = parseSavedRate(saved);
  assert.equal(restored?.source, "Manual");
  assert.equal(restored?.date, "2026-11-28");
  assert.equal(convertInr(8000, "USD", restored), 80);
  assert.equal(convertInr(8000, "INR", restored), 8000);
  for (const input of ["0", "-1", "Infinity", "abc", "86.1234567"]) assert.equal(manualRate(input), null);
  assert.equal(manualRate("86.50")?.rate, 86.5);
  assert.equal(manualRate("95.67")?.rate.toFixed(2), "95.67");
  assert.equal(manualRate("100.00")?.rate.toFixed(2), "100.00");
  assert.equal(manualRate("0.001"), null);
  assert.equal(manualRate("95.678"), null);
});

test("automatic fetch reads the supplied rate and rejects failed or invalid responses", async () => {
  const fetched = await fetchAutomaticRate(async url => {
    assert.equal(url, "https://api.frankfurter.dev/v2/rate/usd/inr");
    return { ok: true, json: async () => ({ rate: 86.5, date: "2026-11-28" }) };
  });
  assert.equal(fetched.rate, 86.5);
  assert.equal(fetched.date, "2026-11-28");
  await assert.rejects(fetchAutomaticRate(async () => ({ ok: false })), /Rate unavailable/);
  await assert.rejects(fetchAutomaticRate(async () => ({ ok: true, json: async () => ({ rate: 0, date: "2026-11-28" }) })), /Invalid rate/);
});

test("manual mode overrides automatic rate and cached automatic rate survives failure", () => {
  const automatic = { ...rate, source: "Frankfurter" };
  const manual = manualRate("100", new Date("2026-11-28T10:00:00Z"));
  assert.equal(convertInr(8000, "USD", selectUsdInrRate("manual", automatic, manual)), 80);
  assert.equal(convertInr(8000, "USD", selectUsdInrRate("automatic", automatic, manual)), 100);
  assert.equal(selectUsdInrRate("automatic", parseSavedRate(JSON.stringify(automatic)), manual)?.rate, 80);
  assert.equal(selectUsdInrRate("manual", automatic, null), null);
});
