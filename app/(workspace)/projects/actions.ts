"use server";

import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";

import { PROJECT_STATUSES } from "@/lib/statuses";
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export type ProjectInput = {
  project_code: string;
  name: string;
  customer_id: string;
  description: string;
  status: string;
  start_date: string;
  end_date: string;
  estimated_cost: string;
};

export type ProjectActionResult = { ok: true } | { ok: false; message: string };

type NormalizedProject = {
  project_code: string;
  name: string;
  customer_id: string | null;
  description: string | null;
  status: ProjectStatus;
  start_date: string | null;
  end_date: string | null;
  estimated_cost: number | null;
};

function normalizeInput(input: ProjectInput): NormalizedProject | string {
  if (!input || typeof input !== "object") return "Enter valid project details.";
  const fields = input as Partial<ProjectInput>;
  const projectCode = typeof fields.project_code === "string" ? fields.project_code.trim() : "";
  const name = typeof fields.name === "string" ? fields.name.trim() : "";
  const customerId = typeof fields.customer_id === "string" ? fields.customer_id.trim() : "";
  const description = typeof fields.description === "string" ? fields.description.trim() : "";
  const status = typeof fields.status === "string" ? fields.status : "";
  const startDate = typeof fields.start_date === "string" ? fields.start_date.trim() : "";
  const endDate = typeof fields.end_date === "string" ? fields.end_date.trim() : "";
  const costValue = typeof fields.estimated_cost === "string" ? fields.estimated_cost.trim() : "";

  if (!projectCode) return "Enter a project code.";
  if (!name) return "Enter a project name.";
  if (!PROJECT_STATUSES.includes(status as ProjectStatus)) return "Select a valid project status.";
  if (customerId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(customerId)) {
    return "Select a valid customer.";
  }
  if (startDate && !isValidDate(startDate)) return "Enter a valid start date.";
  if (endDate && !isValidDate(endDate)) return "Enter a valid end date.";
  if (startDate && endDate && endDate < startDate) return "The end date cannot be before the start date.";

  let estimatedCost: number | null = null;
  if (costValue) {
    estimatedCost = Number(costValue);
    if (!Number.isFinite(estimatedCost) || estimatedCost < 0) return "Enter an estimated cost of zero or more.";
  }

  return {
    project_code: projectCode,
    name,
    customer_id: customerId || null,
    description: description || null,
    status: status as ProjectStatus,
    start_date: startDate || null,
    end_date: endDate || null,
    estimated_cost: estimatedCost,
  };
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function actionFailure(error: unknown, operation: "save" | "delete" = "save"): ProjectActionResult {
  if (error instanceof AuthorizationError) return { ok: false, message: "You are not authorized to make this change." };

  if (typeof error === "object" && error !== null && "code" in error) {
    if (error.code === "23505") return { ok: false, message: "That project code is already in use. Choose another code." };
    if (operation === "delete" && error.code === "23503") {
      return { ok: false, message: "This project has linked records and cannot be deleted until those records are removed or reassigned." };
    }
  }

  return { ok: false, message: operation === "delete" ? "The project could not be deleted. Please try again." : "The project could not be saved. Please try again." };
}

export async function createProject(input: ProjectInput): Promise<ProjectActionResult> {
  try {
    const { user, supabase } = await requireServerPermission("projects:create");
    const project = normalizeInput(input);
    if (typeof project === "string") return { ok: false, message: project };

    const { error } = await supabase.from("projects").insert({ ...project, created_by: user.id });
    if (error) return actionFailure(error);
    return { ok: true };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function updateProject(id: string, input: ProjectInput): Promise<ProjectActionResult> {
  try {
    if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Select a valid project." };
    const { supabase } = await requireServerPermission("projects:update");
    const project = normalizeInput(input);
    if (typeof project === "string") return { ok: false, message: project };

    const { data, error } = await supabase.from("projects").update(project).eq("id", id).select("id").maybeSingle();
    if (error) return actionFailure(error);
    if (!data) return { ok: false, message: "Project was not found or is no longer available to your account." };
    return { ok: true };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function deleteProject(id: string): Promise<ProjectActionResult> {
  try {
    if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Select a valid project." };
    const { supabase } = await requireServerPermission("projects:delete");
    const { data, error } = await supabase.from("projects").delete().eq("id", id).select("id").maybeSingle();
    if (error) return actionFailure(error, "delete");
    if (!data) return { ok: false, message: "Project was not found or could not be deleted." };
    return { ok: true };
  } catch (error) {
    return actionFailure(error, "delete");
  }
}
