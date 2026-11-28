// @ts-expect-error Node's test runner loads the TypeScript source directly.
import { convertInr, type Currency, type UsdInrRate } from "../settings/currency.ts";

type ExportRow = {
  date: string;
  title: string;
  category: string;
  status: string;
  amount: number | null;
  detail: string;
};

function escapeCell(value: string | number | null): string {
  let text = String(value ?? "");
  // CSV quoting preserves structure. A leading apostrophe keeps user text literal.
  if (typeof value === "string" && (/^\s*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text))) {
    text = "'" + text;
  }
  return '"' + text.replaceAll('"', '""') + '"';
}

export function serializeReportCsv(rows: readonly ExportRow[], currency: Currency, rate: UsdInrRate | null = null): string {
  const header = ["Date", "Title", "Category", "Status", "Original amount (INR)", "Display amount", "Display currency", "INR per USD", "Rate date", "Details"];
  return [
    header,
    ...rows.map(({ date, title, category, status, amount, detail }) =>
      [date, title, category, status, amount, amount === null ? null : convertInr(amount, currency, rate), currency,
        currency === "USD" ? rate?.rate ?? null : null, currency === "USD" ? rate?.date ?? null : null, detail]),
  ].map((line) => line.map(escapeCell).join(",")).join("\r\n");
}
