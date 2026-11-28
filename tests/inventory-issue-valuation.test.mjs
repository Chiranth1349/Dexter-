import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sql = readFileSync(new URL("../supabase/proposed-migrations/20261128_inventory_issue_valuation.sql", import.meta.url), "utf8");
const helper = readFileSync(new URL("../supabase/proposed-migrations/20261128_inventory_future_valuation.sql", import.meta.url), "utf8");

test("valuation patch prices issues from purchase receipts without rewriting history", () => {
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.issue_material_request_item/);
  assert.match(sql, /inventory_remaining_unit_cost\(p_warehouse_id, v_item.material_id\)/);
  assert.match(helper, /SUM\(quantity_delta \* unit_cost\)/i);
  assert.match(helper, /unit_cost = 0[\s\S]*?RAISE EXCEPTION/);
  assert.match(sql, /material_request_item_id, unit_cost, created_by/);
  assert.match(sql, /IF v_stock < p_quantity THEN[\s\S]*?Insufficient warehouse stock/);
  assert.match(helper, /IF v_quantity <= 0 OR v_value < 0 THEN[\s\S]*?No valued stock/);
  assert.doesNotMatch(sql, /\bUPDATE public\.stock_transactions\b|\bDELETE FROM public\.stock_transactions\b/i);
});

test("remaining-value average accounts for multiple receipts and consecutive partial issues", () => {
  const ledger = [{ quantity: 10, cost: 100 }, { quantity: 20, cost: 130 }];
  const balance = () => ledger.reduce((sum, row) => sum + row.quantity, 0);
  const average = () => Math.round(ledger.reduce((sum, row) => sum + row.quantity * row.cost, 0) / balance() * 100) / 100;
  assert.equal(average(), 120);
  ledger.push({ quantity: -5, cost: average() });
  assert.equal(balance(), 25);
  assert.equal(average(), 120);
  ledger.push({ quantity: 10, cost: 150 });
  assert.equal(average(), 128.57);
  ledger.push({ quantity: -7, cost: average() });
  assert.equal(balance(), 28);
  assert.equal(average(), 128.57);
});
