
-- ============================================================
-- GRIDLINE MATERIALS & INVENTORY
-- PROPOSED MIGRATION - NOT APPROVED FOR EXECUTION YET
--
-- Multi-warehouse inventory
-- Transaction-ledger stock accounting
-- Project Manager request approvals
-- Finance purchasing and receipts
-- Field Staff project consumption
--
-- ============================================================

BEGIN;

-- Fresh ledger install only. If legacy objects exist, keep them intact and
-- prepare a signed-off reconciliation of material IDs, balances and history.
-- Preserve original IDs and project links. Reconcile legacy movements against
-- a dated stock snapshot per location. Post each balance once, either through
-- reconciled historical movements or a cutover opening entry, never both.
-- Keep a read-only archive of any history that cannot map to a warehouse.
DO $$
DECLARE
    collisions text;
BEGIN
    SELECT pg_catalog.string_agg(object_name, ', ' ORDER BY object_name)
    INTO collisions
    FROM (
        SELECT pg_catalog.format('%I.%I', n.nspname, c.relname) AS object_name
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE (n.nspname = 'public' AND c.relname IN (
            'warehouses',
            'materials',
            'suppliers',
            'purchase_orders',
            'purchase_order_items',
            'material_requests',
            'material_request_items',
            'stock_transfers',
            'stock_transfer_items',
            'project_material_usage',
            'stock_transactions',
            'materials_category_idx',
            'materials_active_idx',
            'suppliers_active_idx',
            'purchase_orders_supplier_idx',
            'purchase_orders_warehouse_idx',
            'purchase_orders_status_idx',
            'purchase_order_items_material_idx',
            'material_requests_project_idx',
            'material_requests_requester_idx',
            'material_requests_status_idx',
            'request_items_material_idx',
            'stock_transfers_source_idx',
            'stock_transfers_destination_idx',
            'stock_transfer_items_material_idx',
            'project_material_usage_project_idx',
            'project_material_usage_material_idx',
            'stock_transactions_balance_idx',
            'stock_transactions_project_idx',
            'stock_transactions_transfer_idx',
            'stock_transactions_purchase_item_idx',
            'purchase_order_number_seq',
            'material_request_number_seq',
            'stock_transfer_number_seq',
            'inventory_transfer_posting_once',
            'project_usage_issue_transaction_idx',
            'stock_transactions_related_transaction_idx',
            'inventory_return_requests',
            'inventory_one_pending_return',
            'inventory_return_issue_idx',
            'inventory_warehouse_balance',
            'inventory_total_stock',
            'inventory_available_stock',
            'inventory_material_summary',
            'inventory_low_stock',
            'inventory_project_allocation',
            'inventory_purchase_outstanding',
            'inventory_pending_requests',
            'inventory_workflow_receipts'
        )) OR (n.nspname NOT IN ('information_schema', 'pg_catalog')
            AND n.nspname !~ '^pg_'
            AND c.relname IN ('material_stock_movements', 'stock_movements'))
        UNION
        SELECT pg_catalog.format('%I.%I(%s)', n.nspname, p.proname,
                   pg_catalog.oidvectortypes(p.proargtypes))
        FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE (n.nspname = 'public' AND
            p.proname || '(' || pg_catalog.replace(
                pg_catalog.oidvectortypes(p.proargtypes), ', ', ',') || ')' IN (
            'next_purchase_order_number()',
            'next_material_request_number()',
            'next_stock_transfer_number()',
            'prevent_stock_transaction_mutation()',
            'prevent_stock_transaction_truncate()',
            'inventory_user_has_role(text)',
            'refresh_material_request_status(uuid)',
            'inventory_write_lock()',
            'approve_purchase_order(uuid)',
            'receive_purchase_order_item(uuid,numeric,uuid,numeric)',
            'approve_material_request_item(uuid,numeric,text)',
            'reject_material_request_item(uuid,text)',
            'issue_material_request_item(uuid,uuid,numeric)',
            'record_project_material_consumption(uuid,numeric,text)',
            'return_project_material(uuid,numeric,text)',
            'complete_stock_transfer(uuid)',
            'record_inventory_adjustment(uuid,uuid,numeric,text)',
            'inventory_project_member(uuid)',
            'create_inventory_purchase_order(uuid,uuid,jsonb,text)',
            'create_inventory_material_request(uuid,jsonb,date,text)',
            'create_inventory_transfer(uuid,uuid,jsonb,text)',
            'initialize_inventory_opening_stock(uuid,uuid,numeric,text)',
            'initiate_inventory_return(uuid,numeric,text)',
            'confirm_inventory_return(uuid)',
            'cancel_inventory_return(uuid)',
            'lock_inventory_catalogue()',
            'stamp_inventory_catalogue()',
            'execute_inventory_workflow(text,uuid,jsonb)'
        )) OR (n.nspname NOT IN ('information_schema', 'pg_catalog')
            AND n.nspname !~ '^pg_' AND p.proname = 'record_material_stock_movement')
    ) AS objects;

    IF collisions IS NOT NULL THEN
        RAISE EXCEPTION 'Inventory fresh-install collision: %', collisions
            USING HINT = 'Audit existing objects and reconcile legacy stock before installing.';
    END IF;
END;
$$;

-- ------------------------------------------------------------
-- 1. WAREHOUSES
-- ------------------------------------------------------------

CREATE TABLE public.warehouses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    warehouse_code text NOT NULL UNIQUE
        CHECK (btrim(warehouse_code) <> ''),
    name text NOT NULL
        CHECK (btrim(name) <> ''),
    location text,
    manager_id uuid REFERENCES public.profiles(id)
        ON DELETE SET NULL,
    is_active boolean NOT NULL DEFAULT true,
    created_by uuid NOT NULL REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- 2. MATERIALS
-- ------------------------------------------------------------

CREATE TABLE public.materials (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    material_code text NOT NULL UNIQUE
        CHECK (btrim(material_code) <> ''),
    name text NOT NULL CHECK (btrim(name) <> ''),
    description text,
    category text NOT NULL CHECK (btrim(category) <> ''),
    unit text NOT NULL CHECK (btrim(unit) <> ''),
    low_stock_threshold numeric(14,3) NOT NULL DEFAULT 0
        CHECK (low_stock_threshold >= 0 AND low_stock_threshold <> 'NaN'::numeric),
    default_unit_cost numeric(14,2) NOT NULL DEFAULT 0
        CHECK (default_unit_cost >= 0 AND default_unit_cost <> 'NaN'::numeric),
    is_active boolean NOT NULL DEFAULT true,
    created_by uuid NOT NULL REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- No stock_quantity column.
-- Warehouse stock is calculated from stock_transactions.

-- ------------------------------------------------------------
-- 3. SUPPLIERS
-- ------------------------------------------------------------

CREATE TABLE public.suppliers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_code text NOT NULL UNIQUE
        CHECK (btrim(supplier_code) <> ''),
    name text NOT NULL CHECK (btrim(name) <> ''),
    contact_person text,
    email text,
    phone text,
    address text,
    tax_identifier text,
    notes text,
    is_active boolean NOT NULL DEFAULT true,
    created_by uuid NOT NULL REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- 4. PURCHASE ORDERS
-- ------------------------------------------------------------

CREATE TABLE public.purchase_orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_number text NOT NULL UNIQUE
        CHECK (btrim(purchase_order_number) <> ''),
    supplier_id uuid NOT NULL REFERENCES public.suppliers(id)
        ON DELETE RESTRICT,
    warehouse_id uuid NOT NULL REFERENCES public.warehouses(id)
        ON DELETE RESTRICT,
    order_date date NOT NULL DEFAULT CURRENT_DATE,
    expected_delivery_date date,
    status text NOT NULL DEFAULT 'Draft'
        CHECK (status IN (
            'Draft', 'Approved', 'Partially Received',
            'Received', 'Cancelled'
        )),
    subtotal numeric(14,2) NOT NULL DEFAULT 0
        CHECK (subtotal >= 0),
    notes text,
    created_by uuid NOT NULL REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    approved_by uuid REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    approved_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (
        expected_delivery_date IS NULL
        OR expected_delivery_date >= order_date
    )
);

-- ------------------------------------------------------------
-- 5. PURCHASE ORDER ITEMS
-- ------------------------------------------------------------

CREATE TABLE public.purchase_order_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id uuid NOT NULL
        REFERENCES public.purchase_orders(id)
        ON DELETE CASCADE,
    material_id uuid NOT NULL REFERENCES public.materials(id)
        ON DELETE RESTRICT,
    quantity_ordered numeric(14,3) NOT NULL
        CHECK (quantity_ordered > 0),
    unit_cost numeric(14,2) NOT NULL
        CHECK (unit_cost >= 0),
    quantity_received numeric(14,3) NOT NULL DEFAULT 0
        CHECK (quantity_received >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (purchase_order_id, material_id),
    CHECK (quantity_received <= quantity_ordered)
);

-- ------------------------------------------------------------
-- 6. MATERIAL REQUESTS
-- ------------------------------------------------------------

CREATE TABLE public.material_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_number text NOT NULL UNIQUE
        CHECK (btrim(request_number) <> ''),
    project_id uuid NOT NULL REFERENCES public.projects(id)
        ON DELETE RESTRICT,
    requested_by uuid NOT NULL REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    status text NOT NULL DEFAULT 'Pending'
        CHECK (status IN (
            'Pending', 'Approved', 'Partially Approved',
            'Rejected', 'Partially Issued', 'Issued', 'Cancelled'
        )),
    request_date timestamptz NOT NULL DEFAULT now(),
    required_by date,
    purpose text,
    reviewed_by uuid REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    reviewed_at timestamptz,
    review_notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- 7. MATERIAL REQUEST ITEMS
-- ------------------------------------------------------------

CREATE TABLE public.material_request_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL
        REFERENCES public.material_requests(id)
        ON DELETE CASCADE,
    material_id uuid NOT NULL REFERENCES public.materials(id)
        ON DELETE RESTRICT,
    quantity_requested numeric(14,3) NOT NULL
        CHECK (quantity_requested > 0),
    quantity_approved numeric(14,3) NOT NULL DEFAULT 0
        CHECK (quantity_approved >= 0),
    quantity_issued numeric(14,3) NOT NULL DEFAULT 0
        CHECK (quantity_issued >= 0),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (request_id, material_id),
    CHECK (quantity_approved <= quantity_requested),
    CHECK (quantity_issued <= quantity_approved)
);

