BEGIN READ ONLY;

SELECT name, to_regclass('public.' || name) AS relation
FROM (VALUES ('customers'), ('profiles'), ('projects'), ('project_members'), ('user_roles'),
             ('sales_opportunities'), ('quotations'), ('quotation_line_items'),
             ('quotation_save_requests'), ('tenders'), ('tender_documents'),
             ('warehouses'), ('materials'), ('suppliers'), ('purchase_orders'),
             ('purchase_order_items'), ('material_requests'), ('material_request_items'),
             ('stock_transfers'), ('stock_transfer_items'), ('project_material_usage'),
             ('stock_transactions'), ('inventory_return_requests'), ('inventory_workflow_receipts'),
             ('inventory_warehouse_balance'), ('inventory_project_allocation'),
             ('inventory_material_summary')) AS expected(name);

SELECT to_regprocedure('public.save_quotation(uuid,uuid,uuid,jsonb)') AS quotation_save,
       to_regprocedure('public.execute_inventory_workflow(text,uuid,jsonb)') AS inventory_workflow,
       to_regprocedure('storage.allow_only_operation(text)') AS storage_single_operation,
       to_regprocedure('storage.allow_any_operation(text[])') AS storage_multiple_operations;

SELECT id, public, file_size_limit, allowed_mime_types
FROM storage.buckets WHERE id = 'gridline-tender-documents';

SELECT policyname, roles, cmd FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
AND policyname IN ('tender_storage_read', 'tender_storage_upload', 'tender_storage_delete');

COMMIT;
