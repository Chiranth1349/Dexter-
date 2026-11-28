
-- ============================================================
-- GRIDLINE: SALES OPPORTUNITIES
-- PROPOSED MIGRATION ONLY
-- Review and approve before applying to any environment.
-- Baseline: sales_opportunities must not exist. Verify the target
-- PostgreSQL version supports ON DELETE SET NULL (project_id), and
-- authenticated sessions can read their own profiles and user_roles
-- rows under the existing RLS policies.
-- ============================================================

BEGIN;

-- 1. OPPORTUNITY NUMBER SEQUENCE

CREATE SEQUENCE IF NOT EXISTS public.sales_opportunity_number_seq;

-- 2. OPPORTUNITY NUMBER GENERATOR

CREATE OR REPLACE FUNCTION public.next_sales_opportunity_number()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        'OPP-'
        || pg_catalog.to_char(CURRENT_DATE, 'YYYY')
        || '-'
        || CASE WHEN length(value) < 6 THEN lpad(value, 6, '0') ELSE value END
    FROM (SELECT pg_catalog.nextval(
        'public.sales_opportunity_number_seq'::pg_catalog.regclass
    )::text AS value) AS reference;
$$;

REVOKE ALL ON FUNCTION public.next_sales_opportunity_number() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.next_sales_opportunity_number() FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.sales_opportunity_number_seq FROM PUBLIC, anon, authenticated;

-- Generate the reference inside an insert trigger so there is no public RPC.
CREATE FUNCTION public.assign_sales_opportunity_reference()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    NEW.opportunity_number := public.next_sales_opportunity_number();
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.assign_sales_opportunity_reference()
FROM PUBLIC, anon, authenticated;

-- 3. PROJECT/CUSTOMER COMPOSITE UNIQUE CONSTRAINT
-- Add only if an equivalent unique constraint does not exist.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint c
        WHERE c.conrelid = 'public.projects'::pg_catalog.regclass
          AND c.contype = 'u'
          AND (
              SELECT pg_catalog.array_agg(a.attname ORDER BY k.ordinality)
              FROM pg_catalog.unnest(c.conkey)
                   WITH ORDINALITY AS k(attnum, ordinality)
              JOIN pg_catalog.pg_attribute a
                ON a.attrelid = c.conrelid
               AND a.attnum = k.attnum
          ) = ARRAY['id', 'customer_id']::name[]
    ) THEN
        ALTER TABLE public.projects
        ADD CONSTRAINT projects_id_customer_id_key
        UNIQUE (id, customer_id);
    END IF;
END;
$$;

-- 4. SALES OPPORTUNITIES TABLE

