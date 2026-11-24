"use server";

import { QUOTATION_STATUSES } from "@/lib/statuses";
import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";

export type QuotationLineInput = { description: string; quantity: number; unit_price: number };
export type QuotationInput = { opportunity_id: string; customer_id: string; project_id: string; title: string; issue_date: string; valid_until: string; status: string; tax_rate: number; notes: string; line_items: QuotationLineInput[] };
export type QuotationResult = { ok: true } | { ok: false; message: string };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const absent = (error: unknown) => Boolean(error && typeof error === "object" && "code" in error && (error.code === "PGRST205" || error.code === "42P01"));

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
  if (!value.line_items.length || value.line_items.some((line) => !line.description || !Number.isFinite(line.quantity) || line.quantity <= 0 || !Number.isFinite(line.unit_price) || line.unit_price < 0)) return "Add at least one valid line item with a positive quantity.";
  return value;
}
function failure(error: unknown): QuotationResult { if (error instanceof AuthorizationError) return { ok: false, message: "You are not authorized to make this change." }; if (absent(error)) return { ok: false, message: "Quotations are waiting for the approved database migration. No changes were made." }; return { ok: false, message: "The quotation could not be saved." }; }

async function saveQuotation(id: string | null, input: QuotationInput): Promise<QuotationResult> {
  try {
    const context = await requireServerPermission(id ? "quotations:update" : "quotations:create");
    const probe = await context.supabase.from("quotations").select("id").limit(1); if (probe.error) return failure(probe.error);
    const value = normalize(input); if (typeof value === "string") return { ok: false, message: value };
    const project = value.project_id ? await context.supabase.from("projects").select("customer_id").eq("id", value.project_id).maybeSingle() : null;
    if (project && (project.error || project.data?.customer_id !== value.customer_id)) return { ok: false, message: "The project must belong to the selected customer." };
    const subtotal = value.line_items.reduce((sum, line) => sum + line.quantity * line.unit_price, 0); const taxAmount = subtotal * value.tax_rate / 100;
    const payload = { opportunity_id: value.opportunity_id || null, customer_id: value.customer_id, project_id: value.project_id || null, title: value.title, issue_date: value.issue_date, valid_until: value.valid_until, status: value.status, subtotal, tax_rate: value.tax_rate, tax_amount: taxAmount, grand_total: subtotal + taxAmount, notes: value.notes || null };
    let quotationId = id;
    if (id) { let query = context.supabase.from("quotations").update(payload).eq("id", id); if (!context.roles.includes("Administrator")) query = query.eq("owner_id", context.user.id); const updated = await query.select("id").maybeSingle(); if (updated.error) return failure(updated.error); if (!updated.data) return { ok: false, message: "Quotation was not found or is outside your access." }; }
    else { const created = await context.supabase.from("quotations").insert({ ...payload, owner_id: context.user.id, created_by: context.user.id }).select("id").single(); if (created.error) return failure(created.error); quotationId = created.data.id; }
    if (!quotationId) return { ok: false, message: "The quotation could not be saved." };
    if (id) { const removed = await context.supabase.from("quotation_line_items").delete().eq("quotation_id", quotationId); if (removed.error) return failure(removed.error); }
    const items = value.line_items.map((line, index) => ({ quotation_id: quotationId, description: line.description, quantity: line.quantity, unit_price: line.unit_price, line_total: line.quantity * line.unit_price, sort_order: index }));
    const inserted = await context.supabase.from("quotation_line_items").insert(items); return inserted.error ? failure(inserted.error) : { ok: true };
  } catch (error) { return failure(error); }
}
export async function createQuotation(input: QuotationInput) { return saveQuotation(null, input); }
export async function updateQuotation(id: string, input: QuotationInput) { if (!uuid.test(id)) return { ok: false, message: "Select a valid quotation." } as QuotationResult; return saveQuotation(id, input); }
export async function deleteQuotation(id: string): Promise<QuotationResult> { try { if (!uuid.test(id)) return { ok: false, message: "Select a valid quotation." }; const context = await requireServerPermission("quotations:delete"); const probe = await context.supabase.from("quotations").select("id").limit(1); if (probe.error) return failure(probe.error); let query = context.supabase.from("quotations").delete().eq("id", id); if (!context.roles.includes("Administrator")) query = query.eq("owner_id", context.user.id); const result = await query.select("id").maybeSingle(); if (result.error) return failure(result.error); return result.data ? { ok: true } : { ok: false, message: "Quotation was not found or could not be deleted." }; } catch (error) { return failure(error); } }
