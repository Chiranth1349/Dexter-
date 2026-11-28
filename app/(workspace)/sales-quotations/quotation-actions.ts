"use server";

import { QUOTATION_STATUSES } from "@/lib/statuses";
import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";

export type QuotationLineInput = { description: string; quantity: number; unit_price: number };
export type QuotationInput = { opportunity_id: string; customer_id: string; project_id: string; title: string; issue_date: string; valid_until: string; status: string; tax_rate: number; notes: string; line_items: QuotationLineInput[] };
export type QuotationResult = { ok: true } | { ok: false; message: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const absent = (error: unknown) => Boolean(error && typeof error === "object" && "code" in error && (error.code === "PGRST205" || error.code === "42P01" || error.code === "PGRST202"));

function normalize(input: QuotationInput): QuotationInput | string {
  const value = { ...input, title: input?.title?.trim() ?? "", customer_id: input?.customer_id?.trim() ?? "", project_id: input?.project_id?.trim() ?? "", opportunity_id: input?.opportunity_id?.trim() ?? "", notes: input?.notes?.trim() ?? "", issue_date: input?.issue_date?.trim() ?? "", valid_until: input?.valid_until?.trim() ?? "", status: input?.status?.trim() ?? "", tax_rate: Number(input?.tax_rate), line_items: Array.isArray(input?.line_items) ? input.line_items.map((line) => ({ description: line.description?.trim() ?? "", quantity: Number(line.quantity), unit_price: Number(line.unit_price) })) : [] };
  if (!value.title) return "Enter a quotation title.";
  if (!uuid.test(value.customer_id)) return "Select a customer.";
  if (value.project_id && !uuid.test(value.project_id)) return "Select a valid project.";
  if (value.opportunity_id && !uuid.test(value.opportunity_id)) return "Select a valid opportunity.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.issue_date) || !/^\d{4}-\d{2}-\d{2}$/.test(value.valid_until)) return "Enter issue and validity dates.";
  if (value.valid_until < value.issue_date) return "Valid until cannot be earlier than the issue date.";
  if (!(QUOTATION_STATUSES as readonly string[]).includes(value.status)) return "Select a valid quotation status.";
  if (!Number.isFinite(value.tax_rate) || value.tax_rate < 0 || value.tax_rate > 100) return "Tax rate must be from 0 to 100.";
  if (!value.line_items.length || value.line_items.length > 200 || value.line_items.some((line) => !line.description || !Number.isFinite(line.quantity) || line.quantity <= 0 || !Number.isFinite(line.unit_price) || line.unit_price < 0)) return "Add at least one valid line item with a positive quantity.";
  return value;
}
function failure(error: unknown): QuotationResult { if (error instanceof AuthorizationError) return { ok: false, message: "You are not authorized to make this change." }; if (absent(error)) return { ok: false, message: "Quotations are waiting for the approved database migration. No changes were made." }; return { ok: false, message: "The quotation could not be saved." }; }

async function saveQuotation(id: string | null, input: QuotationInput, requestId: string, revision: string | null): Promise<QuotationResult> {
  try {
    const context = await requireServerPermission(id ? "quotations:update" : "quotations:create");
    if (!uuid.test(requestId) || (id && (!revision || !uuid.test(revision)))) {
      return { ok: false, message: "Reload the quotation and try again." };
    }
    const value = normalize(input);
    if (typeof value === "string") return { ok: false, message: value };

    const { error } = await context.supabase.rpc("save_quotation", {
      p_id: id,
      p_expected_revision: revision,
      p_request_id: requestId,
      p_payload: {
        customer_id: value.customer_id,
        project_id: value.project_id || null,
        opportunity_id: value.opportunity_id || null,
        title: value.title,
        notes: value.notes || null,
        issue_date: value.issue_date,
        valid_until: value.valid_until,
        status: value.status,
        tax_rate: value.tax_rate,
        line_items: value.line_items,
      },
    });
    if (error?.code === "PT409") return { ok: false, message: "This quotation or save request has changed. Reload before trying again." };
    if (error?.code === "22023") return { ok: false, message: "Check the linked records, dates, amounts and line items." };
    if (error?.code === "42501") return { ok: false, message: "This quotation or a linked record is unavailable to your account." };
    return error ? failure(error) : { ok: true };
  } catch (error) { return failure(error); }
}
export async function createQuotation(input: QuotationInput, requestId: string) { return saveQuotation(null, input, requestId, null); }
export async function updateQuotation(id: string, input: QuotationInput, requestId: string, revision: string) { if (!uuid.test(id)) return { ok: false, message: "Select a valid quotation." } as QuotationResult; return saveQuotation(id, input, requestId, revision); }
export async function deleteQuotation(id: string): Promise<QuotationResult> { try { if (!uuid.test(id)) return { ok: false, message: "Select a valid quotation." }; const context = await requireServerPermission("quotations:delete"); const probe = await context.supabase.from("quotations").select("id").limit(1); if (probe.error) return failure(probe.error); let query = context.supabase.from("quotations").delete().eq("id", id); if (!context.roles.includes("Administrator")) query = query.eq("owner_id", context.user.id); const result = await query.select("id").maybeSingle(); if (result.error) return failure(result.error); return result.data ? { ok: true } : { ok: false, message: "Quotation was not found or could not be deleted." }; } catch (error) { return failure(error); } }
