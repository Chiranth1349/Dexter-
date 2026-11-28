import assert from "node:assert/strict";
import test from "node:test";
import { estimateQuotationTotals } from "../lib/quotations/totals.ts";

test("quotation preview rounds each line before applying rounded tax", () => {
  assert.deepEqual(estimateQuotationTotals([
    { quantity: 0.5, unit_price: 0.03 },
    { quantity: 0.5, unit_price: 0.03 },
  ], 12.5), { subtotal: 0.04, total: 0.05 });
});
