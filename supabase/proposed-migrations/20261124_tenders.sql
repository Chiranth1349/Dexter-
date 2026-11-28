
-- ============================================================
-- GRIDLINE: TENDERS
-- PROPOSED MIGRATION ONLY - REVIEW BEFORE APPLYING
-- Access:
--   Administrators: all tenders
--   Sales Executives: their own tenders only
--   Tender documents inherit parent-tender ownership
-- Baseline audit found no Tender tables, sequence, functions or Storage policies.
-- Before applying in staging, provision gridline-tender-documents with the
-- Storage API as a private PDF-only bucket limited to 921600 bytes.
-- Confirm existing profile-management hardening before production rollout.
-- ============================================================

BEGIN;

DO $tender_preflight$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM storage.buckets b
        WHERE b.id = 'gridline-tender-documents' AND b.public IS FALSE
          AND b.file_size_limit = 921600
          AND b.allowed_mime_types = ARRAY['application/pdf']::text[]) THEN
        RAISE EXCEPTION 'Provision the private, bounded Tender bucket before applying';
    END IF;
    IF to_regprocedure('storage.allow_only_operation(text)') IS NULL
       OR to_regprocedure('storage.allow_any_operation(text[])') IS NULL THEN
        RAISE EXCEPTION 'Tender Storage requires operation-aware policies';
    END IF;
END;
$tender_preflight$;

-- 1. TENDER NUMBER SEQUENCE

CREATE SEQUENCE public.tender_number_seq;

-- 2. SECURE TENDER NUMBER GENERATOR

CREATE FUNCTION public.next_tender_number()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT 'TND-' || pg_catalog.to_char(CURRENT_DATE, 'YYYY') || '-'
        || pg_catalog.lpad(n, greatest(6, length(n)), '0')
    FROM (SELECT pg_catalog.nextval('public.tender_number_seq'::pg_catalog.regclass)::text AS n) seq;
$$;

REVOKE ALL ON FUNCTION public.next_tender_number() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.tender_number_seq FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.assign_tender_number()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    NEW.tender_number := public.next_tender_number();
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.assign_tender_number() FROM PUBLIC, anon, authenticated;

-- 3. TENDERS TABLE

