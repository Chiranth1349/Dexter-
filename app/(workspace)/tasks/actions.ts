"use server";

import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";

import { TASK_STATUSES } from "@/lib/statuses";
export type TaskStatus = (typeof TASK_STATUSES)[number];

export type TaskInput = {
  project_id: string;
  title: string;
  description: string;
  assigned_to: string;
  status: string;
  due_date: string;
};

export type TaskActionResult = { ok: true } | { ok: false; message: string };

type NormalizedTask = {
  project_id: string;
  title: string;
  description: string | null;
  assigned_to: string | null;
  status: TaskStatus;
  due_date: string | null;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeInput(input: TaskInput): NormalizedTask | string {
  if (!input || typeof input !== "object") return "Enter valid task details.";
  const fields = input as Partial<TaskInput>;
  const projectId = typeof fields.project_id === "string" ? fields.project_id.trim() : "";
  const title = typeof fields.title === "string" ? fields.title.trim() : "";
  const description = typeof fields.description === "string" ? fields.description.trim() : "";
  const assignedTo = typeof fields.assigned_to === "string" ? fields.assigned_to.trim() : "";
  const status = typeof fields.status === "string" ? fields.status : "";
  const dueDate = typeof fields.due_date === "string" ? fields.due_date.trim() : "";

  if (!uuidPattern.test(projectId)) return "Select a valid project.";
  if (!title) return "Enter a task title.";
  if (!TASK_STATUSES.includes(status as TaskStatus)) return "Select a valid task status.";
  if (assignedTo && !uuidPattern.test(assignedTo)) return "Select a valid team member.";
  if (dueDate && !isValidDate(dueDate)) return "Enter a valid due date.";

  return {
    project_id: projectId,
    title,
    description: description || null,
    assigned_to: assignedTo || null,
    status: status as TaskStatus,
    due_date: dueDate || null,
  };
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function actionFailure(error: unknown): TaskActionResult {
  if (error instanceof AuthorizationError) return { ok: false, message: "You are not authorized to make this change." };
  return { ok: false, message: "The task could not be saved. Please try again." };
}

async function validateProjectAndAssignee(project: NormalizedTask, supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>) {
  const { data: projectRow, error: projectError } = await supabase
    .from("projects")
    .select("id")
    .eq("id", project.project_id)
    .maybeSingle();
  if (projectError || !projectRow) return "The selected project is unavailable to your account.";

  if (project.assigned_to) {
    const { data: membership, error: membershipError } = await supabase
      .from("project_members")
      .select("user_id")
      .eq("project_id", project.project_id)
      .eq("user_id", project.assigned_to)
      .maybeSingle();
    if (membershipError || !membership) return "Choose an active team member assigned to this project.";

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id,is_active")
      .eq("id", project.assigned_to)
      .maybeSingle();
    if (profileError || profile?.is_active !== true) return "Choose an active team member assigned to this project.";
  }

  return null;
}

export async function createTask(input: TaskInput): Promise<TaskActionResult> {
  try {
    const { supabase } = await requireServerPermission("tasks:create");
    const task = normalizeInput(input);
    if (typeof task === "string") return { ok: false, message: task };
    const relationError = await validateProjectAndAssignee(task, supabase);
    if (relationError) return { ok: false, message: relationError };

    const { error } = await supabase.from("tasks").insert(task);
    if (error) return actionFailure(error);
    return { ok: true };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function updateTask(id: string, input: TaskInput): Promise<TaskActionResult> {
  try {
    if (typeof id !== "string" || !uuidPattern.test(id.trim())) return { ok: false, message: "Select a valid task." };
    const { supabase } = await requireServerPermission("tasks:update");
    const task = normalizeInput(input);
    if (typeof task === "string") return { ok: false, message: task };
    const relationError = await validateProjectAndAssignee(task, supabase);
    if (relationError) return { ok: false, message: relationError };

    const { data, error } = await supabase.from("tasks").update(task).eq("id", id).select("id").maybeSingle();
    if (error) return actionFailure(error);
    if (!data) return { ok: false, message: "Task was not found or is no longer available to your account." };
    return { ok: true };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function deleteTask(id: string): Promise<TaskActionResult> {
  try {
    if (typeof id !== "string" || !uuidPattern.test(id.trim())) return { ok: false, message: "Select a valid task." };
    const { supabase } = await requireServerPermission("tasks:delete");
    const { data, error } = await supabase.from("tasks").delete().eq("id", id).select("id").maybeSingle();
    if (error) return actionFailure(error);
    if (!data) return { ok: false, message: "Task was not found or could not be deleted." };
    return { ok: true };
  } catch (error) {
    return actionFailure(error);
  }
}
