"use server";

import { AuthorizationError, requireServerPermission } from "@/lib/auth/server";
import {
  catalogue, inventoryFields, inventoryLines, inventoryUuid, workflows,
  type Catalogue, type InventoryInput, type InventoryLine, type InventoryResult, type Workflow,
} from "@/lib/inventory/workflows";

function failure(error: unknown): InventoryResult {
  if (error instanceof AuthorizationError) return { ok: false, message: "You are not authorized to make this change." };
  const code = error && typeof error === "object" && "code" in error ? error.code : null;
  if (["PGRST205", "PGRST202", "42P01", "42883"].some(item => item === code)) {
    return { ok: false, message: "Inventory requires the approved ledger migration." };
  }
  if (code === "23505") return { ok: false, message: "A record with this value already exists." };
  if (code === "PT409") return { ok: false, message: "This request was already used for different input. Reload and try again." };
  if (code === "P0001" && error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return { ok: false, message: error.message };
  }
  return { ok: false, message: "The inventory change could not be saved." };
}

export async function saveInventoryCatalogue(table: Catalogue, id: string | null, input: InventoryInput): Promise<InventoryResult> {
  try {
    if (!Object.hasOwn(catalogue, table) || (id !== null && !inventoryUuid.test(id))) {
      return { ok: false, message: "Select a valid catalogue record." };
    }
    const spec = catalogue[table];
    const { supabase } = await requireServerPermission(table === "materials" && id ? "materials:update" : spec.permission);
    let data;
    try {
      data = inventoryFields(spec.fields.filter(field => !id || field.name !== spec.code), input);
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Check the catalogue fields." };
    }
    if (id) {
      const { data: updated, error } = await supabase.from(table).update(data).eq("id", id).select("id").maybeSingle();
      if (error) return failure(error);
      return updated ? { ok: true } : { ok: false, message: "This catalogue record is unavailable." };
    }
    data[spec.code] = String(data[spec.code]).toUpperCase();
    const { error } = await supabase.from(table).insert(data);
    return error ? failure(error) : { ok: true };
  } catch (error) {
    return failure(error);
  }
}

export async function runInventoryWorkflow(
  operation: Workflow, requestId: string, input: InventoryInput, lines: InventoryLine[], expectedActor: string,
): Promise<InventoryResult> {
  try {
    if (!Object.hasOwn(workflows, operation) || !inventoryUuid.test(requestId)) {
      return { ok: false, rejected: true, message: "Select a valid inventory operation." };
    }
    const spec = workflows[operation];
    const { supabase, user } = await requireServerPermission(spec.permission);
    if (user.id !== expectedActor) return { ok: false, rejected: true, message: "Your signed-in account changed." };
    let payload;
    try {
      const fields = inventoryFields(spec.fields, input);
      if (operation === "adjust" && Number(fields.p_delta) > 0 && fields.p_cost === null) {
        throw new Error("Enter a unit cost for a positive adjustment.");
      }
      if (operation === "adjust" && Number(fields.p_delta) < 0 && fields.p_cost !== null) {
        throw new Error("Negative adjustments use the current stock valuation. Leave unit cost empty.");
      }
      if (operation === "transfer" && String(fields.p_source).toLowerCase() === String(fields.p_destination).toLowerCase()) {
        throw new Error("Select two different warehouses.");
      }
      payload = "lines" in spec ? { ...fields, p_items: inventoryLines(lines, spec.lines === "priced") } : fields;
    } catch (error) {
      return { ok: false, rejected: true, message: error instanceof Error ? error.message : "Check the inventory fields." };
    }
    const { error } = await supabase.rpc("execute_inventory_workflow", {
      p_operation: operation, p_request_id: requestId, p_payload: payload,
    });
    if (!error) return { ok: true };
    const result = failure(error);
    const rejected = /^(22|23|42)/.test(error.code) || ["P0001", "PGRST202"].includes(error.code);
    return result.ok || !rejected ? result : { ...result, rejected: true };
  } catch (error) {
    const result = failure(error);
    return !result.ok && error instanceof AuthorizationError ? { ...result, rejected: true } : result;
  }
}