CREATE TABLE public.tenders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    tender_number text NOT NULL UNIQUE,

    title text NOT NULL
        CHECK (btrim(title) <> ''),

    description text,

    issuing_organization text NOT NULL
        CHECK (btrim(issuing_organization) <> ''),

    customer_id uuid
        REFERENCES public.customers(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,

    project_id uuid
        REFERENCES public.projects(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,

    submission_deadline timestamptz NOT NULL CHECK (isfinite(submission_deadline)),

    estimated_amount numeric(14,2) NOT NULL DEFAULT 0
        CHECK (estimated_amount >= 0),

    quoted_amount numeric(14,2) NOT NULL DEFAULT 0
        CHECK (quoted_amount >= 0),

    status text NOT NULL DEFAULT 'Draft'
        CHECK (
            status IN (
                'Draft',
                'Preparing',
                'Submitted',
                'Won',
                'Lost',
                'Withdrawn'
            )
        ),

    owner_id uuid NOT NULL
        REFERENCES public.profiles(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    created_by uuid NOT NULL
        REFERENCES public.profiles(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT tenders_project_customer_fk FOREIGN KEY (project_id, customer_id)
        REFERENCES public.projects(id, customer_id) DEFERRABLE INITIALLY DEFERRED
);

-- 4. TENDER DOCUMENT METADATA
-- Actual files will live in a private Supabase Storage bucket.
-- No public file URLs should be stored here.

CREATE TRIGGER tenders_assign_number BEFORE INSERT ON public.tenders
FOR EACH ROW EXECUTE FUNCTION public.assign_tender_number();

CREATE TABLE public.tender_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    tender_id uuid NOT NULL
        REFERENCES public.tenders(id)
        ON DELETE RESTRICT,

    storage_path text NOT NULL UNIQUE
        CHECK (storage_path = tender_id::text || '/' || id::text || '.pdf'),

    file_name text NOT NULL
        CHECK (btrim(file_name) <> '' AND length(file_name) <= 200
               AND file_name !~ '[[:cntrl:]/]' AND strpos(file_name, chr(92)) = 0
               AND lower(right(file_name, 4)) = '.pdf'),

    mime_type text NOT NULL
        CHECK (mime_type = 'application/pdf'),

    size_bytes bigint NOT NULL
        CHECK (size_bytes BETWEEN 5 AND 921600),

    uploaded_by uuid NOT NULL
        REFERENCES public.profiles(id)
        ON DELETE RESTRICT,

    created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. INDEXES

CREATE INDEX tenders_deadline_idx
    ON public.tenders(submission_deadline);

CREATE INDEX tenders_status_idx
    ON public.tenders(status);

CREATE INDEX tenders_customer_idx
    ON public.tenders(customer_id)
    WHERE customer_id IS NOT NULL;

CREATE INDEX tenders_project_idx
    ON public.tenders(project_id)
    WHERE project_id IS NOT NULL;

CREATE INDEX tenders_owner_idx
    ON public.tenders(owner_id);

CREATE INDEX tenders_created_at_idx
    ON public.tenders(created_at DESC);

CREATE INDEX tender_documents_tender_idx
    ON public.tender_documents(tender_id);

CREATE INDEX tender_documents_uploaded_by_idx
    ON public.tender_documents(uploaded_by);

-- 6. IMMUTABLE TENDER FIELDS

CREATE FUNCTION public.protect_tender_immutable_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION USING ERRCODE = '22000', MESSAGE = 'Tender identity and ownership are immutable';
    END IF;

    IF NEW.tender_number IS DISTINCT FROM OLD.tender_number THEN
        RAISE EXCEPTION USING
            ERRCODE = '22000',
            MESSAGE = 'tenders.tender_number is immutable';
    END IF;

    IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
        RAISE EXCEPTION USING
            ERRCODE = '22000',
            MESSAGE = 'tenders.created_by is immutable';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_tender_immutable_fields()
FROM PUBLIC, anon, authenticated;

CREATE TRIGGER tenders_protect_immutable_fields
BEFORE UPDATE ON public.tenders
FOR EACH ROW
EXECUTE FUNCTION public.protect_tender_immutable_fields();

-- 7. UPDATED_AT TRIGGER

CREATE FUNCTION public.set_tender_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = pg_catalog.now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER tenders_set_updated_at
BEFORE UPDATE ON public.tenders
FOR EACH ROW
EXECUTE FUNCTION public.set_tender_updated_at();

REVOKE ALL ON FUNCTION public.set_tender_updated_at() FROM PUBLIC, anon, authenticated;

-- 8. ENABLE RLS

ALTER TABLE public.tenders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tender_documents ENABLE ROW LEVEL SECURITY;

-- Enforce active status even when a caller has a valid JWT and role row.
CREATE POLICY tender_active_profile ON public.tenders AS RESTRICTIVE FOR ALL TO authenticated
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active IS TRUE))
WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND p.is_active IS TRUE));

CREATE POLICY tender_visible_related_records ON public.tenders AS RESTRICTIVE FOR ALL TO authenticated
USING (true)
WITH CHECK (
    (customer_id IS NULL OR EXISTS (SELECT 1 FROM public.customers c WHERE c.id = tenders.customer_id))
    AND (project_id IS NULL OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = tenders.project_id))
);

CREATE POLICY tender_creator_attribution ON public.tenders AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (owner_id = (SELECT auth.uid()) AND created_by = (SELECT auth.uid()));

-- 9. ADMINISTRATOR TENDER ACCESS

CREATE POLICY "Administrators can manage all tenders"
ON public.tenders
FOR ALL
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.user_roles r
        WHERE r.user_id = (SELECT auth.uid())
          AND r.role = 'Administrator'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.user_roles r
        WHERE r.user_id = (SELECT auth.uid())
          AND r.role = 'Administrator'
    )
);

-- 10. SALES EXECUTIVE TENDER ACCESS

CREATE POLICY "Sales Executives can read their tenders"
ON public.tenders
FOR SELECT
TO authenticated
USING (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles r
        WHERE r.user_id = (SELECT auth.uid())
          AND r.role = 'Sales Executive'
    )
);

CREATE POLICY "Sales Executives can create their tenders"
ON public.tenders
FOR INSERT
TO authenticated
WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND created_by = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles r
        WHERE r.user_id = (SELECT auth.uid())
          AND r.role = 'Sales Executive'
    )
);

