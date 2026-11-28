-- Review-only consolidated core authorization proposal.
-- Supersedes the earlier is_admin-only version of this unapplied file.
-- Rehearse with application sessions on a disposable clone before approval.
BEGIN;

DO $preflight$
DECLARE
    signature text;
BEGIN
    FOREACH signature IN ARRAY ARRAY[
        'public.is_admin()', 'public.has_role(text)', 'public.is_project_member(uuid)'
    ] LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_proc AS p
            JOIN pg_catalog.pg_roles AS r ON r.oid = p.proowner
            WHERE p.oid = pg_catalog.to_regprocedure(signature)
              AND r.rolname = 'postgres' AND r.rolbypassrls
              AND p.prosecdef AND p.prorettype = 'pg_catalog.bool'::pg_catalog.regtype
        ) THEN
            RAISE EXCEPTION 'Core authorization prerequisite failed for %', signature;
        END IF;
    END LOOP;

    IF EXISTS (
        SELECT 1
        FROM (VALUES ('profiles'), ('user_roles'), ('project_members'), ('projects')) AS expected(name)
        LEFT JOIN pg_catalog.pg_class AS c
            ON c.oid = pg_catalog.to_regclass('public.' || expected.name)
        WHERE c.relrowsecurity IS DISTINCT FROM true
    ) THEN
        RAISE EXCEPTION 'Core authorization requires RLS on all four audited tables';
    END IF;
END;
$preflight$;

-- Replace in place to retain the existing signatures, owner and ACLs.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles AS ur
        JOIN public.profiles AS p ON p.id = ur.user_id
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Administrator'
          AND p.is_active IS TRUE
    );
$function$;

CREATE OR REPLACE FUNCTION public.has_role(_role text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles AS ur
        JOIN public.profiles AS p ON p.id = ur.user_id
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = _role
          AND p.is_active IS TRUE
    );
$function$;

CREATE OR REPLACE FUNCTION public.is_project_member(_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
    SELECT EXISTS (
        SELECT 1
        FROM public.project_members AS pm
        JOIN public.profiles AS p ON p.id = pm.user_id
        WHERE pm.user_id = (SELECT auth.uid())
          AND pm.project_id = _project_id
          AND p.is_active IS TRUE
    );
$function$;

-- Alter the audited permissive policies in place. Missing names abort the transaction.
ALTER POLICY "Project members insert access" ON public.project_members
    TO authenticated WITH CHECK ((SELECT public.is_admin()));
ALTER POLICY "Project members update access" ON public.project_members
    TO authenticated USING ((SELECT public.is_admin()))
    WITH CHECK ((SELECT public.is_admin()));
ALTER POLICY "Project members delete access" ON public.project_members
    TO authenticated USING ((SELECT public.is_admin()));
ALTER POLICY "Projects delete access" ON public.projects
    TO authenticated USING ((SELECT public.is_admin()));

-- Restrictive policies also gate writes that another permissive policy could allow.
CREATE POLICY project_members_active_admin_insert ON public.project_members
    AS RESTRICTIVE FOR INSERT TO PUBLIC WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY project_members_active_admin_update ON public.project_members
    AS RESTRICTIVE FOR UPDATE TO PUBLIC USING ((SELECT public.is_admin()))
    WITH CHECK ((SELECT public.is_admin()));
CREATE POLICY project_members_active_admin_delete ON public.project_members
    AS RESTRICTIVE FOR DELETE TO PUBLIC USING ((SELECT public.is_admin()));
CREATE POLICY projects_active_admin_delete ON public.projects
    AS RESTRICTIVE FOR DELETE TO PUBLIC USING ((SELECT public.is_admin()));

COMMIT;
