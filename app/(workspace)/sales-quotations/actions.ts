"use server";

import { OPPORTUNITY_STAGES } from "@/lib/statuses";
import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";

export type OpportunityInput = { title: string; customer_id: string; project_id: string; description: string; stage: string; estimated_value: number; probability: number; expected_close_date: string };
export type OpportunityActionResult = { ok: true } | { ok: false; message: string };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const schemaMessage = "Sales Opportunities is waiting for its approved database migration. No changes were made.";
function missingSchema(error: unknown) { return Boolean(error && typeof error === "object" && "code" in error && (error.code === "PGRST205" || error.code === "42P01")); }

function normalize(input: OpportunityInput): OpportunityInput | string {
  const value = { title: input?.title?.trim() ?? "", customer_id: input?.customer_id?.trim() ?? "", project_id: input?.project_id?.trim() ?? "", description: input?.description?.trim() ?? "", stage: input?.stage?.trim() ?? "", expected_close_date: input?.expected_close_date?.trim() ?? "", estimated_value: Number(input?.estimated_value), probability: Number(input?.probability) };
  if (!value.title) return "Enter an opportunity title.";
  if (!uuid.test(value.customer_id)) return "Select a customer.";
  if (value.project_id && !uuid.test(value.project_id)) return "Select a valid project or leave it blank.";
  if (!(OPPORTUNITY_STAGES as readonly string[]).includes(value.stage)) return "Select a valid opportunity stage.";
  if (!Number.isFinite(value.estimated_value) || value.estimated_value < 0 || value.estimated_value > 999999999999.99) return "Enter an estimated value from 0 to 999999999999.99.";
  if (!Number.isInteger(value.probability) || value.probability < 0 || value.probability > 100) return "Probability must be a whole number from 0 to 100.";
  if (value.expected_close_date && !/^\d{4}-\d{2}-\d{2}$/.test(value.expected_close_date)) return "Enter a valid expected close date.";
  return value;
}

async function validateRelations(supabase: Awaited<ReturnType<typeof requireServerPermission>>["supabase"], input: OpportunityInput) {
  const customer = await supabase.from("customers").select("id").eq("id", input.customer_id).maybeSingle();
  if (customer.error || !customer.data) return "The selected customer is unavailable to your account.";
  if (!input.project_id) return null;
  const project = await supabase.from("projects").select("id,customer_id").eq("id", input.project_id).maybeSingle();
  if (project.error || !project.data) return "The selected project is unavailable to your account.";
  if (project.data.customer_id !== input.customer_id) return "The selected project must belong to the selected customer.";
  return null;
}

function failure(error: unknown, deleting = false): OpportunityActionResult {
  if (error instanceof AuthorizationError) return { ok: false, message: "You are not authorized to make this change." };
  if (missingSchema(error)) return { ok: false, message: schemaMessage };
  if (error && typeof error === "object" && "code" in error && error.code === "23505") return { ok: false, message: "An opportunity reference collision occurred. Please try again." };
  if (deleting && error && typeof error === "object" && "code" in error && error.code === "23503") return { ok: false, message: "This opportunity is linked to another record and cannot be deleted." };
  return { ok: false, message: deleting ? "The opportunity could not be deleted." : "The opportunity could not be saved." };
}

export async function createOpportunity(input: OpportunityInput): Promise<OpportunityActionResult> {
  try {
    const context = await requireServerPermission("sales_opportunities:create");
    const probe = await context.supabase.from("sales_opportunities").select("id").limit(1);
    if (probe.error) return failure(probe.error);
    const value = normalize(input); if (typeof value === "string") return { ok: false, message: value };
    const relationError = await validateRelations(context.supabase, value); if (relationError) return { ok: false, message: relationError };
    const { error } = await context.supabase.from("sales_opportunities").insert({ ...value, project_id: value.project_id || null, description: value.description || null, expected_close_date: value.expected_close_date || null, owner_id: context.user.id, created_by: context.user.id });
    return error ? failure(error) : { ok: true };
  } catch (error) { return failure(error); }
}

export async function updateOpportunity(id: string, input: OpportunityInput): Promise<OpportunityActionResult> {
  try {
    if (!uuid.test(id)) return { ok: false, message: "Select a valid opportunity." };
    const context = await requireServerPermission("sales_opportunities:update");
    const probe = await context.supabase.from("sales_opportunities").select("id").limit(1); if (probe.error) return failure(probe.error);
    const value = normalize(input); if (typeof value === "string") return { ok: false, message: value };
    const relationError = await validateRelations(context.supabase, value); if (relationError) return { ok: false, message: relationError };
    let query = context.supabase.from("sales_opportunities").update({ ...value, project_id: value.project_id || null, description: value.description || null, expected_close_date: value.expected_close_date || null }).eq("id", id).is("archived_at", null);
    if (!context.roles.includes("Administrator")) query = query.eq("owner_id", context.user.id);
    const { data, error } = await query.select("id").maybeSingle();
    if (error) return failure(error); if (!data) return { ok: false, message: "Opportunity was not found or is outside your access." }; return { ok: true };
  } catch (error) { return failure(error); }
}

export async function setOpportunityArchived(id: string, archived: boolean): Promise<OpportunityActionResult> {
  try {
    if (!uuid.test(id)) return { ok: false, message: "Select a valid opportunity." };
    const context = await requireServerPermission("sales_opportunities:update");
    if (typeof archived !== "boolean") return { ok: false, message: "Select archive or restore." };
    const probe = await context.supabase.from("sales_opportunities").select("id").limit(1);
    if (probe.error) return failure(probe.error);

    let query = context.supabase
      .from("sales_opportunities")
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq("id", id);
    if (!context.roles.includes("Administrator")) query = query.eq("owner_id", context.user.id);

    const { data, error } = await query.select("id").maybeSingle();
    if (error) return failure(error);
    if (!data) return { ok: false, message: "Opportunity was not found or is outside your access." };
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteOpportunity(id: string): Promise<OpportunityActionResult> {
  try {
    if (!uuid.test(id)) return { ok: false, message: "Select a valid opportunity." };
    const context = await requireServerPermission("sales_opportunities:delete");
    const probe = await context.supabase.from("sales_opportunities").select("id").limit(1); if (probe.error) return failure(probe.error, true);
    let query = context.supabase.from("sales_opportunities").delete().eq("id", id); if (!context.roles.includes("Administrator")) query = query.eq("owner_id", context.user.id);
    const { data, error } = await query.select("id").maybeSingle(); if (error) return failure(error, true); if (!data) return { ok: false, message: "Opportunity was not found or could not be deleted." }; return { ok: true };
  } catch (error) { return failure(error, true); }
}
