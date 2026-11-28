-- Review-only in-place proposal for the audited production baseline.
-- Existing role policies and Sales objects remain in place.
BEGIN;

CREATE POLICY sales_opportunities_active_profile
ON public.sales_opportunities
AS RESTRICTIVE
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.profiles AS p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active IS TRUE
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.profiles AS p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active IS TRUE
    )
);

COMMIT;
