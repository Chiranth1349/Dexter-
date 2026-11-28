-- Review and run separately through an approved metadata connection.
-- This file is an audit checklist, not a migration.
BEGIN READ ONLY;

SELECT current_setting('server_version') AS postgres_version,
       current_setting('server_version_num')::integer >= 150000 AS supports_invoker_views,
       current_user AS connection_role,
       current_setting('pgrst.db_schemas', true) AS session_exposed_schemas,
       to_regprocedure('auth.uid()') AS auth_uid,
       to_regprocedure('pg_catalog.gen_random_uuid()') AS uuid_generator,
       to_regprocedure('pg_catalog.sha256(bytea)') AS fingerprint_function,
       to_regrole('anon') AS anon_role, to_regrole('authenticated') AS authenticated_role,
       to_regrole('service_role') AS service_role;

-- Keep missing fields visible in the report. Verify UUID, boolean and role comparison types.
WITH expected(relation, column_name) AS (VALUES
    ('profiles','id'), ('profiles','is_active'), ('profiles','full_name'), ('profiles','email'),
    ('profiles','phone'), ('profiles','created_at'), ('projects','id'), ('projects','name'),
    ('project_members','project_id'), ('project_members','user_id'),
    ('user_roles','user_id'), ('user_roles','role')
)
SELECT e.*, c.oid::regclass AS found_relation, pg_get_userbyid(c.relowner) AS owner,
       c.relrowsecurity AS rls, c.relforcerowsecurity AS force_rls,
       format_type(a.atttypid, a.atttypmod) AS data_type, a.attnotnull AS not_null
FROM expected e
LEFT JOIN pg_class c ON c.relname = e.relation AND c.relnamespace = to_regnamespace('public')
LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = e.column_name
    AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY e.relation, e.column_name;

SELECT c.conrelid::regclass AS relation, c.conname, c.contype, c.convalidated,
       pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
WHERE c.conrelid IN (to_regclass('public.profiles'), to_regclass('public.projects'),
                     to_regclass('public.project_members'), to_regclass('public.user_roles'))
ORDER BY 1, 2;

SELECT schemaname, tablename, policyname, roles, cmd, permissive, qual, with_check
FROM pg_policies
WHERE schemaname = 'public' AND tablename IN ('profiles','projects','project_members','user_roles')
ORDER BY tablename, policyname;

SELECT n.nspname, c.relname, r.rolname, r.rolbypassrls,
       has_schema_privilege(r.oid, n.oid, 'USAGE') AS schema_usage,
       has_table_privilege(r.oid, c.oid, 'SELECT') AS can_select,
       has_any_column_privilege(r.oid, c.oid, 'INSERT') AS can_insert_columns,
       has_any_column_privilege(r.oid, c.oid, 'UPDATE') AS can_update_columns,
       has_table_privilege(r.oid, c.oid, 'DELETE') AS can_delete,
       has_table_privilege(r.oid, c.oid, 'REFERENCES') AS can_reference,
       c.relacl
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
CROSS JOIN pg_roles r
WHERE n.nspname = 'public' AND c.relname IN ('profiles','projects','project_members','user_roles')
  AND r.rolname IN ('anon','authenticated','service_role',current_user)
ORDER BY c.relname, r.rolname;

SELECT r.rolname, c.relname, a.attname, a.attacl,
       has_column_privilege(r.oid, c.oid, a.attnum, 'UPDATE') AS can_update,
       has_column_privilege(r.oid, c.oid, a.attnum, 'REFERENCES') AS can_reference
FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
CROSS JOIN pg_roles r
WHERE c.relnamespace = to_regnamespace('public')
  AND c.relname IN ('profiles','projects','project_members','user_roles')
  AND a.attnum > 0 AND NOT a.attisdropped
  AND r.rolname IN ('anon','authenticated','service_role',current_user)
ORDER BY c.relname, a.attnum, r.rolname;

SELECT has_schema_privilege(current_user, 'public', 'CREATE') AS can_create_in_public,
       d.defaclrole::regrole AS owner, d.defaclnamespace::regnamespace AS schema,
       d.defaclobjtype AS object_type, d.defaclacl
FROM (SELECT 1) AS baseline
LEFT JOIN pg_default_acl d ON d.defaclrole = to_regrole(current_user)
    AND (d.defaclnamespace = 0 OR d.defaclnamespace = to_regnamespace('public'));

SELECT role::text AS stored_role, count(*) AS assignments
FROM public.user_roles
GROUP BY role::text ORDER BY stored_role;

-- Repeat the broader discovery across all non-system schemas including legacy objects.
SELECT n.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner) AS owner, c.relacl
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname NOT IN ('information_schema','pg_catalog') AND n.nspname !~ '^pg_'
  AND c.relname ~* '(stock|material|inventory|warehouse|purchase.order|supplier)'
ORDER BY 1, 2;

SELECT n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) AS arguments,
       pg_get_userbyid(p.proowner) AS owner, p.prosecdef AS security_definer, p.proacl
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname NOT IN ('information_schema','pg_catalog') AND n.nspname !~ '^pg_'
  AND p.proname ~* '(stock|material|inventory|warehouse|purchase.order|supplier)'
ORDER BY 1, 2, 3;

ROLLBACK;