CREATE POLICY "Sales Executives can update their tenders"
ON public.tenders
FOR UPDATE
TO authenticated
USING (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles r
        WHERE r.user_id = (SELECT auth.uid())
          AND r.role = 'Sales Executive'
    )
)
WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles r
        WHERE r.user_id = (SELECT auth.uid())
          AND r.role = 'Sales Executive'
    )
);

CREATE POLICY "Sales Executives can delete their tenders"
ON public.tenders
FOR DELETE
TO authenticated
USING (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
        SELECT 1
        FROM public.user_roles r
        WHERE r.user_id = (SELECT auth.uid())
          AND r.role = 'Sales Executive'
    )
);

-- Documents inherit the parent policy. No UPDATE privilege is granted.
CREATE POLICY tender_document_read ON public.tender_documents FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id));

CREATE POLICY tender_document_insert ON public.tender_documents FOR INSERT TO authenticated
WITH CHECK (uploaded_by = (SELECT auth.uid())
            AND EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id));

CREATE POLICY tender_document_delete ON public.tender_documents FOR DELETE TO authenticated
USING (EXISTS (SELECT 1 FROM public.tenders t WHERE t.id = tender_id));

-- Storage authorizes application-provided bytes independently of metadata.
-- The lock covers the authorization query only. Storage and PostgREST
-- requests are separate transactions. Verify upload/delete races and
-- rehearse orphan reconciliation through the Storage API before release.
CREATE FUNCTION public.can_upload_tender_document(object_name text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF auth.uid() IS NULL THEN RETURN false; END IF;
    PERFORM 1
    FROM public.tender_documents d
    JOIN public.tenders t ON t.id = d.tender_id
    JOIN public.profiles p ON p.id = auth.uid() AND p.is_active IS TRUE
    WHERE d.storage_path = object_name AND d.uploaded_by = auth.uid()
      AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid()
          AND (r.role = 'Administrator' OR (r.role = 'Sales Executive' AND t.owner_id = r.user_id)))
    FOR SHARE OF d;
    RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.can_upload_tender_document(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_upload_tender_document(text) TO authenticated;

CREATE FUNCTION public.protect_tender_document_object()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM storage.objects o
               WHERE o.bucket_id = 'gridline-tender-documents' AND o.name = OLD.storage_path) THEN
        RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Remove the Storage object before deleting metadata';
    END IF;
    RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.protect_tender_document_object() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER tender_documents_protect_object BEFORE DELETE ON public.tender_documents
FOR EACH ROW EXECUTE FUNCTION public.protect_tender_document_object();

-- Supabase Storage delete uses SELECT as well as DELETE. Limit SELECT to
-- authenticated downloads and deletes so it cannot mint bearer download URLs.
CREATE POLICY tender_storage_read ON storage.objects FOR SELECT TO authenticated
USING (
    bucket_id = 'gridline-tender-documents'
    AND storage.allow_any_operation(ARRAY['object.get_authenticated','object.get_authenticated_info',
                                           'object.head_authenticated_info','object.delete','object.delete_many'])
    AND EXISTS (SELECT 1 FROM public.tender_documents d WHERE d.storage_path = name)
);

CREATE POLICY tender_storage_upload ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'gridline-tender-documents'
    AND storage.allow_only_operation('object.upload')
    AND public.can_upload_tender_document(name)
);

CREATE POLICY tender_storage_delete ON storage.objects FOR DELETE TO authenticated
USING (
    bucket_id = 'gridline-tender-documents'
    AND storage.allow_any_operation(ARRAY['object.delete','object.delete_many'])
    AND EXISTS (SELECT 1 FROM public.tender_documents d WHERE d.storage_path = name)
);

REVOKE ALL ON public.tenders, public.tender_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.tenders TO authenticated;
GRANT INSERT (title, description, issuing_organization, customer_id, project_id,
    submission_deadline, estimated_amount, quoted_amount, status, owner_id, created_by)
ON public.tenders TO authenticated;
GRANT UPDATE (title, description, issuing_organization, customer_id, project_id,
    submission_deadline, estimated_amount, quoted_amount, status)
ON public.tenders TO authenticated;
GRANT SELECT, DELETE ON public.tender_documents TO authenticated;
GRANT INSERT (id, tender_id, storage_path, file_name, mime_type, size_bytes, uploaded_by)
ON public.tender_documents TO authenticated;

COMMIT;
