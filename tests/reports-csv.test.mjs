import assert from "node:assert/strict";
import test from "node:test";
import { serializeReportCsv } from "../lib/reports/csv.ts";

const row = {
  date: "2026-11-27", title: 'A, "B"', category: "Operations",
  status: "Open", amount: -12.5, detail: "Line 1\nLine 2",
};

test("report CSV preserves column boundaries, multiline text and numeric amounts", () => {
  assert.equal(serializeReportCsv([row], "INR"),
    '"Date","Title","Category","Status","Original amount (INR)","Display amount","Display currency","INR per USD","Rate date","Details"\r\n' +
    '"2026-11-27","A, ""B""","Operations","Open","-12.5","-12.5","INR","","","Line 1\nLine 2"');
  assert.match(serializeReportCsv([{ ...row, amount: null }], "USD"), /"Open","","","USD","","","Line 1/);
});

test("report CSV prefixes spreadsheet formula-like text, including whitespace-prefixed text", () => {
  const csv = serializeReportCsv([{
    ...row, title: "=1+1", category: "  +42", status: "@SUM(1)", detail: "\t-12",
  }], "USD");
  assert.equal(csv.split("\r\n")[1],
    "\"2026-11-27\",\"'=1+1\",\"'  +42\",\"'@SUM(1)\",\"-12.5\",\"\",\"USD\",\"\",\"\",\"'\t-12\"");
});
