-- Review-only. Deploy as the audited profiles owner after rehearsal.
-- This leaves table policies and table grants unchanged.
BEGIN;
CREATE FUNCTION public.update_my_profile(p_full_name text, p_phone text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    caller uuid := auth.uid();
    name_value text := pg_catalog.btrim(p_full_name);
    phone_value text := nullif(pg_catalog.btrim(p_phone), '');
BEGIN
    IF caller IS NULL OR name_value IS NULL OR pg_catalog.length(name_value) NOT BETWEEN 1 AND 120
       OR (phone_value IS NOT NULL AND (pg_catalog.length(phone_value) > 40
           OR phone_value !~ '^[+0-9() .-]+$' OR phone_value !~ '[0-9]')) THEN
        RETURN false;
    END IF;
    UPDATE public.profiles SET full_name = name_value, phone = phone_value
    WHERE id = caller AND is_active IS TRUE;
    RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.update_my_profile(text, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_my_profile(text, text) TO authenticated;
COMMIT;
