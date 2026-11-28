"use server";

import { TENDER_STATUSES } from "@/lib/statuses";
import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";
import { TENDER_BUCKET, TENDER_MAX_BYTES, tenderUuid } from "@/lib/tenders/documents";

export type TenderInput = {
  title: string; description: string; issuing_organization: string;
  customer_id: string; project_id: string; submission_deadline: string;
  estimated_amount: number; quoted_amount: number; status: string;
};
export type TenderResult = { ok: true } | { ok: false; message: string };
type TenderContext = Awaited<ReturnType<typeof requireServerPermission>>;

function reject(message: string): TenderResult {
  return { ok: false, message };
}

function failure(error: unknown): TenderResult {
  if (error instanceof AuthorizationError) return reject("You are not authorized to make this change.");
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  if (code === "PGRST205" || code === "42P01") return reject("The approved Tender migration is required.");
  if (code === "23503") return reject("Check the selected customer and project, or remove attached documents before deleting.");
  return reject("The tender change could not be saved.");
}

function normalize(input: TenderInput) {
  const title = input?.title?.trim();
  const issuing_organization = input?.issuing_organization?.trim();
  const customer_id = input?.customer_id?.trim() || null;
  const project_id = input?.project_id?.trim() || null;
  const deadline = input?.submission_deadline;
  const validAmount = (amount: number) => Number.isFinite(amount) && amount >= 0 &&
    amount < 1e12 && Number(amount.toFixed(2)) === amount;
  if (!title || !issuing_organization) return "Enter a tender title and issuing organization.";
  if ((customer_id && !tenderUuid.test(customer_id)) || (project_id && !tenderUuid.test(project_id))) {
    return "Select valid customer and project records.";
  }
  if (typeof deadline !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(deadline) ||
      !Number.isFinite(Date.parse(deadline)) || new Date(deadline).toISOString() !== deadline) {
    return "Enter a valid submission deadline.";
  }
  if (!validAmount(input.estimated_amount) || !validAmount(input.quoted_amount)) {
    return "Enter non-negative amounts with up to two decimal places.";
  }
  if (!(TENDER_STATUSES as readonly string[]).includes(input.status)) return "Select a valid status.";
  return {
    title, issuing_organization, customer_id, project_id, submission_deadline: deadline,
    description: input.description?.trim() || null, status: input.status,
    estimated_amount: input.estimated_amount, quoted_amount: input.quoted_amount,
  };
}

async function saveTender(id: string | null, input: TenderInput): Promise<TenderResult> {
  try {
    const { supabase, user, roles } = await requireServerPermission(id ? "tenders:update" : "tenders:create");
    const value = normalize(input);
    if (typeof value === "string") return reject(value);
    if (value.customer_id) {
      const customer = await supabase.from("customers").select("id").eq("id", value.customer_id).maybeSingle();
      if (customer.error || !customer.data) return reject("The selected customer is unavailable.");
    }
    if (value.project_id) {
      const project = await supabase.from("projects").select("customer_id").eq("id", value.project_id).maybeSingle();
      if (project.error || !project.data) return reject("The selected project is unavailable.");
      if (value.customer_id && project.data.customer_id !== value.customer_id) {
        return reject("The selected project must belong to the selected customer.");
      }
    }
    if (!id) {
      const { error } = await supabase.from("tenders").insert({ ...value, owner_id: user.id, created_by: user.id });
      return error ? failure(error) : { ok: true };
    }
    let query = supabase.from("tenders").update(value).eq("id", id);
    if (!roles.includes("Administrator")) query = query.eq("owner_id", user.id);
    const { data, error } = await query.select("id").maybeSingle();
    if (error) return failure(error);
    return data ? { ok: true } : reject("Tender was not found or is outside your access.");
  } catch (error) {
    return failure(error);
  }
}

export async function createTender(input: TenderInput) {
  return saveTender(null, input);
}

export async function updateTender(id: string, input: TenderInput) {
  if (!tenderUuid.test(id)) return reject("Select a valid tender.");
  return saveTender(id, input);
}

