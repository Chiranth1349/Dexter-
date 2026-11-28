-- Shareable metadata and DEMO-REPORT-TEST inventory. No row contents from unrelated records.
BEGIN READ ONLY;

SELECT p.id AS administrator_profile_id, p.email AS administrator_email, p.is_active
FROM public.profiles p
WHERE p.is_active IS TRUE
  AND EXISTS (SELECT 1 FROM public.user_roles r
              WHERE r.user_id = p.id AND r.role = 'Administrator')
ORDER BY p.id;

WITH target(name) AS (VALUES
  ('customers'), ('projects'), ('sales_opportunities'), ('quotations'),
  ('quotation_line_items'), ('tenders'), ('tender_documents'), ('expenses'),
  ('site_visits'), ('warehouses'), ('materials'), ('stock_transactions')
)
SELECT t.name AS table_name, a.attnum AS position, a.attname AS column_name,
       pg_catalog.format_type(a.atttypid, a.atttypmod) AS data_type,
       a.attnotnull AS required, pg_catalog.pg_get_expr(d.adbin, d.adrelid) AS default_expression
FROM target t
JOIN pg_catalog.pg_namespace n ON n.nspname = 'public'
JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = t.name AND c.relkind IN ('r','p')
JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
LEFT JOIN pg_catalog.pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
ORDER BY t.name, a.attnum;

WITH target(name) AS (VALUES
  ('customers'), ('projects'), ('sales_opportunities'), ('quotations'),
  ('quotation_line_items'), ('tenders'), ('tender_documents'), ('expenses'),
  ('site_visits'), ('warehouses'), ('materials'), ('stock_transactions')
)
SELECT t.name AS table_name, con.conname AS constraint_name,
       CASE con.contype WHEN 'p' THEN 'primary key' WHEN 'f' THEN 'foreign key'
            WHEN 'u' THEN 'unique' WHEN 'c' THEN 'check' ELSE con.contype::text END AS kind,
       pg_catalog.pg_get_constraintdef(con.oid, true) AS definition
FROM target t
JOIN pg_catalog.pg_namespace n ON n.nspname = 'public'
JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = t.name
JOIN pg_catalog.pg_constraint con ON con.conrelid = c.oid
ORDER BY t.name, con.contype, con.conname;

-- Search only the named demo marker. Output IDs and safe labels, never other records.
WITH demo AS (
  SELECT 'customers' AS source, id, name AS label FROM public.customers WHERE name LIKE '%DEMO-REPORT-TEST%'
  UNION ALL SELECT 'projects', id, name FROM public.projects WHERE name LIKE '%DEMO-REPORT-TEST%' OR project_code LIKE '%DEMO-REPORT-TEST%'
  UNION ALL SELECT 'sales_opportunities', id, title FROM public.sales_opportunities WHERE title LIKE '%DEMO-REPORT-TEST%'
  UNION ALL SELECT 'quotations', id, title FROM public.quotations WHERE title LIKE '%DEMO-REPORT-TEST%'
  UNION ALL SELECT 'tenders', id, title FROM public.tenders WHERE title LIKE '%DEMO-REPORT-TEST%'
  UNION ALL SELECT 'expenses', id, description FROM public.expenses WHERE description LIKE '%DEMO-REPORT-TEST%'
  UNION ALL SELECT 'site_visits', id, work_completed FROM public.site_visits WHERE work_completed LIKE '%DEMO-REPORT-TEST%'
  UNION ALL SELECT 'warehouses', id, name FROM public.warehouses WHERE name LIKE '%DEMO-REPORT-TEST%' OR warehouse_code LIKE '%DEMO-REPORT-TEST%'
  UNION ALL SELECT 'materials', id, name FROM public.materials WHERE name LIKE '%DEMO-REPORT-TEST%' OR material_code LIKE '%DEMO-REPORT-TEST%'
)
SELECT source, id, label FROM demo ORDER BY source, label;

SELECT 'quotation_line_items' AS source, li.id, li.quotation_id AS parent_id
FROM public.quotation_line_items li JOIN public.quotations q ON q.id = li.quotation_id
WHERE q.title LIKE '%DEMO-REPORT-TEST%'
UNION ALL
SELECT 'tender_documents', d.id, d.tender_id FROM public.tender_documents d
JOIN public.tenders t ON t.id = d.tender_id WHERE t.title LIKE '%DEMO-REPORT-TEST%'
UNION ALL
SELECT 'stock_transactions', s.id, s.material_id FROM public.stock_transactions s
JOIN public.materials m ON m.id = s.material_id
WHERE m.name LIKE '%DEMO-REPORT-TEST%' OR m.material_code LIKE '%DEMO-REPORT-TEST%'
ORDER BY source, id;

SELECT n.nspname AS schema_name, p.proname AS function_name,
       pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
       pg_catalog.pg_get_function_arguments(p.oid) AS argument_definitions,
       pg_catalog.pg_get_function_result(p.oid) AS result_type
FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname IN ('save_quotation', 'execute_inventory_workflow')
ORDER BY p.proname, identity_arguments;

-- Current session conventions and optional shared workspace currency configuration.
SELECT current_setting('DateStyle') AS date_style,
       current_setting('TimeZone') AS time_zone,
       current_setting('lc_monetary') AS monetary_locale,
       to_regclass('public.workspace_preferences') AS workspace_preferences_table;

COMMIT;
