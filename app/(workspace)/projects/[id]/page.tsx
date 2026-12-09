import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Project360, type Project360Data } from "@/components/projects/project-360";
import { canAccessRoute, canReadAllCustomers, canReadAllProjects, hasPermission, isDeferredReleasePermission, isDeferredReleaseRoute, type AppPermission } from "@/lib/auth/permissions";
import { requireServerPermission } from "@/lib/auth/server";

export const instant = false;
// PostgreSQL accepts UUID values regardless of RFC version/variant bits. Some
// existing project records use deterministic UUIDs whose version nibble is 0,
// so validate the database representation rather than rejecting those IDs.
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const missingRelation = (error: unknown) => Boolean(error && typeof error === "object" && "code" in error && ["PGRST204", "PGRST205", "42P01", "42703"].includes(String(error.code)));

export default async function ProjectWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const { supabase, user, roles } = await requireServerPermission("projects:read");

  const canReadAll = canReadAllProjects(roles);
  const inventoryEnabled = !isDeferredReleaseRoute("/materials") && !isDeferredReleasePermission("materials:read");
  const canReadWarehouseBalances = roles.includes("Administrator") || roles.includes("Accounts / Finance");
  const checkInventoryMembership = inventoryEnabled && hasPermission(roles, "materials:read") && !canReadWarehouseBalances;
  const membership = !canReadAll || checkInventoryMembership
    ? await supabase.from("project_members").select("project_id").eq("project_id", id).eq("user_id", user.id).maybeSingle()
    : null;
  if (!canReadAll) {
    if (membership?.error) return <ProjectUnavailable />;
    if (!membership?.data) redirect("/access-denied?reason=unauthorized");
  }

  const projectResult = await supabase.from("projects").select("id,project_code,name,customer_id,description,status,start_date,end_date,estimated_cost,created_at").eq("id", id).maybeSingle();
  if (projectResult.error) return <ProjectUnavailable />;
  if (!projectResult.data) notFound();
  const project = projectResult.data;

  const enabled = (route: string, permission: AppPermission) =>
    !isDeferredReleaseRoute(route) && !isDeferredReleasePermission(permission);
  const releases = {
    sales: enabled("/sales-opportunities", "sales_opportunities:read"),
    quotations: enabled("/sales-quotations", "quotations:read"),
    tenders: enabled("/tenders", "tenders:read"),
    materials: inventoryEnabled,
  };
  const canReadCustomer = hasPermission(roles, "customers:read");
  const canReadMembers = hasPermission(roles, "project_members:read");
  const canReadTasks = hasPermission(roles, "tasks:read");
  const canReadVisits = hasPermission(roles, "site_visits:read");
  const canReadExpenses = hasPermission(roles, "expenses:read");
  const canReadSales = releases.sales && hasPermission(roles, "sales_opportunities:read");
  const canReadQuotations = releases.quotations && hasPermission(roles, "quotations:read");
  const canReadTenders = releases.tenders && hasPermission(roles, "tenders:read");
  const canReadMaterials = inventoryEnabled && hasPermission(roles, "materials:read") &&
    (canReadWarehouseBalances || Boolean(membership?.data));
  const administrator = roles.includes("Administrator");
  const skipped = { data: [], error: null };

  let customerQuery = canReadCustomer && project.customer_id
    ? supabase.from("customers").select("id,name,company_name,contact_person,email,phone").eq("id", project.customer_id)
    : null;
  if (customerQuery && !canReadAllCustomers(roles)) customerQuery = customerQuery.eq("created_by", user.id);

  let salesQuery = canReadSales
    ? supabase.from("sales_opportunities").select("id,opportunity_number,title,stage,estimated_value,probability,expected_close_date,owner_id,archived_at").eq("project_id", id).order("created_at", { ascending: false })
    : null;
  let quotationsQuery = canReadQuotations
    ? supabase.from("quotations").select("id,quotation_number,title,status,valid_until,grand_total").eq("project_id", id).order("created_at", { ascending: false })
    : null;
  let tenderQuery = canReadTenders
    ? supabase.from("tenders").select("id,tender_number,title,status,submission_deadline,estimated_amount,quoted_amount,customer_id").eq("project_id", id).order("submission_deadline")
    : null;
  if (!administrator) {
    if (salesQuery) salesQuery = salesQuery.eq("owner_id", user.id);
    if (quotationsQuery) quotationsQuery = quotationsQuery.eq("owner_id", user.id);
    if (tenderQuery) tenderQuery = tenderQuery.eq("owner_id", user.id);
  }

  const [customerResult, membersResult, tasksResult, visitsResult, expensesResult, salesResult, quotationsResult, tendersResult, movementsResult, requestsResult, allocationsResult] = await Promise.all([
    customerQuery?.maybeSingle() ?? { data: null, error: null },
    canReadMembers ? supabase.from("project_members").select("user_id").eq("project_id", id) : skipped,
    canReadTasks ? supabase.from("tasks").select("id,title,status,due_date,assigned_to,created_at").eq("project_id", id).order("due_date", { ascending: true, nullsFirst: false }) : Promise.resolve({ data: [], error: null }),
    canReadVisits ? supabase.from("site_visits").select("id,visited_by,visit_date,observations,work_completed,issues").eq("project_id", id).order("visit_date", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    canReadExpenses ? supabase.from("expenses").select("id,description,amount,expense_date,category,recorded_by").eq("project_id", id).order("expense_date", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    salesQuery ?? skipped,
    quotationsQuery ?? skipped,
    tenderQuery ?? skipped,
    canReadMaterials ? supabase.from("stock_transactions").select("id,material_id,movement_type,quantity_delta,unit_cost,notes,occurred_at").eq("project_id", id).order("occurred_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    canReadMaterials ? supabase.from("material_requests").select("id,status,required_by,purpose,created_at,material_request_items(id,material_id,quantity_requested,quantity_approved)").eq("project_id", id).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    canReadMaterials ? supabase.from("inventory_project_allocation").select("issue_transaction_id,material_id,issued,consumed,returned,remaining").eq("project_id", id) : Promise.resolve({ data: [], error: null }),
  ]);

  const memberIds = Array.from(new Set([
    ...(membersResult.data ?? []).map((row) => row.user_id),
    ...(tasksResult.data ?? []).map((row) => row.assigned_to),
    ...(visitsResult.data ?? []).map((row) => row.visited_by),
    ...(expensesResult.data ?? []).map((row) => row.recorded_by),
    ...(salesResult.data ?? []).map((row) => row.owner_id),
  ].filter((value): value is string => Boolean(value))));
  const profilesResult = memberIds.length ? await supabase.from("profiles").select("id,full_name,email").in("id", memberIds) : { data: [], error: null };
  const profileNames = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile.full_name?.trim() || profile.email || "Team member"]));

  const requestItems = (requestsResult.data ?? []).flatMap((request) => (request.material_request_items ?? []).map((item) => ({ ...item, request })));
  const materialIds = Array.from(new Set([...(movementsResult.data ?? []).map((row) => row.material_id), ...requestItems.map((row) => row.material_id), ...(allocationsResult.data ?? []).map((row) => row.material_id)].filter((value): value is string => Boolean(value))));
  const [materialsResult, balancesResult] = canReadMaterials && materialIds.length ? await Promise.all([
    supabase.from("materials").select("id,material_code,name,unit,low_stock_threshold").in("id", materialIds),
    canReadWarehouseBalances ? supabase.from("inventory_material_summary").select("material_id,available_quantity").in("material_id", materialIds) : Promise.resolve({ data: [], error: null }),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  const balances = new Map<string, number>();
  for (const row of balancesResult.data ?? []) balances.set(row.material_id, Number(row.available_quantity));
  const materials = (materialsResult.data ?? []).map((material) => ({ ...material, available_quantity: balances.get(material.id) ?? 0 }));
  const availability = (error: unknown): "migration" | "error" | null => error ? (missingRelation(error) ? "migration" : "error") : null;
  const materialNames = new Map(materials.map((material) => [material.id, material]));

  const data: Project360Data = {
    project,
    customer: customerResult.data,
    members: (membersResult.data ?? []).map((row) => ({ id: row.user_id, name: profileNames.get(row.user_id) ?? "Team member" })),
    tasks: (tasksResult.data ?? []).map((row) => ({ ...row, assigned_to_name: row.assigned_to ? profileNames.get(row.assigned_to) ?? null : null })),
    visits: (visitsResult.data ?? []).map((row) => ({ ...row, visited_by_name: row.visited_by ? profileNames.get(row.visited_by) ?? null : null })),
    expenses: (expensesResult.data ?? []).map((row) => ({ ...row, recorded_by_name: row.recorded_by ? profileNames.get(row.recorded_by) ?? null : null })),
    opportunities: salesResult.data ?? [],
    quotations: quotationsResult.data ?? [],
    releases,
    tenders: tendersResult.data ?? [],
    movements: (movementsResult.data ?? []).map((row) => ({ id: row.id, movement_type: row.movement_type, quantity: row.quantity_delta, unit_cost: row.unit_cost, notes: row.notes, occurred_at: row.occurred_at, material: materialNames.get(row.material_id) ?? null })),
    materialRequests: requestItems.map((row) => ({ id: row.id, requested_quantity: row.quantity_requested, approved_quantity: row.quantity_approved, status: row.request.status, needed_by: row.request.required_by, notes: row.request.purpose, created_at: row.request.created_at, material: materialNames.get(row.material_id) ?? null })),
    materialAllocations: (allocationsResult.data ?? []).map(row => ({ ...row, material: materialNames.get(row.material_id) ?? null })),
    lowStockMaterials: canReadWarehouseBalances && !balancesResult.error ? materials.filter(material => balances.has(material.id) && material.available_quantity <= Number(material.low_stock_threshold)) : [],
    access: { customer: canReadCustomer, members: canReadMembers, quotations: canReadQuotations, balances: canReadWarehouseBalances, tasks: canReadTasks, visits: canReadVisits, expenses: canReadExpenses, sales: canReadSales, tenders: canReadTenders, materials: canReadMaterials },
    errors: {
      tasks: Boolean(tasksResult.error),
      visits: Boolean(visitsResult.error),
      expenses: Boolean(expensesResult.error),
      members: Boolean(membersResult.error),
      core: Boolean(customerResult.error || membersResult.error || tasksResult.error || visitsResult.error || expensesResult.error || profilesResult.error),
      customer: Boolean(customerResult.error),
      quotations: availability(quotationsResult.error),
      sales: salesResult.error ? (missingRelation(salesResult.error) ? "migration" : "error") : null,
      tenders: tendersResult.error ? (missingRelation(tendersResult.error) ? "migration" : "error") : null,
      materials: availability(movementsResult.error),
      inventoryMembership: Boolean(checkInventoryMembership && membership?.error),
      materialAllocations: availability(allocationsResult.error),
      materialLookup: availability(materialsResult.error),
      balances: availability(balancesResult.error),
      materialRequests: requestsResult.error ? (missingRelation(requestsResult.error) ? "migration" : "error") : null,
    },
    canOpenFinance: canAccessRoute(roles, "/finance"),
    referenceDate: new Date().toISOString(),
  };

  return <Project360 data={data} />;
}
function ProjectUnavailable() {
  return <div className="app-page"><p role="alert" className="app-feedback app-feedback-error">Project data could not be loaded. Refresh the page to try again.</p></div>;
}