export async function deleteTender(id: string): Promise<TenderResult> {
  try {
    const { supabase, user, roles } = await requireServerPermission("tenders:delete");
    if (!tenderUuid.test(id)) return reject("Select a valid tender.");
    let query = supabase.from("tenders").delete().eq("id", id);
    if (!roles.includes("Administrator")) query = query.eq("owner_id", user.id);
    const { data, error } = await query.select("id").maybeSingle();
    if (error) return failure(error);
    return data ? { ok: true } : reject("Tender was not found or is outside your access.");
  } catch (error) {
    return failure(error);
  }
}

async function findWritableTender({ supabase, user, roles }: TenderContext, tenderId: string) {
  let query = supabase.from("tenders").select("id").eq("id", tenderId);
  if (!roles.includes("Administrator")) query = query.eq("owner_id", user.id);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function uploadTenderDocument(tenderId: string, form: FormData): Promise<TenderResult> {
  try {
    const context = await requireServerPermission("tenders:update");
    if (!tenderUuid.test(tenderId) || !await findWritableTender(context, tenderId)) {
      return reject("Tender was not found or is outside your access.");
    }
    const file = form.get("document");
    if (!(file instanceof File) || file.type !== "application/pdf" ||
        !file.name.toLowerCase().endsWith(".pdf") || file.name.length > 200 ||
        /[\x00-\x1f\x7f/\\]/.test(file.name) || file.size < 5 || file.size > TENDER_MAX_BYTES ||
        await file.slice(0, 5).text() !== "%PDF-") {
      return reject("Choose a PDF file up to 900 KiB with a valid filename.");
    }

    const id = crypto.randomUUID();
    const path = `${tenderId}/${id}.pdf`;
    const { supabase, user } = context;
    const reserved = await supabase.from("tender_documents").insert({
      id, tender_id: tenderId, storage_path: path, file_name: file.name,
      mime_type: "application/pdf", size_bytes: file.size, uploaded_by: user.id,
    });
    if (reserved.error) return failure(reserved.error);

    try {
      const uploaded = await supabase.storage.from(TENDER_BUCKET).upload(path, file, {
        contentType: "application/pdf", cacheControl: "0", upsert: false,
      });
      if (!uploaded.error) return { ok: true };
    } catch {
      // A transport failure can occur before or after the object commits.
    }

    // The database refuses to remove metadata if Storage committed the object.
    try {
      const cleanup = await supabase.from("tender_documents").delete()
        .eq("id", id).eq("tender_id", tenderId).select("id").maybeSingle();
      if (!cleanup.error && cleanup.data) return reject("The file upload failed. Try again.");
    } catch {
      // Without confirmation, keep the retry message conservative.
    }
    return reject("Upload could not be confirmed. Check the document list before retrying.");
  } catch (error) {
    return failure(error);
  }
}

export async function deleteTenderDocument(tenderId: string, documentId: string): Promise<TenderResult> {
  try {
    const context = await requireServerPermission("tenders:update");
    if (!tenderUuid.test(tenderId) || !tenderUuid.test(documentId) || !await findWritableTender(context, tenderId)) {
      return reject("Document was not found or is outside your access.");
    }
    const { supabase } = context;
    const document = await supabase.from("tender_documents").select("storage_path")
      .eq("id", documentId).eq("tender_id", tenderId).maybeSingle();
    if (document.error || !document.data) return reject("Document was not found or is outside your access.");

    const removed = await supabase.storage.from(TENDER_BUCKET).remove([document.data.storage_path]);
    if (removed.error) return reject("The file could not be removed. Try again.");
    const metadata = await supabase.from("tender_documents").delete().eq("id", documentId)
      .eq("tender_id", tenderId).select("id").maybeSingle();
    return metadata.error || !metadata.data
      ? reject("Document removal could not be confirmed. Refresh and try again.")
      : { ok: true };
  } catch (error) {
    return failure(error);
  }
}
