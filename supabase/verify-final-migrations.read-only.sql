-- Run against an approved target after each corresponding stage.
-- Missing objects yield false/empty results. This script invokes no workflow RPC.
BEGIN READ ONLY;

-- Core Security: expect three postgres-owned boolean definer helpers whose
-- definitions check is_active IS TRUE. Review original and restrictive policies.
SELECT p.oid::regprocedure AS helper, pg_get_userbyid(p.proowner) AS owner,
       p.prosecdef AS security_definer, pg_get_functiondef(p.oid) AS definition
FROM pg_proc p
WHERE p.oid IN (to_regprocedure('public.is_admin()'), to_regprocedure('public.has_role(text)'),
                to_regprocedure('public.is_project_member(uuid)'));
SELECT tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'public'
AND tablename IN ('projects', 'project_members', 'sales_opportunities')
ORDER BY tablename, policyname;

-- Sales: expect three enabled user triggers and a null column default for the
-- reference. The active-profile policy should be restrictive for authenticated ALL.
SELECT tgname, tgenabled, pg_get_triggerdef(oid) AS binding FROM pg_trigger
WHERE tgrelid = to_regclass('public.sales_opportunities') AND NOT tgisinternal;
SELECT column_name, column_default FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'sales_opportunities'
AND column_name = 'opportunity_number';
SELECT r.rolname, a.attname,
       has_column_privilege(r.oid, a.attrelid, a.attnum, 'INSERT') AS can_insert,
       has_column_privilege(r.oid, a.attrelid, a.attnum, 'UPDATE') AS can_update
FROM pg_roles r CROSS JOIN pg_attribute a
WHERE r.rolname IN ('anon', 'authenticated')
AND a.attrelid = to_regclass('public.sales_opportunities')
AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY r.rolname, a.attnum;

-- Inventory: expect all 13 tables to exist with RLS on. Check named views separately.
SELECT expected.name, c.oid IS NOT NULL AS present, c.relrowsecurity AS rls_enabled
FROM (VALUES ('warehouses'), ('materials'), ('suppliers'), ('purchase_orders'),
 ('purchase_order_items'), ('material_requests'), ('material_request_items'),
 ('stock_transfers'), ('stock_transfer_items'), ('project_material_usage'),
 ('stock_transactions'), ('inventory_return_requests'), ('inventory_workflow_receipts')) expected(name)
LEFT JOIN pg_class c ON c.oid = to_regclass('public.' || expected.name)
ORDER BY expected.name;
SELECT relname, reloptions FROM pg_class
WHERE relnamespace = 'public'::regnamespace AND relkind = 'v' AND relname LIKE 'inventory_%'
ORDER BY relname;

-- Expect wrapper execution for authenticated, not anon or service_role.
-- Number generators and sampled internal workflows should not be API callable.
SELECT r.rolname, expected.signature, p.prosecdef,
       has_function_privilege(r.oid, p.oid, 'EXECUTE') AS can_execute
FROM pg_roles r CROSS JOIN (VALUES
 ('public.execute_inventory_workflow(text,uuid,jsonb)'),
 ('public.receive_purchase_order_item(uuid,numeric,uuid,numeric)'),
 ('public.create_inventory_material_request(uuid,jsonb,date,text)'),
 ('public.next_purchase_order_number()'),
 ('public.next_sales_opportunity_number()')) expected(signature)
LEFT JOIN pg_proc p ON p.oid = to_regprocedure(expected.signature)
WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
ORDER BY expected.signature, r.rolname;
COMMIT;