-- ------------------------------------------------------------
-- 8. STOCK TRANSFERS
-- ------------------------------------------------------------

CREATE TABLE public.stock_transfers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    transfer_number text NOT NULL UNIQUE
        CHECK (btrim(transfer_number) <> ''),
    source_warehouse_id uuid NOT NULL
        REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    destination_warehouse_id uuid NOT NULL
        REFERENCES public.warehouses(id) ON DELETE RESTRICT,
    status text NOT NULL DEFAULT 'Draft'
        CHECK (status IN (
            'Draft', 'In Transit', 'Completed', 'Cancelled'
        )),
    notes text,
    initiated_by uuid NOT NULL REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    completed_by uuid REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (source_warehouse_id <> destination_warehouse_id)
);

-- ------------------------------------------------------------
-- 9. STOCK TRANSFER ITEMS
-- ------------------------------------------------------------

CREATE TABLE public.stock_transfer_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    transfer_id uuid NOT NULL
        REFERENCES public.stock_transfers(id)
        ON DELETE CASCADE,
    material_id uuid NOT NULL REFERENCES public.materials(id)
        ON DELETE RESTRICT,
    quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (transfer_id, material_id)
);

-- ------------------------------------------------------------
-- 10. PROJECT MATERIAL USAGE
-- ------------------------------------------------------------

CREATE TABLE public.project_material_usage (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id)
        ON DELETE RESTRICT,
    material_id uuid NOT NULL REFERENCES public.materials(id)
        ON DELETE RESTRICT,
    warehouse_id uuid NOT NULL REFERENCES public.warehouses(id)
        ON DELETE RESTRICT,
    quantity_consumed numeric(14,3) NOT NULL
        CHECK (quantity_consumed > 0),
    usage_date timestamptz NOT NULL DEFAULT now(),
    notes text,
    recorded_by uuid NOT NULL REFERENCES public.profiles(id)
        ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- 11. STOCK TRANSACTION LEDGER
-- ------------------------------------------------------------

CREATE TABLE public.stock_transactions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    warehouse_id uuid NOT NULL REFERENCES public.warehouses(id)
        ON DELETE RESTRICT,

    material_id uuid NOT NULL REFERENCES public.materials(id)
        ON DELETE RESTRICT,

    movement_type text NOT NULL
        CHECK (movement_type IN (
            'Opening',
            'Purchase Receipt',
            'Project Issue',
            'Project Return',
            'Transfer In',
            'Transfer Out',
            'Adjustment In',
            'Adjustment Out'
        )),

    -- Positive = stock received.
    -- Negative = stock removed.
    quantity_delta numeric(14,3) NOT NULL
        CHECK (quantity_delta <> 0),

    project_id uuid REFERENCES public.projects(id)
        ON DELETE RESTRICT,

    purchase_order_item_id uuid
        REFERENCES public.purchase_order_items(id)
        ON DELETE RESTRICT,

    material_request_item_id uuid
        REFERENCES public.material_request_items(id)
        ON DELETE RESTRICT,

    transfer_id uuid REFERENCES public.stock_transfers(id)
        ON DELETE RESTRICT,

    usage_id uuid REFERENCES public.project_material_usage(id)
        ON DELETE RESTRICT,

    unit_cost numeric(14,2) NOT NULL DEFAULT 0
        CHECK (unit_cost >= 0),

    notes text,

    receipt_key uuid,
    UNIQUE (created_by, receipt_key),
    CHECK ((movement_type = 'Purchase Receipt') = (receipt_key IS NOT NULL)),

    occurred_at timestamptz NOT NULL DEFAULT now(),

    created_by uuid NOT NULL REFERENCES public.profiles(id)
        ON DELETE RESTRICT,

    created_at timestamptz NOT NULL DEFAULT now(),

    -- Each movement must have the appropriate direction.
    CHECK (
        (movement_type IN (
            'Opening', 'Purchase Receipt', 'Project Return',
            'Transfer In', 'Adjustment In'
        ) AND quantity_delta > 0)
        OR
        (movement_type IN (
            'Project Issue', 'Transfer Out', 'Adjustment Out'
        ) AND quantity_delta < 0)
    ),

    CHECK (
        movement_type NOT IN ('Project Issue', 'Project Return')
        OR project_id IS NOT NULL
    ),

    CHECK (
        movement_type NOT IN ('Transfer In', 'Transfer Out')
        OR transfer_id IS NOT NULL
    ),

    CHECK (
        movement_type <> 'Purchase Receipt'
        OR purchase_order_item_id IS NOT NULL
    )
);

-- ------------------------------------------------------------
-- 12. INDEXES
-- ------------------------------------------------------------

CREATE INDEX materials_category_idx
    ON public.materials(category);

CREATE INDEX materials_active_idx
    ON public.materials(is_active);

CREATE INDEX suppliers_active_idx
    ON public.suppliers(is_active);

CREATE INDEX purchase_orders_supplier_idx
    ON public.purchase_orders(supplier_id);

CREATE INDEX purchase_orders_warehouse_idx
    ON public.purchase_orders(warehouse_id);

CREATE INDEX purchase_orders_status_idx
    ON public.purchase_orders(status);

CREATE INDEX purchase_order_items_material_idx
    ON public.purchase_order_items(material_id);

CREATE INDEX material_requests_project_idx
    ON public.material_requests(project_id);

CREATE INDEX material_requests_requester_idx
    ON public.material_requests(requested_by);

CREATE INDEX material_requests_status_idx
    ON public.material_requests(status);

CREATE INDEX request_items_material_idx
    ON public.material_request_items(material_id);

CREATE INDEX stock_transfers_source_idx
    ON public.stock_transfers(source_warehouse_id);

CREATE INDEX stock_transfers_destination_idx
    ON public.stock_transfers(destination_warehouse_id);

CREATE INDEX stock_transfer_items_material_idx
    ON public.stock_transfer_items(material_id);

CREATE INDEX project_material_usage_project_idx
    ON public.project_material_usage(project_id);

CREATE INDEX project_material_usage_material_idx
    ON public.project_material_usage(material_id);

CREATE INDEX stock_transactions_balance_idx
    ON public.stock_transactions(
        warehouse_id, material_id, occurred_at
    );

CREATE INDEX stock_transactions_project_idx
    ON public.stock_transactions(project_id)
    WHERE project_id IS NOT NULL;

CREATE INDEX stock_transactions_transfer_idx
    ON public.stock_transactions(transfer_id)
    WHERE transfer_id IS NOT NULL;

CREATE INDEX stock_transactions_purchase_item_idx
    ON public.stock_transactions(purchase_order_item_id)
    WHERE purchase_order_item_id IS NOT NULL;


-- ============================================================
-- END OF TABLE FOUNDATION
-- ============================================================



-- ============================================================
-- SECTION 2: NUMBER GENERATORS AND LEDGER PROTECTION
-- PROPOSED ONLY - DO NOT EXECUTE YET
-- ============================================================

-- 1. SEQUENCES

CREATE SEQUENCE public.purchase_order_number_seq;
CREATE SEQUENCE public.material_request_number_seq;
CREATE SEQUENCE public.stock_transfer_number_seq;

-- 2. PURCHASE ORDER NUMBER GENERATOR

CREATE FUNCTION public.next_purchase_order_number()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        'PO-'
        || pg_catalog.to_char(CURRENT_DATE, 'YYYY')
        || '-'
        || (
            SELECT pg_catalog.lpad(sequence_value, GREATEST(6, pg_catalog.length(sequence_value)), '0')
            FROM (SELECT pg_catalog.nextval('public.purchase_order_number_seq'::pg_catalog.regclass)::text AS sequence_value) AS next_number
        );
$$;

-- 3. MATERIAL REQUEST NUMBER GENERATOR

CREATE FUNCTION public.next_material_request_number()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        'MR-'
        || pg_catalog.to_char(CURRENT_DATE, 'YYYY')
        || '-'
        || (
            SELECT pg_catalog.lpad(sequence_value, GREATEST(6, pg_catalog.length(sequence_value)), '0')
            FROM (SELECT pg_catalog.nextval('public.material_request_number_seq'::pg_catalog.regclass)::text AS sequence_value) AS next_number
        );
$$;

-- 4. STOCK TRANSFER NUMBER GENERATOR

CREATE FUNCTION public.next_stock_transfer_number()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        'TR-'
        || pg_catalog.to_char(CURRENT_DATE, 'YYYY')
        || '-'
        || (
            SELECT pg_catalog.lpad(sequence_value, GREATEST(6, pg_catalog.length(sequence_value)), '0')
            FROM (SELECT pg_catalog.nextval('public.stock_transfer_number_seq'::pg_catalog.regclass)::text AS sequence_value) AS next_number
        );
$$;

-- 5. FUNCTION PERMISSIONS

REVOKE ALL ON FUNCTION public.next_purchase_order_number()
FROM PUBLIC;

REVOKE ALL ON FUNCTION public.next_material_request_number()
FROM PUBLIC;

REVOKE ALL ON FUNCTION public.next_stock_transfer_number()
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.next_purchase_order_number()
TO authenticated;

GRANT EXECUTE ON FUNCTION public.next_material_request_number()
TO authenticated;

GRANT EXECUTE ON FUNCTION public.next_stock_transfer_number()
TO authenticated;

-- 6. APPLY NUMBER GENERATOR DEFAULTS

ALTER TABLE public.purchase_orders
ALTER COLUMN purchase_order_number
SET DEFAULT public.next_purchase_order_number();

ALTER TABLE public.material_requests
ALTER COLUMN request_number
SET DEFAULT public.next_material_request_number();

ALTER TABLE public.stock_transfers
ALTER COLUMN transfer_number
SET DEFAULT public.next_stock_transfer_number();

-- 7. PROTECT POSTED STOCK TRANSACTIONS

CREATE FUNCTION public.prevent_stock_transaction_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION USING
        ERRCODE = '55000',
        MESSAGE = 'Posted stock transactions cannot be changed or deleted. Record a correcting transaction instead.';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_stock_transaction_mutation()
FROM PUBLIC;

