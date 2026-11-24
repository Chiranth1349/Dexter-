"use server";

import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";

export type CustomerInput = {
  name: string;
  company_name: string;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
};

export type CustomerActionResult = { ok: true } | { ok: false; message: string };

function normalizeInput(input: CustomerInput): CustomerInput | string {
  if (!input || typeof input !== "object") return "Enter valid customer details.";

  const normalized = {
    name: typeof input.name === "string" ? input.name.trim() : "",
    company_name: typeof input.company_name === "string" ? input.company_name.trim() : "",
    contact_person: typeof input.contact_person === "string" ? input.contact_person.trim() : "",
    email: typeof input.email === "string" ? input.email.trim() : "",
    phone: typeof input.phone === "string" ? input.phone.trim() : "",
    address: typeof input.address === "string" ? input.address.trim() : "",
  };

  if (!normalized.name) return "Enter a customer name.";
  if (normalized.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized.email)) {
    return "Enter a valid email address or leave the email blank.";
  }

  return normalized;
}

function actionFailure(error: unknown, operation: "save" | "delete" = "save"): CustomerActionResult {
  if (error instanceof AuthorizationError) {
    return { ok: false, message: "You are not authorized to make this change." };
  }
  if (operation === "delete" && typeof error === "object" && error !== null && "code" in error && error.code === "23503") {
    return { ok: false, message: "This customer is linked to other records and cannot be deleted yet." };
  }
  return { ok: false, message: operation === "delete" ? "The customer could not be deleted. Please try again." : "The customer could not be saved. Please try again." };
}

export async function createCustomer(input: CustomerInput): Promise<CustomerActionResult> {
  try {
    const { user, supabase } = await requireServerPermission("customers:create");
    const normalized = normalizeInput(input);
    if (typeof normalized === "string") return { ok: false, message: normalized };

    const { error } = await supabase.from("customers").insert({
      ...normalized,
      created_by: user.id,
    });
    if (error) return actionFailure(error);
    return { ok: true };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function updateCustomer(id: string, input: CustomerInput): Promise<CustomerActionResult> {
  try {
    if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Select a valid customer." };
    const { supabase } = await requireServerPermission("customers:update");
    const normalized = normalizeInput(input);
    if (typeof normalized === "string") return { ok: false, message: normalized };

    const { data, error } = await supabase
      .from("customers")
      .update(normalized)
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) return actionFailure(error);
    if (!data) return { ok: false, message: "Customer was not found or is no longer available to your account." };
    return { ok: true };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function deleteCustomer(id: string): Promise<CustomerActionResult> {
  try {
    if (typeof id !== "string" || !id.trim()) return { ok: false, message: "Select a valid customer." };
    const { supabase } = await requireServerPermission("customers:delete");
    const { data, error } = await supabase
      .from("customers")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) return actionFailure(error, "delete");
    if (!data) return { ok: false, message: "Customer was not found or could not be deleted." };
    return { ok: true };
  } catch (error) {
    return actionFailure(error, "delete");
  }
}
