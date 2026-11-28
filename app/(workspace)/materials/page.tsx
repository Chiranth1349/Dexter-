import { connection } from "next/server";
import { MaterialInventory } from "@/components/materials/material-inventory";
import { hasPermission, type AppPermission } from "@/lib/auth/permissions";
import { requireRouteAccess } from "@/lib/auth/server";
import { catalogue, workflows } from "@/lib/inventory/workflows";
import { balancePage, balancePageSize, parseBalanceCursor, readAllInventoryRows } from "@/lib/inventory/pagination";

export const instant = false;
const skipped = { data: [], error: null };

export default async function MaterialsPage({ searchParams }: { searchParams: Promise<{ after?: string | string[] }> }) {
  await connection();
  const { supabase, roles, user } = await requireRouteAccess("/materials");
  const finance = roles.includes("Administrator") || roles.includes("Accounts / Finance");
  const memberScope = !roles.includes("Administrator");
  const requestWrite = hasPermission(roles, "inventory:request");
  const cursor = parseBalanceCursor((await searchParams).after);
  let balanceQuery = supabase.from("inventory_warehouse_balance").select("warehouse_id,material_id,on_hand", { count: "exact" })
    .order("warehouse_id").order("material_id").limit(balancePageSize + 1);
  if (cursor) {
    balanceQuery = balanceQuery.or(`warehouse_id.gt.${cursor.warehouse},and(warehouse_id.eq.${cursor.warehouse},material_id.gt.${cursor.material})`);
  }
  const [materials, warehouses, suppliers, purchase, requests, transfers, returns, allocations, balances, ledger, usage, members, profiles, totals] = await Promise.all([
    readAllInventoryRows((from, to) => supabase.from("materials").select("id,material_code,name,description,category,unit,low_stock_threshold,default_unit_cost,is_active", { count: "exact" }).order("name").order("id").range(from, to)),
    readAllInventoryRows((from, to) => supabase.from("warehouses").select("id,warehouse_code,name,location,manager_id,is_active", { count: "exact" }).order("name").order("id").range(from, to)),
    finance ? readAllInventoryRows((from, to) => supabase.from("suppliers").select("id,supplier_code,name,contact_person,email,phone,address,tax_identifier,notes,is_active", { count: "exact" }).order("name").order("id").range(from, to)) : skipped,
    finance ? supabase.from("purchase_orders").select("id,purchase_order_number,supplier_id,warehouse_id,status,subtotal,purchase_order_items(id,material_id,quantity_ordered,quantity_received,unit_cost)").order("created_at", { ascending: false }).limit(100) : skipped,
    supabase.from("material_requests").select("id,request_number,project_id,status,required_by,purpose,material_request_items(id,material_id,quantity_requested,quantity_approved,quantity_issued,approval_status)").order("created_at", { ascending: false }).limit(100),
    finance ? supabase.from("stock_transfers").select("id,transfer_number,source_warehouse_id,destination_warehouse_id,status,stock_transfer_items(id,material_id,quantity)").order("created_at", { ascending: false }).limit(100) : skipped,
    supabase.from("inventory_return_requests").select("id,issue_transaction_id,quantity,return_transaction_id,requested_by").order("created_at", { ascending: false }).limit(100),
    supabase.from("inventory_project_allocation").select("issue_transaction_id,project_id,warehouse_id,material_id,issued,consumed,returned,remaining").order("issue_transaction_id").limit(250),
    finance ? balanceQuery : { ...skipped, count: null },
    supabase.from("stock_transactions").select("id,warehouse_id,material_id,project_id,movement_type,quantity_delta,unit_cost,occurred_at,notes").order("occurred_at", { ascending: false }).limit(250),
    supabase.from("project_material_usage").select("id,project_id,material_id,quantity_consumed,usage_date,notes").order("usage_date", { ascending: false }).limit(250),
    requestWrite && memberScope ? readAllInventoryRows((from, to) => supabase.from("project_members").select("project_id", { count: "exact" }).eq("user_id", user.id).order("project_id").range(from, to)) : skipped,
    finance ? readAllInventoryRows((from, to) => supabase.from("profiles").select("id,full_name", { count: "exact" }).eq("is_active", true).order("full_name").order("id").range(from, to)) : skipped,
    finance ? readAllInventoryRows((from, to) => supabase.from("inventory_material_summary").select("material_id,available_quantity", { count: "exact" }).order("material_id").range(from, to)) : skipped,
  ]);
  const projectIds = [...new Set((members.data ?? []).map(row => row.project_id))];
  const projectQuery = () => supabase.from("projects").select("id,name", { count: "exact" }).order("name").order("id");
  const projects = !requestWrite || members.error ? skipped : !memberScope
    ? await readAllInventoryRows((from, to) => projectQuery().range(from, to))
    : await readProjectBatches();
  async function readProjectBatches() {
    const data = [];
    for (let index = 0; index < projectIds.length; index += 100) {
      const ids = projectIds.slice(index, index + 100);
      const result = await readAllInventoryRows((from, to) => projectQuery().in("id", ids).range(from, to));
      if (result.error) return { data: null, error: result.error };
      data.push(...(result.data ?? []));
    }
    return { data: data.sort((left, right) => left.name.localeCompare(right.name)), error: null };
  }
  const page = balancePage(balances.data ?? [], balances.count);
  const sources = { materials, warehouses, suppliers, purchase, requests, transfers, returns, allocations, balances: { ...balances, data: page.rows }, ledger, usage, profiles, projects, totals };
  const errors = Object.entries(sources).filter(([, result]) => result.error).map(([key]) => key);
  const schemaErrors = Object.entries(sources).filter(([, result]) =>
    ["PGRST200", "PGRST204", "PGRST205", "42703", "42P01"].includes(result.error?.code ?? ""),
  ).map(([key]) => key);
  if (members.error) errors.push("projects");
  if (process.env.NODE_ENV === "development") {
    const relations = {
      materials: "materials", warehouses: "warehouses", suppliers: "suppliers",
      purchase: "purchase_orders / purchase_order_items",
      requests: "material_requests / material_request_items",
      transfers: "stock_transfers / stock_transfer_items",
      returns: "inventory_return_requests", allocations: "inventory_project_allocation",
      balances: "inventory_warehouse_balance", ledger: "stock_transactions",
      usage: "project_material_usage", profiles: "profiles", projects: "projects",
      totals: "inventory_material_summary",
    } satisfies Record<keyof typeof sources, string>;
    const logFailure = (source: string, code: string) => {
      const classification =
        ["PGRST205", "42P01"].includes(code) ? "relation unavailable" :
        ["PGRST200", "42703", "PGRST204"].includes(code) ? "schema contract mismatch" :
        ["42501", "PGRST301", "PGRST302"].includes(code) ? "access denied" :
        "query failed";
      console.warn(`[inventory] ${source}: ${classification} (${code || "no error code"})`);
    };
    for (const key of Object.keys(sources) as (keyof typeof sources)[]) {
      const error = sources[key].error;
      if (error) logFailure(relations[key], error.code);
    }
    if (members.error) logFailure("project_members", members.error.code);
  }
  const data = Object.fromEntries(Object.entries(sources).map(([key, result]) => [key, result.data ?? []]));
  const appPermissions: AppPermission[] = [
    ...Object.values(catalogue).map(spec => spec.permission),
    "materials:update",
    ...Object.values(workflows).map(spec => spec.permission),
  ];

  return <MaterialInventory
    data={data}
    errors={errors}
    schemaErrors={schemaErrors}
    permissions={appPermissions.filter(permission => hasPermission(roles, permission))}
    actorId={user.id}
    finance={finance}
    balanceNext={balances.error ? null : page.next}
    balanceHasCursor={Boolean(cursor)}
  />;
}
