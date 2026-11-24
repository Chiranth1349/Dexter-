"use server";

import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";

export type ExpenseInput = {
  project_id: string;
  description: string;
  amount: string | number;
  expense_date: string;
  category: string;
};
export type ExpenseActionResult = { ok: true } | { ok: false; message: string };

type NormalizedExpense = { project_id: string; description: string; amount: number; expense_date: string; category: string };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizeInput(input: ExpenseInput): NormalizedExpense | string {
  if (!input || typeof input !== "object") return "Enter valid expense details.";
  const fields = input as Partial<ExpenseInput>;
  const projectId = typeof fields.project_id === "string" ? fields.project_id.trim() : "";
  const description = typeof fields.description === "string" ? fields.description.trim() : "";
  const category = typeof fields.category === "string" ? fields.category.trim() : "";
  const expenseDate = typeof fields.expense_date === "string" ? fields.expense_date.trim() : "";
  const rawAmount = typeof fields.amount === "number" ? String(fields.amount) : typeof fields.amount === "string" ? fields.amount.trim() : "";
  const amount = rawAmount ? Number(rawAmount) : Number.NaN;
  if (!uuidPattern.test(projectId)) return "Select a valid project.";
  if (!description) return "Enter an expense description.";
  if (!Number.isFinite(amount) || amount <= 0) return "Enter an amount greater than zero.";
  if (!isValidDate(expenseDate)) return "Enter a valid expense date.";
  if (!category) return "Enter an expense category.";
  return { project_id: projectId, description, amount, expense_date: expenseDate, category };
}

function actionFailure(error: unknown, operation: "save" | "delete" = "save"): ExpenseActionResult {
  if (error instanceof AuthorizationError) return { ok: false, message: "You are not authorized to make this change." };
  if (operation === "delete" && typeof error === "object" && error !== null && "code" in error && error.code === "23503") {
    return { ok: false, message: "This expense is linked to other records and cannot be deleted." };
  }
  return { ok: false, message: operation === "delete" ? "The expense could not be deleted. Please try again." : "The expense could not be saved. Please try again." };
}

async function validateProject(projectId: string, supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>) {
  const { data, error } = await supabase.from("projects").select("id").eq("id", projectId).maybeSingle();
  return !error && data ? null : "The selected project is unavailable to your account.";
}

export async function createExpense(input: ExpenseInput): Promise<ExpenseActionResult> {
  try {
    const { user, supabase } = await requireServerPermission("expenses:create");
    const expense = normalizeInput(input);
    if (typeof expense === "string") return { ok: false, message: expense };
    const relationError = await validateProject(expense.project_id, supabase);
    if (relationError) return { ok: false, message: relationError };
    const { error } = await supabase.from("expenses").insert({ ...expense, recorded_by: user.id });
    return error ? actionFailure(error) : { ok: true };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function updateExpense(id: string, input: ExpenseInput): Promise<ExpenseActionResult> {
  try {
    if (typeof id !== "string" || !uuidPattern.test(id.trim())) return { ok: false, message: "Select a valid expense." };
    const { supabase } = await requireServerPermission("expenses:update");
    const expense = normalizeInput(input);
    if (typeof expense === "string") return { ok: false, message: expense };
    const relationError = await validateProject(expense.project_id, supabase);
    if (relationError) return { ok: false, message: relationError };
    const { data, error } = await supabase.from("expenses").update(expense).eq("id", id).select("id").maybeSingle();
    if (error) return actionFailure(error);
    return data ? { ok: true } : { ok: false, message: "Expense was not found or is no longer available to your account." };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function deleteExpense(id: string): Promise<ExpenseActionResult> {
  try {
    if (typeof id !== "string" || !uuidPattern.test(id.trim())) return { ok: false, message: "Select a valid expense." };
    const { supabase } = await requireServerPermission("expenses:delete");
    const { data, error } = await supabase.from("expenses").delete().eq("id", id).select("id").maybeSingle();
    if (error) return actionFailure(error, "delete");
    return data ? { ok: true } : { ok: false, message: "Expense was not found or could not be deleted." };
  } catch (error) {
    return actionFailure(error, "delete");
  }
}
