-- REVIEW ONLY. Future project issues use current valued balance. Existing ledger rows stay untouched.
BEGIN;
CREATE OR REPLACE FUNCTION public.issue_material_request_item(
    p_item_id uuid,
    p_warehouse_id uuid,
    p_quantity numeric
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_item public.material_request_items%ROWTYPE;
    v_request public.material_requests%ROWTYPE;
    v_stock numeric;
    v_cost numeric(14,2);
    v_transaction_id uuid;
BEGIN
    IF NOT (
        public.inventory_user_has_role('Administrator')
        OR public.inventory_user_has_role('Accounts / Finance')
    ) THEN
        RAISE EXCEPTION 'Not authorized to issue materials';
    END IF;
    PERFORM public.inventory_write_lock();

    IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity >= 100000000000 OR p_quantity <> pg_catalog.round(p_quantity, 3) THEN
        RAISE EXCEPTION 'Issue quantity must be positive';
    END IF;

    SELECT * INTO v_item
    FROM public.material_request_items
    WHERE id = p_item_id
    FOR UPDATE;

    IF NOT FOUND OR v_item.approval_status <> 'Approved' THEN
        RAISE EXCEPTION 'Request item is not approved';
    END IF;

    SELECT * INTO v_request
    FROM public.material_requests
    WHERE id = v_item.request_id
    FOR UPDATE;

    IF NOT EXISTS (
        SELECT 1 FROM public.warehouses
        WHERE id = p_warehouse_id AND is_active
    ) THEN
        RAISE EXCEPTION 'Warehouse is inactive or missing';
    END IF;

    IF v_item.quantity_issued + p_quantity > v_item.quantity_approved THEN
        RAISE EXCEPTION 'Issue exceeds approved quantity';
    END IF;

    PERFORM 1 FROM public.materials
    WHERE id = v_item.material_id AND is_active
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Material is inactive or missing';
    END IF;

    SELECT COALESCE(SUM(quantity_delta), 0)
    INTO v_stock
    FROM public.stock_transactions
    WHERE material_id = v_item.material_id
      AND warehouse_id = p_warehouse_id;

    IF v_stock < p_quantity THEN
        RAISE EXCEPTION 'Insufficient warehouse stock';
    END IF;

    v_cost := public.inventory_remaining_unit_cost(p_warehouse_id, v_item.material_id);

    INSERT INTO public.stock_transactions (
        warehouse_id, material_id, movement_type,
        quantity_delta, project_id,
        material_request_item_id, unit_cost, created_by
    )
    VALUES (
        p_warehouse_id, v_item.material_id, 'Project Issue',
        -p_quantity, v_request.project_id,
        v_item.id, v_cost, (SELECT auth.uid())
    )
    RETURNING id INTO v_transaction_id;

    UPDATE public.material_request_items
    SET quantity_issued = quantity_issued + p_quantity
    WHERE id = v_item.id;

    PERFORM public.refresh_material_request_status(v_request.id);

    RETURN v_transaction_id;
END;
$$;
COMMIT;
