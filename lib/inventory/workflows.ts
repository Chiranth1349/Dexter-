import type { AppPermission } from "@/lib/auth/permissions";

export const inventoryUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type InventoryOption = { id: string; label: string };
export type InventoryOptions = Record<string, InventoryOption[]>;
export type InventoryField = {
  name: string;
  label: string;
  kind: "id" | "text" | "date" | "quantity" | "delta" | "cost" | "threshold" | "active";
  source?: string;
  optional?: boolean;
};
const id = (name: string, label: string, source: string, optional = false): InventoryField =>
  ({ name, label, kind: "id", source, optional });
const text = (name: string, label: string, optional = false): InventoryField =>
  ({ name, label, kind: "text", optional });
const amount = (name: string, label: string, kind: "quantity" | "delta" | "cost" | "threshold", optional = false): InventoryField =>
  ({ name, label, kind, optional });
const notes = text("p_notes", "Notes", true);
const warehouse = id("p_warehouse", "Warehouse", "warehouses");
const material = id("p_material", "Material", "materials");
const project = id("p_project", "Project", "projects");
const issue = id("p_issue", "Original issue", "allocations");
const quantity = amount("p_quantity", "Quantity", "quantity");
const requestItem = id("p_item", "Request line", "requestItems");
const returnRequest = id("p_request", "Pending return", "returns");
const active: InventoryField = { name: "is_active", label: "Status", kind: "active" };

export const catalogue = {
  materials: {
    title: "Materials", permission: "materials:create", code: "material_code",
    fields: [text("material_code", "Code"), text("name", "Name"), text("description", "Description", true),
      text("category", "Category"), text("unit", "Unit"), amount("low_stock_threshold", "Low-stock threshold", "threshold"),
      amount("default_unit_cost", "Default unit cost", "cost"), active],
  },
  warehouses: {
    title: "Warehouses", permission: "inventory:warehouse", code: "warehouse_code",
    fields: [text("warehouse_code", "Code"), text("name", "Name"), text("location", "Location", true),
      id("manager_id", "Manager", "profiles", true), active],
  },
  suppliers: {
    title: "Suppliers", permission: "inventory:supplier", code: "supplier_code",
    fields: [text("supplier_code", "Code"), text("name", "Name"), text("contact_person", "Contact", true),
      text("email", "Email", true), text("phone", "Phone", true), text("address", "Address", true),
      text("tax_identifier", "Tax identifier", true), text("notes", "Notes", true), active],
  },
} satisfies Record<string, { title: string; permission: AppPermission; code: string; fields: InventoryField[] }>;

export const workflows = {
  purchase: { label: "Create purchase order", permission: "inventory:purchase", fields: [id("p_supplier", "Supplier", "suppliers"), warehouse, notes], lines: "priced" },
  approve_purchase: { label: "Approve purchase order", permission: "inventory:purchase", fields: [id("p_order", "Draft order", "draftOrders")] },
  receive: { label: "Receive purchase line", permission: "inventory:purchase", fields: [id("p_item", "Outstanding order line", "purchaseItems"), quantity, amount("p_cost", "Receipt unit cost (optional override)", "cost", true)] },
  request: { label: "Request project materials", permission: "inventory:request", fields: [project, { name: "p_required_by", label: "Required by", kind: "date", optional: true }, text("p_purpose", "Purpose", true)], lines: "quantity" },
  approve_request: { label: "Approve request line", permission: "inventory:review", fields: [id("p_item", "Pending request line", "pendingItems"), quantity, notes] },
  reject_request: { label: "Reject request line", permission: "inventory:review", fields: [id("p_item", "Pending request line", "pendingItems"), text("p_notes", "Rejection reason")] },
  issue: { label: "Issue approved materials", permission: "inventory:issue", fields: [requestItem, warehouse, quantity] },
  transfer: { label: "Create stock transfer", permission: "inventory:transfer", fields: [id("p_source", "Source warehouse", "warehouses"), id("p_destination", "Destination warehouse", "warehouses"), notes], lines: "quantity" },
  complete_transfer: { label: "Complete stock transfer", permission: "inventory:transfer", fields: [id("p_transfer", "Draft transfer", "draftTransfers")] },
  consume: { label: "Record project consumption", permission: "inventory:consume", fields: [issue, quantity, notes] },
  request_return: { label: "Request return to warehouse", permission: "inventory:return_request", fields: [issue, quantity, notes] },
  confirm_return: { label: "Confirm physical return", permission: "inventory:return_confirm", fields: [returnRequest] },
  cancel_return: { label: "Cancel pending return", permission: "inventory:return_cancel", fields: [returnRequest] },
  opening: { label: "Post opening stock", permission: "inventory:adjust", fields: [warehouse, material, quantity, amount("p_cost", "Opening unit cost", "cost"), notes] },
  adjust: { label: "Post stock adjustment", permission: "inventory:adjust", fields: [warehouse, material, amount("p_delta", "Signed quantity change", "delta"), amount("p_cost", "Positive adjustment unit cost", "cost", true), text("p_notes", "Adjustment reason")] },
} satisfies Record<string, { label: string; permission: AppPermission; fields: InventoryField[]; lines?: "priced" | "quantity" }>;

export type Workflow = keyof typeof workflows;
export type Catalogue = keyof typeof catalogue;
export type InventoryLine = { material_id: string; quantity: string; unit_cost: string };
export type InventoryInput = Record<string, string>;
export type InventoryResult = { ok: true } | { ok: false; message: string; rejected?: true };

export function inventoryFields(fields: InventoryField[], input: InventoryInput) {
  const data: Record<string, string | number | boolean | null> = {};
  for (const field of fields) {
    const value = typeof input?.[field.name] === "string" ? input[field.name].trim() : "";
    if (field.optional && !value) { data[field.name] = null; continue; }
    if (!value || value.length > 2000) throw new Error(`Check ${field.label.toLowerCase()}.`);
    if (field.kind === "id" && !inventoryUuid.test(value)) throw new Error(`Select ${field.label.toLowerCase()}.`);
    if (field.kind === "date") {
      const date = new Date(value);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) ||
          date.toISOString().slice(0, 10) !== value) throw new Error("Enter a valid date.");
    }
    if (field.kind === "active") {
      if (value !== "true" && value !== "false") throw new Error("Select a status.");
      data[field.name] = value === "true";
    } else if (["quantity", "delta", "cost", "threshold"].includes(field.kind)) {
      const cost = field.kind === "cost";
      const pattern = cost ? /^\d+(\.\d{1,2})?$/ : /^-?\d+(\.\d{1,3})?$/;
      const number = Number(value);
      if (!pattern.test(value) || Math.abs(number) >= (cost ? 1e12 : 1e11) ||
          (field.kind === "quantity" && number <= 0) || (field.kind === "delta" && number === 0) ||
          (field.kind === "threshold" && number < 0)) {
        throw new Error(`Enter a valid ${field.label.toLowerCase()}.`);
      }
      data[field.name] = number;
    } else {
      data[field.name] = value;
    }
  }
  return data;
}

export function inventoryLines(lines: InventoryLine[], priced: boolean) {
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 50) throw new Error("Add 1 to 50 material lines.");
  const seen = new Set<string>();
  return lines.map(line => {
    const data = inventoryFields([
      id("material_id", "Material", "materials"), amount("quantity", "Quantity", "quantity"),
      ...(priced ? [amount("unit_cost", "Unit cost", "cost")] : []),
    ], line);
    const key = String(data.material_id).toLowerCase();
    if (seen.has(key)) throw new Error("Add each material only once.");
    seen.add(key);
    return data;
  });
}