CREATE TRIGGER stock_transactions_immutable
BEFORE UPDATE OR DELETE
ON public.stock_transactions
FOR EACH ROW
EXECUTE FUNCTION public.prevent_stock_transaction_mutation();

-- 8. PREVENT TRUNCATION OF STOCK LEDGER

CREATE FUNCTION public.prevent_stock_transaction_truncate()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION USING
        ERRCODE = '55000',
        MESSAGE = 'The stock transaction ledger cannot be truncated.';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_stock_transaction_truncate()
FROM PUBLIC;

CREATE TRIGGER stock_transactions_no_truncate
BEFORE TRUNCATE
ON public.stock_transactions
FOR EACH STATEMENT
EXECUTE FUNCTION public.prevent_stock_transaction_truncate();

-- ============================================================
-- END SECTION 2
-- ============================================================


-- ============================================================
-- GRIDLINE INVENTORY
-- SECTION 3: CORRECTED STOCK OPERATIONS
-- Do not execute until the complete migration is reviewed.
-- ============================================================

-- 1. ITEM-LEVEL APPROVAL TRACKING

ALTER TABLE public.material_request_items
ADD COLUMN approval_status text NOT NULL DEFAULT 'Pending'
CHECK (approval_status IN ('Pending', 'Approved', 'Rejected'));

ALTER TABLE public.material_request_items
ADD COLUMN reviewed_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
ADD COLUMN reviewed_at timestamptz,
ADD COLUMN approval_notes text;

-- 2. LINK CONSUMPTION TO THE EXACT STOCK ISSUE

ALTER TABLE public.project_material_usage
ADD COLUMN issue_transaction_id uuid
REFERENCES public.stock_transactions(id) ON DELETE RESTRICT;

-- 3. LINK RETURNS TO THEIR ORIGINAL ISSUE

ALTER TABLE public.stock_transactions
ADD COLUMN related_transaction_id uuid
REFERENCES public.stock_transactions(id) ON DELETE RESTRICT;

ALTER TABLE public.project_material_usage
ADD CONSTRAINT project_usage_issue_transaction_required
CHECK (issue_transaction_id IS NOT NULL);

ALTER TABLE public.stock_transactions
    ADD CONSTRAINT inventory_issue_request_reference CHECK (
        (movement_type IN ('Project Issue', 'Project Return')) = (material_request_item_id IS NOT NULL)
    ),
    ADD CONSTRAINT inventory_return_issue_reference CHECK (
        (movement_type = 'Project Return') = (related_transaction_id IS NOT NULL)
    ),
    ADD CONSTRAINT inventory_receipt_item_reference CHECK (
        (movement_type = 'Purchase Receipt') = (purchase_order_item_id IS NOT NULL)
    ),
    ADD CONSTRAINT inventory_transfer_reference CHECK (
        (movement_type IN ('Transfer In', 'Transfer Out')) = (transfer_id IS NOT NULL)
    );

CREATE UNIQUE INDEX inventory_transfer_posting_once
    ON public.stock_transactions(transfer_id, material_id, movement_type)
    WHERE transfer_id IS NOT NULL;

CREATE INDEX project_usage_issue_transaction_idx
ON public.project_material_usage(issue_transaction_id);

CREATE INDEX stock_transactions_related_transaction_idx
ON public.stock_transactions(related_transaction_id)
WHERE related_transaction_id IS NOT NULL;

-- ============================================================
-- HELPER FUNCTIONS
-- ============================================================

-- 4. ROLE CHECK

CREATE FUNCTION public.inventory_user_has_role(p_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles r
        JOIN public.profiles p ON p.id = r.user_id AND p.is_active IS TRUE
        WHERE r.user_id = (SELECT auth.uid())
          AND r.role = p_role
    );
$$;

