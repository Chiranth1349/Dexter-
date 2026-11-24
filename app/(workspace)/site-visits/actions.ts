"use server";

import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";

export type SiteVisitInput = {
  project_id: string;
  visit_date: string;
  observations: string;
  work_completed: string;
  issues: string;
};

export type SiteVisitActionResult = { ok: true } | { ok: false; message: string };

type NormalizedSiteVisit = {
  project_id: string;
  visit_date: string;
  observations: string | null;
  work_completed: string | null;
  issues: string | null;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizeInput(input: SiteVisitInput): NormalizedSiteVisit | string {
  if (!input || typeof input !== "object") return "Enter valid site visit details.";
  const fields = input as Partial<SiteVisitInput>;
  const projectId = typeof fields.project_id === "string" ? fields.project_id.trim() : "";
  const visitDate = typeof fields.visit_date === "string" ? fields.visit_date.trim() : "";
  if (!uuidPattern.test(projectId)) return "Select a valid project.";
  if (!validDate(visitDate)) return "Enter a valid visit date.";
  return {
    project_id: projectId,
    visit_date: visitDate,
    observations: typeof fields.observations === "string" ? fields.observations.trim() || null : null,
    work_completed: typeof fields.work_completed === "string" ? fields.work_completed.trim() || null : null,
    issues: typeof fields.issues === "string" ? fields.issues.trim() || null : null,
  };
}

function failure(error: unknown, operation: "save" | "delete" = "save"): SiteVisitActionResult {
  if (error instanceof AuthorizationError) return { ok: false, message: "You are not authorized to make this change." };
  if (operation === "delete" && typeof error === "object" && error !== null && "code" in error && error.code === "23503") {
    return { ok: false, message: "This site visit is linked to other records and cannot be deleted." };
  }
  return { ok: false, message: operation === "delete" ? "The site visit could not be deleted. Please try again." : "The site visit could not be saved. Please try again." };
}

async function validateProject(projectId: string, supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>) {
  const { data, error } = await supabase.from("projects").select("id").eq("id", projectId).maybeSingle();
  return !error && data ? null : "The selected project is unavailable to your account.";
}

export async function createSiteVisit(input: SiteVisitInput): Promise<SiteVisitActionResult> {
  try {
    const { user, supabase } = await requireServerPermission("site_visits:create");
    const visit = normalizeInput(input);
    if (typeof visit === "string") return { ok: false, message: visit };
    const relationError = await validateProject(visit.project_id, supabase);
    if (relationError) return { ok: false, message: relationError };
    const { error } = await supabase.from("site_visits").insert({ ...visit, visited_by: user.id });
    return error ? failure(error) : { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function updateSiteVisit(id: string, input: SiteVisitInput): Promise<SiteVisitActionResult> {
  try {
    if (typeof id !== "string" || !uuidPattern.test(id.trim())) return { ok: false, message: "Select a valid site visit." };
    const { supabase } = await requireServerPermission("site_visits:update");
    const visit = normalizeInput(input);
    if (typeof visit === "string") return { ok: false, message: visit };
    const relationError = await validateProject(visit.project_id, supabase);
    if (relationError) return { ok: false, message: relationError };
    const { data, error } = await supabase.from("site_visits").update(visit).eq("id", id).select("id").maybeSingle();
    if (error) return failure(error);
    return data ? { ok: true } : { ok: false, message: "Site visit was not found or is no longer available to your account." };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteSiteVisit(id: string): Promise<SiteVisitActionResult> {
  try {
    if (typeof id !== "string" || !uuidPattern.test(id.trim())) return { ok: false, message: "Select a valid site visit." };
    const { supabase } = await requireServerPermission("site_visits:delete");
    const { data, error } = await supabase.from("site_visits").delete().eq("id", id).select("id").maybeSingle();
    if (error) return failure(error, "delete");
    return data ? { ok: true } : { ok: false, message: "Site visit was not found or could not be deleted." };
  } catch (error) {
    return failure(error, "delete");
  }
}
