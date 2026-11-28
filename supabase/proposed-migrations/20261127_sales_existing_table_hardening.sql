-- Review-only follow-up for the existing Sales table. Rehearse with the separate
-- active-profile patch. Inspect inherited and column grants before approval.
-- Existing records, sequence state, and policies are retained.
BEGIN;

CREATE OR REPLACE FUNCTION public.next_sales_opportunity_number()
RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
    SELECT 'OPP-' || pg_catalog.to_char(CURRENT_DATE, 'YYYY') || '-'
        || CASE WHEN length(value) < 6 THEN lpad(value, 6, '0') ELSE value END
    FROM (SELECT pg_catalog.nextval('public.sales_opportunity_number_seq'::regclass)::text AS value) AS reference;
$$;

CREATE FUNCTION public.assign_sales_opportunity_reference()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    NEW.opportunity_number := public.next_sales_opportunity_number();
    RETURN NEW;
END;
$$;

ALTER TABLE public.sales_opportunities ALTER COLUMN opportunity_number DROP DEFAULT;
CREATE TRIGGER sales_opportunities_assign_reference
BEFORE INSERT ON public.sales_opportunities
FOR EACH ROW EXECUTE FUNCTION public.assign_sales_opportunity_reference();

REVOKE ALL ON FUNCTION public.next_sales_opportunity_number()
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assign_sales_opportunity_reference()
FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.sales_opportunity_number_seq
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.sales_opportunities FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.sales_opportunities TO authenticated;
GRANT INSERT (customer_id, project_id, title, description, stage, estimated_value,
    probability, expected_close_date, owner_id, created_by)
ON public.sales_opportunities TO authenticated;
GRANT UPDATE (customer_id, project_id, title, description, stage, estimated_value,
    probability, expected_close_date, archived_at)
ON public.sales_opportunities TO authenticated;

-- Keep the existing update triggers. Column grants protect id, owner_id and
-- created_at from ordinary API writes while preserving intended FK cascades.
-- Table-level revocation leaves independently granted column ACLs in place.
-- Review those ACLs and inherited grants as a release prerequisite.
COMMIT;