REVOKE ALL ON FUNCTION public.inventory_user_has_role(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.inventory_user_has_role(text) TO authenticated;

-- 5. REFRESH REQUEST STATUS FROM ITEM STATES

CREATE FUNCTION public.refresh_material_request_status(
    p_request_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_total integer;
    v_pending integer;
    v_approved numeric;
    v_issued numeric;
    v_status text;
BEGIN
    SELECT
        COUNT(*),
        COUNT(*) FILTER (WHERE approval_status = 'Pending'),
        COALESCE(SUM(quantity_approved), 0),
        COALESCE(SUM(quantity_issued), 0)
    INTO v_total, v_pending, v_approved, v_issued
    FROM public.material_request_items
    WHERE request_id = p_request_id;

    IF v_total = 0 THEN
        RAISE EXCEPTION 'A request must contain at least one item';
    END IF;

    IF v_pending = 0 AND v_approved > 0 AND v_issued >= v_approved THEN
        v_status := 'Issued';
    ELSIF v_issued > 0 THEN
        v_status := 'Partially Issued';
    ELSIF v_pending > 0 AND v_approved = 0 THEN
        v_status := 'Pending';
    ELSIF v_pending = 0 AND v_approved = 0 THEN
        v_status := 'Rejected';
    ELSIF v_pending > 0
       OR EXISTS (
            SELECT 1
            FROM public.material_request_items
            WHERE request_id = p_request_id
              AND approval_status = 'Rejected'
       ) THEN
        v_status := 'Partially Approved';
    ELSE
        v_status := 'Approved';
    END IF;

    UPDATE public.material_requests
    SET status = v_status,
        updated_at = pg_catalog.now()
    WHERE id = p_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_material_request_status(uuid)
FROM PUBLIC;

-- ============================================================
-- PURCHASE OPERATIONS
-- ============================================================

-- 6. APPROVE PURCHASE ORDER

-- Serialize workflow mutations before taking row locks. READ COMMITTED
-- lets subsequent statements see postings committed by the previous holder.
CREATE FUNCTION public.inventory_write_lock() RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF pg_catalog.current_setting('transaction_isolation') <> 'read committed' THEN
        RAISE EXCEPTION 'Inventory workflows require READ COMMITTED';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(20261124, 417);
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_write_lock() FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.approve_purchase_order(
    p_purchase_order_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_order public.purchase_orders%ROWTYPE;
BEGIN
    IF NOT (
        public.inventory_user_has_role('Administrator')
        OR public.inventory_user_has_role('Accounts / Finance')
    ) THEN
        RAISE EXCEPTION 'Not authorized to approve purchase orders';
    END IF;
    PERFORM public.inventory_write_lock();

    SELECT *
    INTO v_order
    FROM public.purchase_orders
    WHERE id = p_purchase_order_id
    FOR UPDATE;

    IF NOT FOUND OR v_order.status <> 'Draft' THEN
        RAISE EXCEPTION 'Purchase order not found or not in Draft status';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.purchase_order_items
        WHERE purchase_order_id = p_purchase_order_id
    ) THEN
        RAISE EXCEPTION 'Purchase order has no items';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.warehouses
        WHERE id = v_order.warehouse_id AND is_active
    ) THEN
        RAISE EXCEPTION 'Selected warehouse is inactive';
    END IF;

    UPDATE public.purchase_orders
    SET status = 'Approved',
        approved_by = (SELECT auth.uid()),
        approved_at = pg_catalog.now(),
        updated_at = pg_catalog.now()
    WHERE id = p_purchase_order_id;
END;
$$;

-- 7. RECEIVE PURCHASE ORDER ITEM

CREATE FUNCTION public.receive_purchase_order_item(
    p_item_id uuid,
    p_quantity numeric,
    p_receipt_key uuid,
    p_unit_cost numeric DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_item public.purchase_order_items%ROWTYPE;
    v_order public.purchase_orders%ROWTYPE;
    v_transaction_id uuid;
    v_cost numeric(14,2);
BEGIN
    IF NOT (
        public.inventory_user_has_role('Administrator')
        OR public.inventory_user_has_role('Accounts / Finance')
    ) THEN
        RAISE EXCEPTION 'Not authorized to receive purchases';
    END IF;
    PERFORM public.inventory_write_lock();

    IF p_receipt_key IS NULL THEN
        RAISE EXCEPTION 'A receipt idempotency key is required';
    END IF;

    SELECT id INTO v_transaction_id
    FROM public.stock_transactions
    WHERE receipt_key = p_receipt_key
      AND created_by = auth.uid()
      AND purchase_order_item_id = p_item_id
      AND quantity_delta = p_quantity
      AND (p_unit_cost IS NULL OR unit_cost = p_unit_cost);
    IF FOUND THEN RETURN v_transaction_id; END IF;

    IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity >= 100000000000 OR p_quantity <> pg_catalog.round(p_quantity, 3) THEN
        RAISE EXCEPTION 'Receipt quantity must be positive';
    END IF;

    SELECT * INTO v_item
    FROM public.purchase_order_items
    WHERE id = p_item_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Purchase order item not found';
    END IF;

    SELECT * INTO v_order
    FROM public.purchase_orders
    WHERE id = v_item.purchase_order_id
    FOR UPDATE;

    IF v_order.status NOT IN ('Approved', 'Partially Received') THEN
        RAISE EXCEPTION 'Purchase order is not approved for receipt';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.warehouses
        WHERE id = v_order.warehouse_id AND is_active
    ) THEN
        RAISE EXCEPTION 'Receiving warehouse is inactive';
    END IF;

    IF v_item.quantity_received + p_quantity > v_item.quantity_ordered THEN
        RAISE EXCEPTION 'Receipt exceeds outstanding ordered quantity';
    END IF;

    PERFORM 1 FROM public.materials
    WHERE id = v_item.material_id AND is_active
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Material is inactive or missing';
    END IF;

    IF p_unit_cost IS NOT NULL AND (p_unit_cost < 0 OR p_unit_cost >= 1000000000000
        OR p_unit_cost <> pg_catalog.round(p_unit_cost, 2)) THEN
        RAISE EXCEPTION 'Invalid receipt cost';
    END IF;

    v_cost := COALESCE(p_unit_cost, v_item.unit_cost);

    IF v_cost < 0 THEN
        RAISE EXCEPTION 'Unit cost cannot be negative';
    END IF;

    INSERT INTO public.stock_transactions (
        warehouse_id, material_id, movement_type,
        quantity_delta, purchase_order_item_id,
        unit_cost, created_by, receipt_key
    )
    VALUES (
        v_order.warehouse_id, v_item.material_id, 'Purchase Receipt',
        p_quantity, v_item.id, v_cost, (SELECT auth.uid()), p_receipt_key
    )
    RETURNING id INTO v_transaction_id;

    UPDATE public.purchase_order_items
    SET quantity_received = quantity_received + p_quantity
    WHERE id = v_item.id;

    UPDATE public.purchase_orders po
    SET status = CASE
        WHEN NOT EXISTS (
            SELECT 1 FROM public.purchase_order_items poi
            WHERE poi.purchase_order_id = po.id
              AND poi.quantity_received < poi.quantity_ordered
        ) THEN 'Received'
        ELSE 'Partially Received'
    END,
    updated_at = pg_catalog.now()
    WHERE po.id = v_order.id;

    RETURN v_transaction_id;
END;
$$;

-- ============================================================
-- MATERIAL REQUEST OPERATIONS
-- ============================================================

-- 8. APPROVE ONE REQUEST ITEM

CREATE FUNCTION public.approve_material_request_item(
    p_item_id uuid,
    p_quantity_approved numeric,
    p_review_notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_item public.material_request_items%ROWTYPE;
    v_request public.material_requests%ROWTYPE;
BEGIN
    IF NOT (
        public.inventory_user_has_role('Administrator')
        OR public.inventory_user_has_role('Project Manager')
    ) THEN
        RAISE EXCEPTION 'Not authorized to approve material requests';
    END IF;
    PERFORM public.inventory_write_lock();

    IF p_quantity_approved IS NULL OR p_quantity_approved <= 0 OR p_quantity_approved >= 100000000000 OR p_quantity_approved <> pg_catalog.round(p_quantity_approved, 3) THEN
        RAISE EXCEPTION 'Approved quantity must be positive';
    END IF;

    SELECT * INTO v_item
    FROM public.material_request_items
    WHERE id = p_item_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Request item not found';
    END IF;

    SELECT * INTO v_request
    FROM public.material_requests
    WHERE id = v_item.request_id
    FOR UPDATE;

    IF NOT public.inventory_user_has_role('Administrator')
       AND NOT EXISTS (
           SELECT 1 FROM public.project_members pm
           WHERE pm.project_id = v_request.project_id
             AND pm.user_id = (SELECT auth.uid())
       ) THEN
        RAISE EXCEPTION 'Project Manager is not assigned to this project';
    END IF;

    IF v_item.approval_status <> 'Pending' THEN
        RAISE EXCEPTION 'Request item has already been reviewed';
    END IF;

    IF p_quantity_approved > v_item.quantity_requested THEN
        RAISE EXCEPTION 'Approved quantity exceeds requested quantity';
    END IF;

    UPDATE public.material_request_items
    SET quantity_approved = p_quantity_approved,
        approval_status = 'Approved',
        reviewed_by = (SELECT auth.uid()),
        reviewed_at = pg_catalog.now(),
        approval_notes = p_review_notes
    WHERE id = p_item_id;

    PERFORM public.refresh_material_request_status(v_request.id);
END;
$$;

-- 9. REJECT ONE REQUEST ITEM

CREATE FUNCTION public.reject_material_request_item(
    p_item_id uuid,
    p_review_notes text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_item public.material_request_items%ROWTYPE;
    v_request public.material_requests%ROWTYPE;
BEGIN
    IF NOT (
        public.inventory_user_has_role('Administrator')
        OR public.inventory_user_has_role('Project Manager')
    ) THEN
        RAISE EXCEPTION 'Not authorized to reject material requests';
    END IF;
    PERFORM public.inventory_write_lock();

    IF p_review_notes IS NULL OR btrim(p_review_notes) = '' THEN
        RAISE EXCEPTION 'A rejection reason is required';
    END IF;

    SELECT * INTO v_item
    FROM public.material_request_items
    WHERE id = p_item_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Request item not found';
    END IF;

    SELECT * INTO v_request
    FROM public.material_requests
    WHERE id = v_item.request_id
    FOR UPDATE;

    IF NOT public.inventory_user_has_role('Administrator')
       AND NOT EXISTS (
           SELECT 1 FROM public.project_members pm
           WHERE pm.project_id = v_request.project_id
             AND pm.user_id = (SELECT auth.uid())
       ) THEN
        RAISE EXCEPTION 'Project Manager is not assigned to this project';
    END IF;

    IF v_item.approval_status <> 'Pending' THEN
        RAISE EXCEPTION 'Request item has already been reviewed';
    END IF;

    UPDATE public.material_request_items
    SET quantity_approved = 0,
        approval_status = 'Rejected',
        reviewed_by = (SELECT auth.uid()),
        reviewed_at = pg_catalog.now(),
        approval_notes = p_review_notes
    WHERE id = p_item_id;

    PERFORM public.refresh_material_request_status(v_request.id);
END;
$$;

-- 10. ISSUE APPROVED MATERIAL TO PROJECT

CREATE FUNCTION public.issue_material_request_item(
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

    INSERT INTO public.stock_transactions (
        warehouse_id, material_id, movement_type,
        quantity_delta, project_id,
        material_request_item_id, created_by
    )
    VALUES (
        p_warehouse_id, v_item.material_id, 'Project Issue',
        -p_quantity, v_request.project_id,
        v_item.id, (SELECT auth.uid())
    )
    RETURNING id INTO v_transaction_id;

    UPDATE public.material_request_items
    SET quantity_issued = quantity_issued + p_quantity
    WHERE id = v_item.id;

    PERFORM public.refresh_material_request_status(v_request.id);

    RETURN v_transaction_id;
END;
$$;

-- ============================================================
-- PROJECT CONSUMPTION AND RETURNS
-- ============================================================

-- 11. RECORD CONSUMPTION AGAINST A SPECIFIC ISSUE

CREATE FUNCTION public.record_project_material_consumption(
    p_issue_transaction_id uuid,
    p_quantity numeric,
    p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_issue public.stock_transactions%ROWTYPE;
    v_request public.material_requests%ROWTYPE;
    v_consumed numeric;
    v_returned numeric;
    v_usage_id uuid;
BEGIN
    IF NOT (
        public.inventory_user_has_role('Administrator')
        OR public.inventory_user_has_role('Field Staff')
    ) THEN
        RAISE EXCEPTION 'Not authorized to record project consumption';
    END IF;
    PERFORM public.inventory_write_lock();

    IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity >= 100000000000 OR p_quantity <> pg_catalog.round(p_quantity, 3) THEN
        RAISE EXCEPTION 'Consumption quantity must be positive';
    END IF;

    SELECT * INTO v_issue
    FROM public.stock_transactions
    WHERE id = p_issue_transaction_id
      AND movement_type = 'Project Issue'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Original project issue not found';
    END IF;

    SELECT mr.* INTO v_request
    FROM public.material_request_items ri
    JOIN public.material_requests mr ON mr.id = ri.request_id
    WHERE ri.id = v_issue.material_request_item_id
    FOR UPDATE OF mr;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Original material request not found';
    END IF;

    IF NOT public.inventory_user_has_role('Administrator')
       AND NOT EXISTS (
           SELECT 1 FROM public.project_members pm
           WHERE pm.project_id = v_request.project_id
             AND pm.user_id = (SELECT auth.uid())
       ) THEN
        RAISE EXCEPTION 'User is not assigned to this project';
    END IF;

    SELECT COALESCE(SUM(quantity_consumed), 0)
    INTO v_consumed
    FROM public.project_material_usage
    WHERE issue_transaction_id = v_issue.id;

    SELECT COALESCE(SUM(quantity_delta), 0)
    INTO v_returned
    FROM public.stock_transactions
    WHERE related_transaction_id = v_issue.id
      AND movement_type = 'Project Return';

    IF v_consumed + v_returned + p_quantity > -v_issue.quantity_delta THEN
        RAISE EXCEPTION 'Consumption exceeds unreturned issued quantity';
    END IF;

    INSERT INTO public.project_material_usage (
        issue_transaction_id,
        project_id, material_id, warehouse_id,
        quantity_consumed, notes, recorded_by
    )
    VALUES (
        v_issue.id,
        v_request.project_id,
        v_issue.material_id,
        v_issue.warehouse_id,
        p_quantity,
        p_notes,
        (SELECT auth.uid())
    )
    RETURNING id INTO v_usage_id;

    RETURN v_usage_id;
END;
$$;

-- 12. CONFIRM RETURN TO THE ORIGINAL ISSUE WAREHOUSE

CREATE FUNCTION public.return_project_material(
    p_issue_transaction_id uuid,
    p_quantity numeric,
    p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_issue public.stock_transactions%ROWTYPE;
    v_request_item public.material_request_items%ROWTYPE;
    v_request public.material_requests%ROWTYPE;
    v_consumed numeric;
    v_returned numeric;
    v_transaction_id uuid;
BEGIN
    IF NOT (
        public.inventory_user_has_role('Administrator')
        OR public.inventory_user_has_role('Accounts / Finance')
    ) THEN
        RAISE EXCEPTION 'Not authorized to confirm material returns';
    END IF;
    PERFORM public.inventory_write_lock();

    IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity >= 100000000000 OR p_quantity <> pg_catalog.round(p_quantity, 3) THEN
        RAISE EXCEPTION 'Return quantity must be positive';
    END IF;

    SELECT * INTO v_issue
    FROM public.stock_transactions
    WHERE id = p_issue_transaction_id
      AND movement_type = 'Project Issue'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Original project issue not found';
    END IF;

    SELECT ri.* INTO v_request_item
    FROM public.material_request_items ri
    WHERE ri.id = v_issue.material_request_item_id
    FOR UPDATE;

    SELECT mr.* INTO v_request
    FROM public.material_requests mr
    WHERE mr.id = v_request_item.request_id
    FOR UPDATE;

    SELECT COALESCE(SUM(quantity_consumed), 0)
    INTO v_consumed
    FROM public.project_material_usage
    WHERE issue_transaction_id = v_issue.id;

    SELECT COALESCE(SUM(quantity_delta), 0)
    INTO v_returned
    FROM public.stock_transactions
    WHERE related_transaction_id = v_issue.id
      AND movement_type = 'Project Return';

    IF v_consumed + v_returned + p_quantity > -v_issue.quantity_delta THEN
        RAISE EXCEPTION 'Return exceeds unconsumed issued quantity';
    END IF;

    PERFORM 1 FROM public.materials
    WHERE id = v_issue.material_id AND is_active
    FOR UPDATE;
    IF NOT FOUND OR NOT EXISTS (
        SELECT 1 FROM public.warehouses WHERE id = v_issue.warehouse_id AND is_active
    ) THEN
        RAISE EXCEPTION 'Original warehouse or material is inactive';
    END IF;

    INSERT INTO public.stock_transactions (
        warehouse_id, material_id, movement_type,
        quantity_delta, project_id,
        material_request_item_id, related_transaction_id,
        notes, created_by
    )
    VALUES (
        v_issue.warehouse_id,
        v_issue.material_id,
        'Project Return',
        p_quantity,
        v_request.project_id,
        v_request_item.id,
        v_issue.id,
        p_notes,
        (SELECT auth.uid())
    )
    RETURNING id INTO v_transaction_id;

    RETURN v_transaction_id;
END;
$$;

-- ============================================================
-- WAREHOUSE TRANSFERS
-- ============================================================

-- 13. COMPLETE TRANSFER ATOMICALLY

CREATE FUNCTION public.complete_stock_transfer(
    p_transfer_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_transfer public.stock_transfers%ROWTYPE;
    v_item public.stock_transfer_items%ROWTYPE;
    v_stock numeric;
BEGIN
    IF NOT (
        public.inventory_user_has_role('Administrator')
        OR public.inventory_user_has_role('Accounts / Finance')
    ) THEN
        RAISE EXCEPTION 'Not authorized to complete stock transfers';
    END IF;
    PERFORM public.inventory_write_lock();

    SELECT * INTO v_transfer
    FROM public.stock_transfers
    WHERE id = p_transfer_id
    FOR UPDATE;

    IF NOT FOUND OR v_transfer.status <> 'Draft' THEN
        RAISE EXCEPTION 'Transfer not found or not in Draft status';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.warehouses
        WHERE id = v_transfer.source_warehouse_id AND is_active
    ) OR NOT EXISTS (
        SELECT 1 FROM public.warehouses
        WHERE id = v_transfer.destination_warehouse_id AND is_active
    ) THEN
        RAISE EXCEPTION 'Both transfer warehouses must be active';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.stock_transfer_items
        WHERE transfer_id = p_transfer_id
    ) THEN
        RAISE EXCEPTION 'Transfer has no items';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.stock_transfer_items ti
        JOIN public.materials m ON m.id = ti.material_id
        WHERE ti.transfer_id = p_transfer_id AND NOT m.is_active
    ) THEN
        RAISE EXCEPTION 'Transfer contains inactive materials';
    END IF;

    -- Lock all materials in deterministic order.
    PERFORM 1
    FROM public.materials m
    JOIN public.stock_transfer_items ti ON ti.material_id = m.id
    WHERE ti.transfer_id = p_transfer_id
    ORDER BY m.id
    FOR UPDATE OF m;

    FOR v_item IN
        SELECT *
        FROM public.stock_transfer_items
        WHERE transfer_id = p_transfer_id
        ORDER BY material_id
    LOOP
        SELECT COALESCE(SUM(quantity_delta), 0)
        INTO v_stock
        FROM public.stock_transactions
        WHERE warehouse_id = v_transfer.source_warehouse_id
          AND material_id = v_item.material_id;

        IF v_stock < v_item.quantity THEN
            RAISE EXCEPTION 'Insufficient stock for material %',
                v_item.material_id;
        END IF;
    END LOOP;

    -- All checks pass before either side of any transfer is posted.
    FOR v_item IN
        SELECT *
        FROM public.stock_transfer_items
        WHERE transfer_id = p_transfer_id
        ORDER BY material_id
    LOOP
        INSERT INTO public.stock_transactions (
            warehouse_id, material_id, movement_type,
            quantity_delta, transfer_id, created_by
        )
        VALUES
        (
            v_transfer.source_warehouse_id,
            v_item.material_id,
            'Transfer Out',
            -v_item.quantity,
            v_transfer.id,
            (SELECT auth.uid())
        ),
        (
            v_transfer.destination_warehouse_id,
            v_item.material_id,
            'Transfer In',
            v_item.quantity,
            v_transfer.id,
            (SELECT auth.uid())
        );
    END LOOP;

    UPDATE public.stock_transfers
    SET status = 'Completed',
        completed_by = (SELECT auth.uid()),
        completed_at = pg_catalog.now()
    WHERE id = p_transfer_id;
END;
$$;

-- ============================================================
-- INVENTORY ADJUSTMENTS
-- ============================================================

-- 14. ADMINISTRATOR-ONLY ADJUSTMENT

CREATE FUNCTION public.record_inventory_adjustment(
    p_warehouse_id uuid,
    p_material_id uuid,
    p_quantity_delta numeric,
    p_notes text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_stock numeric;
    v_type text;
    v_transaction_id uuid;
BEGIN
    PERFORM public.inventory_write_lock();
    IF NOT public.inventory_user_has_role('Administrator') THEN
        RAISE EXCEPTION 'Only Administrators can adjust inventory';
    END IF;

    IF p_quantity_delta IS NULL OR p_quantity_delta = 0 OR pg_catalog.abs(p_quantity_delta) >= 100000000000 OR p_quantity_delta <> pg_catalog.round(p_quantity_delta, 3) THEN
        RAISE EXCEPTION 'Adjustment quantity cannot be zero';
    END IF;

    IF p_notes IS NULL OR btrim(p_notes) = '' THEN
        RAISE EXCEPTION 'An adjustment reason is required';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.warehouses
        WHERE id = p_warehouse_id AND is_active
    ) THEN
        RAISE EXCEPTION 'Warehouse is inactive or missing';
    END IF;

    PERFORM 1 FROM public.materials
    WHERE id = p_material_id AND is_active
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Material is inactive or missing';
    END IF;

    SELECT COALESCE(SUM(quantity_delta), 0)
    INTO v_stock
    FROM public.stock_transactions
    WHERE warehouse_id = p_warehouse_id
      AND material_id = p_material_id;

    IF v_stock + p_quantity_delta < 0 THEN
        RAISE EXCEPTION 'Adjustment would make stock negative';
    END IF;

    v_type := CASE
        WHEN p_quantity_delta > 0 THEN 'Adjustment In'
        ELSE 'Adjustment Out'
    END;

    INSERT INTO public.stock_transactions (
        warehouse_id, material_id, movement_type,
        quantity_delta, notes, created_by
    )
    VALUES (
        p_warehouse_id, p_material_id, v_type,
        p_quantity_delta, p_notes, (SELECT auth.uid())
    )
    RETURNING id INTO v_transaction_id;

    RETURN v_transaction_id;
END;
$$;

-- ============================================================
-- FUNCTION PERMISSIONS
-- ============================================================

REVOKE ALL ON FUNCTION public.approve_purchase_order(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.receive_purchase_order_item(uuid,numeric,uuid,numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_material_request_item(uuid,numeric,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reject_material_request_item(uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.issue_material_request_item(uuid,uuid,numeric) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_project_material_consumption(uuid,numeric,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.return_project_material(uuid,numeric,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_stock_transfer(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_inventory_adjustment(uuid,uuid,numeric,text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.approve_purchase_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.receive_purchase_order_item(uuid,numeric,uuid,numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_material_request_item(uuid,numeric,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_material_request_item(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.issue_material_request_item(uuid,uuid,numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_project_material_consumption(uuid,numeric,text) TO authenticated;
REVOKE ALL ON FUNCTION public.return_project_material(uuid,numeric,text) FROM authenticated, anon;
GRANT EXECUTE ON FUNCTION public.complete_stock_transfer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_inventory_adjustment(uuid,uuid,numeric,text) TO authenticated;

-- ============================================================
-- END SECTION 3
-- ============================================================
-- Workflow creation, return initiation and opening balances.
CREATE FUNCTION public.inventory_project_member(p_project uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.project_members pm
        JOIN public.profiles p ON p.id = pm.user_id AND p.is_active IS TRUE
        WHERE pm.project_id = p_project AND pm.user_id = auth.uid()
    );
$$;
REVOKE ALL ON FUNCTION public.inventory_project_member(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.inventory_project_member(uuid) TO authenticated;

-- A return request records intent. Only confirmation posts physical stock.
CREATE TABLE public.inventory_return_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_transaction_id uuid NOT NULL REFERENCES public.stock_transactions(id) ON DELETE RESTRICT,
    requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    quantity numeric(14,3) NOT NULL CHECK (quantity > 0),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    return_transaction_id uuid UNIQUE REFERENCES public.stock_transactions(id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX inventory_one_pending_return
    ON public.inventory_return_requests(issue_transaction_id)
    WHERE return_transaction_id IS NULL;
CREATE INDEX inventory_return_issue_idx ON public.inventory_return_requests(issue_transaction_id);

CREATE FUNCTION public.create_inventory_purchase_order(p_supplier uuid, p_warehouse uuid, p_items jsonb, p_notes text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_id uuid;
    item record;
BEGIN
    IF NOT (public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')) THEN
        RAISE EXCEPTION 'Inventory operation is not authorized';
    END IF;
    PERFORM public.inventory_write_lock();
    IF p_items IS NULL OR pg_catalog.jsonb_typeof(p_items) <> 'array' THEN
        RAISE EXCEPTION 'Items must be an array';
    END IF;
    IF pg_catalog.jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'At least one item is required';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.suppliers WHERE id = p_supplier AND is_active)
       OR NOT EXISTS (SELECT 1 FROM public.warehouses WHERE id = p_warehouse AND is_active) THEN
        RAISE EXCEPTION 'Supplier and warehouse must be active';
    END IF;
    INSERT INTO public.purchase_orders (supplier_id, warehouse_id, notes, created_by)
    VALUES (p_supplier, p_warehouse, p_notes, auth.uid()) RETURNING id INTO v_id;
    FOR item IN SELECT * FROM pg_catalog.jsonb_to_recordset(p_items)
        AS line(material_id uuid, quantity numeric, unit_cost numeric)
        ORDER BY material_id
    LOOP
        IF item.quantity IS NULL OR item.quantity <= 0 OR item.quantity >= 100000000000
           OR item.quantity <> pg_catalog.round(item.quantity, 3)
           OR NOT EXISTS (SELECT 1 FROM public.materials WHERE id = item.material_id AND is_active) THEN
            RAISE EXCEPTION 'Each item requires an active material and a positive quantity with up to three decimals';
        END IF;
        IF item.unit_cost IS NULL OR item.unit_cost < 0 OR item.unit_cost >= 1000000000000
           OR item.unit_cost <> pg_catalog.round(item.unit_cost, 2) THEN
            RAISE EXCEPTION 'Invalid unit cost';
        END IF;
        INSERT INTO public.purchase_order_items (purchase_order_id, material_id, quantity_ordered, unit_cost)
        VALUES (v_id, item.material_id, item.quantity, item.unit_cost);
    END LOOP;
    UPDATE public.purchase_orders SET subtotal = (
        SELECT sum(pg_catalog.round(quantity_ordered * unit_cost, 2))
        FROM public.purchase_order_items WHERE purchase_order_id = v_id
    ) WHERE id = v_id;
    RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_inventory_purchase_order(uuid,uuid,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_inventory_purchase_order(uuid,uuid,jsonb,text) TO authenticated;

CREATE FUNCTION public.create_inventory_material_request(p_project uuid, p_items jsonb, p_required_by date DEFAULT NULL, p_purpose text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_id uuid;
    item record;
BEGIN
    IF NOT (public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Field Staff')) THEN
        RAISE EXCEPTION 'Inventory operation is not authorized';
    END IF;
    PERFORM public.inventory_write_lock();
    IF p_items IS NULL OR pg_catalog.jsonb_typeof(p_items) <> 'array' THEN
        RAISE EXCEPTION 'Items must be an array';
    END IF;
    IF pg_catalog.jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'At least one item is required';
    END IF;
    IF NOT public.inventory_user_has_role('Administrator') AND NOT public.inventory_project_member(p_project) THEN
        RAISE EXCEPTION 'Project assignment required';
    END IF;
    INSERT INTO public.material_requests (project_id, required_by, purpose, requested_by)
    VALUES (p_project, p_required_by, p_purpose, auth.uid()) RETURNING id INTO v_id;
    FOR item IN SELECT * FROM pg_catalog.jsonb_to_recordset(p_items)
        AS line(material_id uuid, quantity numeric, unit_cost numeric)
        ORDER BY material_id
    LOOP
        IF item.quantity IS NULL OR item.quantity <= 0 OR item.quantity >= 100000000000
           OR item.quantity <> pg_catalog.round(item.quantity, 3)
           OR NOT EXISTS (SELECT 1 FROM public.materials WHERE id = item.material_id AND is_active) THEN
            RAISE EXCEPTION 'Each item requires an active material and a positive quantity with up to three decimals';
        END IF;
        INSERT INTO public.material_request_items (request_id, material_id, quantity_requested)
        VALUES (v_id, item.material_id, item.quantity);
    END LOOP;

    RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_inventory_material_request(uuid,jsonb,date,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_inventory_material_request(uuid,jsonb,date,text) TO authenticated;

CREATE FUNCTION public.create_inventory_transfer(p_source uuid, p_destination uuid, p_items jsonb, p_notes text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_id uuid;
    item record;
BEGIN
    IF NOT (public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')) THEN
        RAISE EXCEPTION 'Inventory operation is not authorized';
    END IF;
    PERFORM public.inventory_write_lock();
    IF p_items IS NULL OR pg_catalog.jsonb_typeof(p_items) <> 'array' THEN
        RAISE EXCEPTION 'Items must be an array';
    END IF;
    IF pg_catalog.jsonb_array_length(p_items) = 0 THEN
        RAISE EXCEPTION 'At least one item is required';
    END IF;
    IF (SELECT count(*) FROM public.warehouses WHERE id IN (p_source, p_destination) AND is_active) <> 2 THEN
        RAISE EXCEPTION 'Transfer requires two distinct active warehouses';
    END IF;
    INSERT INTO public.stock_transfers (source_warehouse_id, destination_warehouse_id, notes, initiated_by)
    VALUES (p_source, p_destination, p_notes, auth.uid()) RETURNING id INTO v_id;
    FOR item IN SELECT * FROM pg_catalog.jsonb_to_recordset(p_items)
        AS line(material_id uuid, quantity numeric, unit_cost numeric)
        ORDER BY material_id
    LOOP
        IF item.quantity IS NULL OR item.quantity <= 0 OR item.quantity >= 100000000000
           OR item.quantity <> pg_catalog.round(item.quantity, 3)
           OR NOT EXISTS (SELECT 1 FROM public.materials WHERE id = item.material_id AND is_active) THEN
            RAISE EXCEPTION 'Each item requires an active material and a positive quantity with up to three decimals';
        END IF;
        INSERT INTO public.stock_transfer_items (transfer_id, material_id, quantity)
        VALUES (v_id, item.material_id, item.quantity);
    END LOOP;

    RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_inventory_transfer(uuid,uuid,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_inventory_transfer(uuid,uuid,jsonb,text) TO authenticated;

CREATE FUNCTION public.initialize_inventory_opening_stock(p_warehouse uuid, p_material uuid, p_quantity numeric, p_notes text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_id uuid;
BEGIN
    IF NOT (public.inventory_user_has_role('Administrator')) THEN
        RAISE EXCEPTION 'Inventory operation is not authorized';
    END IF;
    PERFORM public.inventory_write_lock();
    IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity >= 100000000000
       OR p_quantity <> pg_catalog.round(p_quantity, 3) THEN
        RAISE EXCEPTION 'Invalid opening quantity';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.warehouses WHERE id = p_warehouse AND is_active)
       OR NOT EXISTS (SELECT 1 FROM public.materials WHERE id = p_material AND is_active) THEN
        RAISE EXCEPTION 'Warehouse and material must be active';
    END IF;
    IF EXISTS (SELECT 1 FROM public.stock_transactions WHERE warehouse_id = p_warehouse AND material_id = p_material) THEN
        RAISE EXCEPTION 'Opening stock must be the first posting for this warehouse and material';
    END IF;
    INSERT INTO public.stock_transactions (warehouse_id, material_id, movement_type, quantity_delta, notes, created_by)
    VALUES (p_warehouse, p_material, 'Opening', p_quantity, p_notes, auth.uid()) RETURNING id INTO v_id;
    RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.initialize_inventory_opening_stock(uuid,uuid,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.initialize_inventory_opening_stock(uuid,uuid,numeric,text) TO authenticated;

CREATE FUNCTION public.initiate_inventory_return(p_issue uuid, p_quantity numeric, p_notes text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_id uuid;
    issue public.stock_transactions%ROWTYPE;
BEGIN
    IF NOT (public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Field Staff')) THEN
        RAISE EXCEPTION 'Inventory operation is not authorized';
    END IF;
    PERFORM public.inventory_write_lock();
    SELECT * INTO issue FROM public.stock_transactions WHERE id = p_issue AND movement_type = 'Project Issue';
    IF NOT FOUND OR (NOT public.inventory_user_has_role('Administrator')
        AND NOT public.inventory_project_member(issue.project_id)) THEN
        RAISE EXCEPTION 'Original issue unavailable';
    END IF;
    IF p_quantity IS NULL OR p_quantity <= 0 OR p_quantity <> pg_catalog.round(p_quantity, 3)
       OR p_quantity > -issue.quantity_delta
        - (SELECT coalesce(sum(quantity_consumed), 0) FROM public.project_material_usage WHERE issue_transaction_id = p_issue)
        - (SELECT coalesce(sum(quantity_delta), 0) FROM public.stock_transactions WHERE related_transaction_id = p_issue AND movement_type = 'Project Return') THEN
        RAISE EXCEPTION 'Return exceeds remaining allocation or has invalid precision';
    END IF;
    INSERT INTO public.inventory_return_requests (issue_transaction_id, requested_by, quantity, notes)
    VALUES (p_issue, auth.uid(), p_quantity, p_notes) RETURNING id INTO v_id;
    RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.initiate_inventory_return(uuid,numeric,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.initiate_inventory_return(uuid,numeric,text) TO authenticated;

CREATE FUNCTION public.confirm_inventory_return(p_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_id uuid;
    request public.inventory_return_requests%ROWTYPE;
BEGIN
    IF NOT (public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')) THEN
        RAISE EXCEPTION 'Inventory operation is not authorized';
    END IF;
    PERFORM public.inventory_write_lock();
    SELECT * INTO request FROM public.inventory_return_requests WHERE id = p_request FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Return request unavailable'; END IF;
    IF request.return_transaction_id IS NOT NULL THEN RETURN request.return_transaction_id; END IF;
    v_id := public.return_project_material(request.issue_transaction_id, request.quantity, request.notes);
    UPDATE public.inventory_return_requests SET return_transaction_id = v_id WHERE id = p_request;
    RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_inventory_return(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_inventory_return(uuid) TO authenticated;

CREATE FUNCTION public.cancel_inventory_return(p_request uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_id uuid;
BEGIN
    IF NOT (public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance') OR public.inventory_user_has_role('Field Staff')) THEN
        RAISE EXCEPTION 'Inventory operation is not authorized';
    END IF;
    PERFORM public.inventory_write_lock();
    DELETE FROM public.inventory_return_requests
    WHERE id = p_request AND return_transaction_id IS NULL
      AND (public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')
           OR (requested_by = auth.uid() AND EXISTS (
               SELECT 1 FROM public.stock_transactions t WHERE t.id = issue_transaction_id
                   AND public.inventory_project_member(t.project_id))))
    RETURNING id INTO v_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Pending return request unavailable'; END IF;
    RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_inventory_return(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_inventory_return(uuid) TO authenticated;

-- Restrict all API table access to the explicitly granted operations.

ALTER TABLE public.warehouses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.warehouses FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.warehouses TO authenticated;
CREATE POLICY inventory_read ON public.warehouses FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')) OR ((public.inventory_user_has_role('Project Manager') OR public.inventory_user_has_role('Field Staff')) AND is_active));

ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.materials FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.materials TO authenticated;
CREATE POLICY inventory_read ON public.materials FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')) OR ((public.inventory_user_has_role('Project Manager') OR public.inventory_user_has_role('Field Staff')) AND is_active));

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.suppliers FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.suppliers TO authenticated;
CREATE POLICY inventory_read ON public.suppliers FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')));

ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.purchase_orders FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.purchase_orders TO authenticated;
CREATE POLICY inventory_read ON public.purchase_orders FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')));

ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.purchase_order_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.purchase_order_items TO authenticated;
CREATE POLICY inventory_read ON public.purchase_order_items FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')));

ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.stock_transfers FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.stock_transfers TO authenticated;
CREATE POLICY inventory_read ON public.stock_transfers FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')));

ALTER TABLE public.stock_transfer_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.stock_transfer_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.stock_transfer_items TO authenticated;
CREATE POLICY inventory_read ON public.stock_transfer_items FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')));

ALTER TABLE public.material_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.material_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.material_requests TO authenticated;
CREATE POLICY inventory_read ON public.material_requests FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')) OR ((public.inventory_user_has_role('Project Manager') OR public.inventory_user_has_role('Field Staff')) AND public.inventory_project_member(project_id)));

ALTER TABLE public.material_request_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.material_request_items FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.material_request_items TO authenticated;
CREATE POLICY inventory_read ON public.material_request_items FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.material_requests r WHERE r.id = request_id));

ALTER TABLE public.stock_transactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.stock_transactions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.stock_transactions TO authenticated;
CREATE POLICY inventory_read ON public.stock_transactions FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')) OR ((public.inventory_user_has_role('Project Manager') OR public.inventory_user_has_role('Field Staff')) AND public.inventory_project_member(project_id)));

ALTER TABLE public.project_material_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.project_material_usage FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.project_material_usage TO authenticated;
CREATE POLICY inventory_read ON public.project_material_usage FOR SELECT TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')) OR ((public.inventory_user_has_role('Project Manager') OR public.inventory_user_has_role('Field Staff')) AND public.inventory_project_member(project_id)));

ALTER TABLE public.inventory_return_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.inventory_return_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.inventory_return_requests TO authenticated;
CREATE POLICY inventory_read ON public.inventory_return_requests FOR SELECT TO authenticated
    USING (EXISTS (SELECT 1 FROM public.stock_transactions t WHERE t.id = issue_transaction_id));

-- Catalogue changes take the same transaction lock as workflow calls.
CREATE FUNCTION public.lock_inventory_catalogue() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NOT ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance'))) THEN
        RAISE EXCEPTION 'Catalogue change is not authorized';
    END IF;
    PERFORM public.inventory_write_lock();
    RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.lock_inventory_catalogue() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.stamp_inventory_catalogue() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.created_by := auth.uid();
    END IF;
    NEW.updated_at := pg_catalog.now();
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.stamp_inventory_catalogue() FROM PUBLIC, anon, authenticated, service_role;

GRANT INSERT (warehouse_code, name, location, manager_id, is_active) ON public.warehouses TO authenticated;
GRANT UPDATE (name, location, manager_id, is_active) ON public.warehouses TO authenticated;
CREATE POLICY inventory_catalogue_insert ON public.warehouses FOR INSERT TO authenticated
    WITH CHECK ((public.inventory_user_has_role('Administrator')) AND created_by = auth.uid());
CREATE POLICY inventory_catalogue_update ON public.warehouses FOR UPDATE TO authenticated
    USING (public.inventory_user_has_role('Administrator')) WITH CHECK (public.inventory_user_has_role('Administrator'));
CREATE TRIGGER inventory_catalogue_lock BEFORE INSERT OR UPDATE ON public.warehouses
    FOR EACH STATEMENT EXECUTE FUNCTION public.lock_inventory_catalogue();
CREATE TRIGGER inventory_catalogue_stamp BEFORE INSERT OR UPDATE ON public.warehouses
    FOR EACH ROW EXECUTE FUNCTION public.stamp_inventory_catalogue();

GRANT INSERT (material_code, name, description, category, unit, low_stock_threshold, default_unit_cost, is_active) ON public.materials TO authenticated;
GRANT UPDATE (name, description, category, unit, low_stock_threshold, default_unit_cost, is_active) ON public.materials TO authenticated;
CREATE POLICY inventory_catalogue_insert ON public.materials FOR INSERT TO authenticated
    WITH CHECK ((public.inventory_user_has_role('Administrator')) AND created_by = auth.uid());
CREATE POLICY inventory_catalogue_update ON public.materials FOR UPDATE TO authenticated
    USING (public.inventory_user_has_role('Administrator')) WITH CHECK (public.inventory_user_has_role('Administrator'));
CREATE TRIGGER inventory_catalogue_lock BEFORE INSERT OR UPDATE ON public.materials
    FOR EACH STATEMENT EXECUTE FUNCTION public.lock_inventory_catalogue();
CREATE TRIGGER inventory_catalogue_stamp BEFORE INSERT OR UPDATE ON public.materials
    FOR EACH ROW EXECUTE FUNCTION public.stamp_inventory_catalogue();

GRANT INSERT (supplier_code, name, contact_person, email, phone, address, tax_identifier, notes, is_active) ON public.suppliers TO authenticated;
GRANT UPDATE (name, contact_person, email, phone, address, tax_identifier, notes, is_active) ON public.suppliers TO authenticated;
CREATE POLICY inventory_catalogue_insert ON public.suppliers FOR INSERT TO authenticated
    WITH CHECK (((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance'))) AND created_by = auth.uid());
CREATE POLICY inventory_catalogue_update ON public.suppliers FOR UPDATE TO authenticated
    USING ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance'))) WITH CHECK ((public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')));
CREATE TRIGGER inventory_catalogue_lock BEFORE INSERT OR UPDATE ON public.suppliers
    FOR EACH STATEMENT EXECUTE FUNCTION public.lock_inventory_catalogue();
CREATE TRIGGER inventory_catalogue_stamp BEFORE INSERT OR UPDATE ON public.suppliers
    FOR EACH ROW EXECUTE FUNCTION public.stamp_inventory_catalogue();

-- Available means physical on-hand at active warehouses for active materials.
-- Outstanding approvals and return intents do not reserve warehouse stock.
-- Project remaining is per original issue: issued minus consumed minus physically returned.

CREATE VIEW public.inventory_warehouse_balance WITH (security_invoker = true) AS
SELECT w.id AS warehouse_id, m.id AS material_id, coalesce(sum(t.quantity_delta), 0) AS on_hand
FROM public.warehouses w CROSS JOIN public.materials m
LEFT JOIN public.stock_transactions t ON t.warehouse_id = w.id AND t.material_id = m.id
WHERE (public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance'))
GROUP BY w.id, m.id;
REVOKE ALL ON public.inventory_warehouse_balance FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.inventory_warehouse_balance TO authenticated;

CREATE VIEW public.inventory_total_stock WITH (security_invoker = true) AS
SELECT material_id, sum(on_hand) AS on_hand
FROM public.inventory_warehouse_balance GROUP BY material_id;
REVOKE ALL ON public.inventory_total_stock FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.inventory_total_stock TO authenticated;

CREATE VIEW public.inventory_available_stock WITH (security_invoker = true) AS
SELECT b.warehouse_id, b.material_id, b.on_hand AS available_quantity
FROM public.inventory_warehouse_balance b
JOIN public.warehouses w ON w.id = b.warehouse_id AND w.is_active
JOIN public.materials m ON m.id = b.material_id AND m.is_active;
REVOKE ALL ON public.inventory_available_stock FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.inventory_available_stock TO authenticated;

CREATE VIEW public.inventory_material_summary WITH (security_invoker = true) AS
SELECT m.id AS material_id, coalesce(sum(t.quantity_delta), 0) AS available_quantity
FROM public.materials m
LEFT JOIN (
    SELECT s.material_id, s.quantity_delta
    FROM public.stock_transactions s
    JOIN public.warehouses w ON w.id = s.warehouse_id AND w.is_active
) t ON t.material_id = m.id
WHERE m.is_active AND (
    public.inventory_user_has_role('Administrator') OR public.inventory_user_has_role('Accounts / Finance')
)
GROUP BY m.id;
REVOKE ALL ON public.inventory_material_summary FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.inventory_material_summary TO authenticated;

CREATE VIEW public.inventory_low_stock WITH (security_invoker = true) AS
SELECT a.material_id, sum(a.available_quantity) AS available_quantity, m.low_stock_threshold
FROM public.inventory_available_stock a JOIN public.materials m ON m.id = a.material_id
GROUP BY a.material_id, m.low_stock_threshold
HAVING sum(a.available_quantity) <= m.low_stock_threshold;
REVOKE ALL ON public.inventory_low_stock FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.inventory_low_stock TO authenticated;

CREATE VIEW public.inventory_project_allocation WITH (security_invoker = true) AS
SELECT i.id AS issue_transaction_id, i.project_id, i.warehouse_id, i.material_id,
       -i.quantity_delta AS issued, c.quantity AS consumed, r.quantity AS returned,
       -i.quantity_delta - c.quantity - r.quantity AS remaining
FROM public.stock_transactions i
CROSS JOIN LATERAL (
    SELECT coalesce(sum(u.quantity_consumed), 0) AS quantity
    FROM public.project_material_usage u WHERE u.issue_transaction_id = i.id
) c
CROSS JOIN LATERAL (
    SELECT coalesce(sum(t.quantity_delta), 0) AS quantity
    FROM public.stock_transactions t WHERE t.related_transaction_id = i.id AND t.movement_type = 'Project Return'
) r
WHERE i.movement_type = 'Project Issue';
REVOKE ALL ON public.inventory_project_allocation FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.inventory_project_allocation TO authenticated;

CREATE VIEW public.inventory_purchase_outstanding WITH (security_invoker = true) AS
SELECT o.id AS purchase_order_id, i.id AS item_id, i.material_id,
       i.quantity_ordered, i.quantity_received, i.quantity_ordered - i.quantity_received AS outstanding
FROM public.purchase_orders o JOIN public.purchase_order_items i ON i.purchase_order_id = o.id
WHERE o.status IN ('Approved', 'Partially Received') AND i.quantity_received < i.quantity_ordered;
REVOKE ALL ON public.inventory_purchase_outstanding FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.inventory_purchase_outstanding TO authenticated;

CREATE VIEW public.inventory_pending_requests WITH (security_invoker = true) AS
SELECT r.id AS request_id, r.project_id, r.required_by, i.id AS item_id,
       i.material_id, i.quantity_requested
FROM public.material_requests r JOIN public.material_request_items i ON i.request_id = r.id
WHERE r.status <> 'Cancelled' AND i.approval_status = 'Pending';
REVOKE ALL ON public.inventory_pending_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.inventory_pending_requests TO authenticated;

-- Supabase default privileges may include explicit grants beyond PUBLIC.
DO $$
DECLARE
    routine record;
BEGIN
    FOR routine IN
        SELECT p.oid::pg_catalog.regprocedure AS signature
        FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public' AND
            p.proname || '(' || pg_catalog.replace(
                pg_catalog.oidvectortypes(p.proargtypes), ', ', ',') || ')' IN (
                'next_purchase_order_number()',
                'next_material_request_number()',
                'next_stock_transfer_number()',
                'prevent_stock_transaction_mutation()',
                'prevent_stock_transaction_truncate()',
                'inventory_user_has_role(text)',
                'refresh_material_request_status(uuid)',
                'inventory_write_lock()',
                'approve_purchase_order(uuid)',
                'receive_purchase_order_item(uuid,numeric,uuid,numeric)',
                'approve_material_request_item(uuid,numeric,text)',
                'reject_material_request_item(uuid,text)',
                'issue_material_request_item(uuid,uuid,numeric)',
                'record_project_material_consumption(uuid,numeric,text)',
                'return_project_material(uuid,numeric,text)',
                'complete_stock_transfer(uuid)',
                'record_inventory_adjustment(uuid,uuid,numeric,text)',
                'inventory_project_member(uuid)',
                'create_inventory_purchase_order(uuid,uuid,jsonb,text)',
                'create_inventory_material_request(uuid,jsonb,date,text)',
                'create_inventory_transfer(uuid,uuid,jsonb,text)',
                'initialize_inventory_opening_stock(uuid,uuid,numeric,text)',
                'initiate_inventory_return(uuid,numeric,text)',
                'confirm_inventory_return(uuid)',
                'cancel_inventory_return(uuid)',
                'lock_inventory_catalogue()',
                'stamp_inventory_catalogue()'
            )
    LOOP
        EXECUTE pg_catalog.format('REVOKE ALL ON FUNCTION %s FROM anon, service_role', routine.signature);
    END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.next_purchase_order_number() FROM authenticated;
REVOKE ALL ON FUNCTION public.next_material_request_number() FROM authenticated;
REVOKE ALL ON FUNCTION public.next_stock_transfer_number() FROM authenticated;
REVOKE ALL ON SEQUENCE public.purchase_order_number_seq, public.material_request_number_seq,
    public.stock_transfer_number_seq FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.refresh_material_request_status(uuid) FROM authenticated;
REVOKE ALL ON FUNCTION public.prevent_stock_transaction_mutation() FROM authenticated;
REVOKE ALL ON FUNCTION public.prevent_stock_transaction_truncate() FROM authenticated;


-- Append-only request receipts cover retries across the full workflow, including
-- operations that can legitimately post the same quantity more than once.
CREATE TABLE public.inventory_workflow_receipts (
    actor_id uuid NOT NULL,
    request_id uuid NOT NULL,
    fingerprint bytea NOT NULL,
    PRIMARY KEY (actor_id, request_id)
);
ALTER TABLE public.inventory_workflow_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.inventory_workflow_receipts FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.execute_inventory_workflow(p_operation text, p_request_id uuid, p_payload jsonb)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    actor uuid := auth.uid();
    fingerprint_in bytea;
    previous_fingerprint bytea;
    allowed boolean;
BEGIN
    allowed := CASE
        WHEN p_operation IN ('purchase', 'approve_purchase', 'receive', 'transfer', 'complete_transfer', 'confirm_return') THEN public.inventory_user_has_role('Accounts / Finance')
        WHEN p_operation IN ('request', 'consume', 'request_return') THEN public.inventory_user_has_role('Field Staff')
        WHEN p_operation IN ('approve_request', 'reject_request') THEN public.inventory_user_has_role('Project Manager')
        WHEN p_operation IN ('issue') THEN public.inventory_user_has_role('Accounts / Finance')
        WHEN p_operation IN ('cancel_return') THEN public.inventory_user_has_role('Accounts / Finance') OR public.inventory_user_has_role('Field Staff')
        WHEN p_operation IN ('opening', 'adjust') THEN false
        ELSE false
    END;

    IF actor IS NULL OR NOT (allowed OR public.inventory_user_has_role('Administrator')) THEN
        RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Inventory operation is not authorized';
    END IF;
    IF p_request_id IS NULL OR pg_catalog.jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
       OR pg_catalog.pg_column_size(p_payload) > 65536 THEN
        RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Invalid inventory request';
    END IF;
    IF p_operation IN ('purchase', 'request', 'transfer') THEN
        IF pg_catalog.jsonb_typeof(p_payload->'p_items') IS DISTINCT FROM 'array' THEN
            RAISE EXCEPTION 'Items must be an array';
        END IF;
        IF pg_catalog.jsonb_array_length(p_payload->'p_items') NOT BETWEEN 1 AND 50 THEN
            RAISE EXCEPTION 'Add 1 to 50 material lines';
        END IF;
    END IF;

    PERFORM public.inventory_write_lock();
    fingerprint_in := pg_catalog.sha256(pg_catalog.convert_to(
        pg_catalog.jsonb_build_array(p_operation, p_payload)::text, 'UTF8'));
    INSERT INTO public.inventory_workflow_receipts (actor_id, request_id, fingerprint)
      VALUES (actor, p_request_id, fingerprint_in)
      ON CONFLICT (actor_id, request_id) DO NOTHING;
    IF NOT FOUND THEN
        SELECT fingerprint INTO STRICT previous_fingerprint
        FROM public.inventory_workflow_receipts WHERE actor_id = actor AND request_id = p_request_id;
        IF previous_fingerprint IS DISTINCT FROM fingerprint_in THEN
            RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Inventory request key was reused';
        END IF;
        RETURN;
    END IF;

    -- The original workflow functions still check active roles, target state,
    -- project membership and balances. An exception also rolls back the receipt.
    CASE p_operation
      WHEN 'purchase' THEN
          PERFORM public.create_inventory_purchase_order((p_payload->>'p_supplier')::uuid, (p_payload->>'p_warehouse')::uuid, p_payload->'p_items', p_payload->>'p_notes');
      WHEN 'approve_purchase' THEN
          PERFORM public.approve_purchase_order((p_payload->>'p_order')::uuid);
      WHEN 'receive' THEN
          PERFORM public.receive_purchase_order_item((p_payload->>'p_item')::uuid, (p_payload->>'p_quantity')::numeric, p_request_id, (p_payload->>'p_cost')::numeric);
      WHEN 'request' THEN
          PERFORM public.create_inventory_material_request((p_payload->>'p_project')::uuid, p_payload->'p_items', (p_payload->>'p_required_by')::date, p_payload->>'p_purpose');
      WHEN 'approve_request' THEN
          PERFORM public.approve_material_request_item((p_payload->>'p_item')::uuid, (p_payload->>'p_quantity')::numeric, p_payload->>'p_notes');
      WHEN 'reject_request' THEN
          PERFORM public.reject_material_request_item((p_payload->>'p_item')::uuid, p_payload->>'p_notes');
      WHEN 'issue' THEN
          PERFORM public.issue_material_request_item((p_payload->>'p_item')::uuid, (p_payload->>'p_warehouse')::uuid, (p_payload->>'p_quantity')::numeric);
      WHEN 'transfer' THEN
          PERFORM public.create_inventory_transfer((p_payload->>'p_source')::uuid, (p_payload->>'p_destination')::uuid, p_payload->'p_items', p_payload->>'p_notes');
      WHEN 'complete_transfer' THEN
          PERFORM public.complete_stock_transfer((p_payload->>'p_transfer')::uuid);
      WHEN 'consume' THEN
          PERFORM public.record_project_material_consumption((p_payload->>'p_issue')::uuid, (p_payload->>'p_quantity')::numeric, p_payload->>'p_notes');
      WHEN 'request_return' THEN
          PERFORM public.initiate_inventory_return((p_payload->>'p_issue')::uuid, (p_payload->>'p_quantity')::numeric, p_payload->>'p_notes');
      WHEN 'confirm_return' THEN
          PERFORM public.confirm_inventory_return((p_payload->>'p_request')::uuid);
      WHEN 'cancel_return' THEN
          PERFORM public.cancel_inventory_return((p_payload->>'p_request')::uuid);
      WHEN 'opening' THEN
          PERFORM public.initialize_inventory_opening_stock((p_payload->>'p_warehouse')::uuid, (p_payload->>'p_material')::uuid, (p_payload->>'p_quantity')::numeric, p_payload->>'p_notes');
      WHEN 'adjust' THEN
          PERFORM public.record_inventory_adjustment((p_payload->>'p_warehouse')::uuid, (p_payload->>'p_material')::uuid, (p_payload->>'p_delta')::numeric, p_payload->>'p_notes');
      ELSE RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Unknown inventory operation';
    END CASE;
END;
$$;
REVOKE ALL ON FUNCTION public.execute_inventory_workflow(text,uuid,jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.execute_inventory_workflow(text,uuid,jsonb) TO authenticated;

-- Disallow direct RPC calls that would bypass request deduplication.
REVOKE EXECUTE ON FUNCTION public.create_inventory_purchase_order(uuid,uuid,jsonb,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.approve_purchase_order(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.receive_purchase_order_item(uuid,numeric,uuid,numeric) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.create_inventory_material_request(uuid,jsonb,date,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.approve_material_request_item(uuid,numeric,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.reject_material_request_item(uuid,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.issue_material_request_item(uuid,uuid,numeric) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.create_inventory_transfer(uuid,uuid,jsonb,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.complete_stock_transfer(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.record_project_material_consumption(uuid,numeric,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.initiate_inventory_return(uuid,numeric,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.confirm_inventory_return(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.cancel_inventory_return(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.initialize_inventory_opening_stock(uuid,uuid,numeric,text) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.record_inventory_adjustment(uuid,uuid,numeric,text) FROM authenticated;

COMMIT;
