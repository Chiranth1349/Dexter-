-- REVIEW DRAFT. Do not apply until the movement writers and historical cost basis are resolved.
-- The helper is the shared rule for remaining-stock weighted-average unit cost.
BEGIN;

CREATE FUNCTION public.inventory_remaining_unit_cost(p_warehouse uuid, p_material uuid)
RETURNS numeric(14,2)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_quantity numeric;
    v_value numeric;
BEGIN
    -- Caller holds inventory_write_lock(). Every movement writer must use it.
    IF EXISTS (
        SELECT 1 FROM public.stock_transactions
        WHERE warehouse_id = p_warehouse AND material_id = p_material AND unit_cost = 0
    ) THEN
        RAISE EXCEPTION 'Stock contains movements without an established valuation';
    END IF;
    SELECT COALESCE(SUM(quantity_delta), 0), COALESCE(SUM(quantity_delta * unit_cost), 0)
      INTO v_quantity, v_value
    FROM public.stock_transactions
    WHERE warehouse_id = p_warehouse AND material_id = p_material;
    IF v_quantity <= 0 OR v_value < 0 THEN
        RAISE EXCEPTION 'No valued stock is available';
    END IF;
    RETURN pg_catalog.round(v_value / v_quantity, 2);
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_remaining_unit_cost(uuid,uuid)
FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
