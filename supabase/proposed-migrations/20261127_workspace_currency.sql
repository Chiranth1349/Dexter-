-- Review and apply only to the approved single-workspace Gridline database.
-- This preference changes labels and formatting. Existing monetary data is untouched.
BEGIN;
CREATE TABLE public.workspace_preferences (
    id smallint PRIMARY KEY CHECK (id = 1),
    currency text NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD'))
);
INSERT INTO public.workspace_preferences (id) VALUES (1);
ALTER TABLE public.workspace_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.workspace_preferences FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE (currency) ON public.workspace_preferences TO authenticated;
CREATE POLICY workspace_preferences_active_read ON public.workspace_preferences
    FOR SELECT TO authenticated USING (
        EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active IS TRUE)
    );
CREATE POLICY workspace_preferences_admin_update ON public.workspace_preferences
    FOR UPDATE TO authenticated
    USING ((SELECT public.is_admin()) AND EXISTS (
        SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active IS TRUE
    ))
    WITH CHECK ((SELECT public.is_admin()) AND EXISTS (
        SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active IS TRUE
    ));
COMMIT;
