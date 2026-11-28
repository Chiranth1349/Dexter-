-- Review only. Requires a per-record decision about the original currency of legacy rows.
-- No default is assigned to currency columns, so existing values remain unclassified.
BEGIN;
CREATE TABLE public.exchange_rate_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  base_currency text NOT NULL CHECK (base_currency IN ('INR','USD')),
  quote_currency text NOT NULL CHECK (quote_currency IN ('INR','USD') AND quote_currency <> base_currency),
  rate numeric(20,10) NOT NULL CHECK (rate > 0),
  effective_date date NOT NULL,
  source text NOT NULL CHECK (btrim(source) <> ''),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (base_currency, quote_currency, effective_date, source)
);
ALTER TABLE public.exchange_rate_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ADD COLUMN estimated_cost_currency text CHECK (estimated_cost_currency IN ('INR','USD'));
ALTER TABLE public.expenses ADD COLUMN amount_currency text CHECK (amount_currency IN ('INR','USD'));
ALTER TABLE public.sales_opportunities ADD COLUMN estimated_value_currency text CHECK (estimated_value_currency IN ('INR','USD'));
ALTER TABLE public.quotations ADD COLUMN quotation_currency text CHECK (quotation_currency IN ('INR','USD'));
ALTER TABLE public.tenders ADD COLUMN amount_currency text CHECK (amount_currency IN ('INR','USD'));
ALTER TABLE public.materials ADD COLUMN default_unit_cost_currency text CHECK (default_unit_cost_currency IN ('INR','USD'));
ALTER TABLE public.purchase_order_items ADD COLUMN unit_cost_currency text CHECK (unit_cost_currency IN ('INR','USD'));
ALTER TABLE public.stock_transactions ADD COLUMN unit_cost_currency text CHECK (unit_cost_currency IN ('INR','USD'));
COMMIT;