CREATE TABLE public.sales_opportunities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    opportunity_number text NOT NULL UNIQUE,

    customer_id uuid NOT NULL
        REFERENCES public.customers(id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,

    project_id uuid,

    title text NOT NULL
        CONSTRAINT sales_opportunities_title_not_blank
        CHECK (btrim(title) <> ''),

    description text,

    stage text NOT NULL
        CONSTRAINT sales_opportunities_stage_check
        CHECK (
            stage IN (
                'Lead',
                'Qualified',
                'Proposal',
                'Negotiation',
                'Won',
                'Lost'
            )
        ),

    estimated_value numeric(14,2) NOT NULL DEFAULT 0
        CONSTRAINT sales_opportunities_value_nonnegative
        CHECK (estimated_value >= 0),

    probability smallint NOT NULL DEFAULT 0
        CONSTRAINT sales_opportunities_probability_range
        CHECK (probability BETWEEN 0 AND 100),

    expected_close_date date,

    owner_id uuid NOT NULL
        REFERENCES public.profiles(id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,

    created_by uuid NOT NULL
        REFERENCES public.profiles(id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,

    archived_at timestamptz,

    created_at timestamptz NOT NULL DEFAULT now(),

    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT sales_opportunities_project_customer_fk
        FOREIGN KEY (project_id, customer_id)
        REFERENCES public.projects(id, customer_id)
        ON UPDATE RESTRICT
        ON DELETE SET NULL (project_id)
);

CREATE TRIGGER sales_opportunities_assign_reference
BEFORE INSERT ON public.sales_opportunities
FOR EACH ROW EXECUTE FUNCTION public.assign_sales_opportunity_reference();

-- 5. INDEXES

CREATE INDEX sales_opportunities_customer_id_idx
    ON public.sales_opportunities(customer_id);

CREATE INDEX sales_opportunities_project_id_idx
    ON public.sales_opportunities(project_id)
    WHERE project_id IS NOT NULL;

CREATE INDEX sales_opportunities_owner_id_idx
    ON public.sales_opportunities(owner_id);

CREATE INDEX sales_opportunities_stage_idx
    ON public.sales_opportunities(stage);

CREATE INDEX sales_opportunities_expected_close_date_idx
    ON public.sales_opportunities(expected_close_date)
    WHERE expected_close_date IS NOT NULL;

CREATE INDEX sales_opportunities_created_at_idx
    ON public.sales_opportunities(created_at DESC);

CREATE INDEX sales_opportunities_archived_at_idx
    ON public.sales_opportunities(archived_at)
    WHERE archived_at IS NOT NULL;

CREATE INDEX sales_opportunities_active_created_at_idx
    ON public.sales_opportunities(created_at DESC)
    WHERE archived_at IS NULL;

-- 6. IMMUTABLE FIELD PROTECTION

CREATE OR REPLACE FUNCTION public.protect_sales_opportunity_immutable_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION USING
            ERRCODE = '22000',
            MESSAGE = 'sales opportunity identity, owner and creation time are immutable';
    END IF;

    IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
        RAISE EXCEPTION USING
            ERRCODE = '22000',
            MESSAGE = 'sales_opportunities.created_by is immutable';
    END IF;

    IF NEW.opportunity_number IS DISTINCT FROM OLD.opportunity_number THEN
        RAISE EXCEPTION USING
            ERRCODE = '22000',
            MESSAGE = 'sales_opportunities.opportunity_number is immutable';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_sales_opportunity_immutable_fields()
FROM PUBLIC;

CREATE TRIGGER sales_opportunities_protect_immutable_fields
BEFORE UPDATE ON public.sales_opportunities
FOR EACH ROW
EXECUTE FUNCTION public.protect_sales_opportunity_immutable_fields();

-- 7. UPDATED_AT FUNCTION

CREATE OR REPLACE FUNCTION public.set_sales_opportunity_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = pg_catalog.now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER sales_opportunities_set_updated_at
BEFORE UPDATE ON public.sales_opportunities
FOR EACH ROW
EXECUTE FUNCTION public.set_sales_opportunity_updated_at();

REVOKE ALL ON FUNCTION public.set_sales_opportunity_updated_at()
FROM PUBLIC, anon, authenticated;

-- 8. ENABLE ROW LEVEL SECURITY

ALTER TABLE public.sales_opportunities ENABLE ROW LEVEL SECURITY;

-- The active-profile requirement applies to every permissive policy below.
CREATE POLICY sales_opportunities_active_profile
ON public.sales_opportunities AS RESTRICTIVE
FOR ALL TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active IS TRUE
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = (SELECT auth.uid()) AND p.is_active IS TRUE
    )
);

-- 9. ADMINISTRATOR POLICIES

CREATE POLICY "Administrators can read all sales opportunities"
ON public.sales_opportunities
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Administrator'
    )
);

CREATE POLICY "Administrators can create sales opportunities"
ON public.sales_opportunities
FOR INSERT
TO authenticated
WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND created_by = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Administrator'
    )
);

CREATE POLICY "Administrators can update all sales opportunities"
ON public.sales_opportunities
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Administrator'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Administrator'
    )
);

CREATE POLICY "Administrators can delete all sales opportunities"
ON public.sales_opportunities
FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Administrator'
    )
);

-- 10. SALES EXECUTIVE POLICIES

CREATE POLICY "Sales Executives can read their sales opportunities"
ON public.sales_opportunities
FOR SELECT
TO authenticated
USING (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Sales Executive'
    )
);

CREATE POLICY "Sales Executives can create their sales opportunities"
ON public.sales_opportunities
FOR INSERT
TO authenticated
WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND created_by = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Sales Executive'
    )
);

CREATE POLICY "Sales Executives can update their sales opportunities"
ON public.sales_opportunities
FOR UPDATE
TO authenticated
USING (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Sales Executive'
    )
)
WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = (SELECT auth.uid())
          AND ur.role = 'Sales Executive'
    )
);

-- 11. TABLE PERMISSIONS

REVOKE ALL ON public.sales_opportunities FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.sales_opportunities TO authenticated;
GRANT INSERT (
    customer_id, project_id, title, description, stage,
    estimated_value, probability, expected_close_date, owner_id, created_by
) ON public.sales_opportunities TO authenticated;
GRANT UPDATE (
    customer_id, project_id, title, description, stage,
    estimated_value, probability, expected_close_date, archived_at
) ON public.sales_opportunities TO authenticated;

COMMIT;

-- ============================================================
-- END OF PROPOSED MIGRATION
-- ============================================================
