import { connection } from "next/server";
import { OpportunityList, type OpportunityRecord } from "@/components/sales/opportunity-list";
import { canReadAllCustomers, hasPermission } from "@/lib/auth/permissions";
import { requireRouteAccess } from "@/lib/auth/server";

export const instant = false;

function missingSchema(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error && (error.code === "PGRST205" || error.code === "42P01"));
}

export default async function SalesOpportunitiesPage() {
  await connection();
  const { supabase, user, roles } = await requireRouteAccess("/sales-opportunities");
  let opportunityQuery = supabase.from("sales_opportunities").select("id,opportunity_number,customer_id,project_id,title,description,stage,estimated_value,probability,expected_close_date,owner_id,created_by,archived_at,created_at,updated_at").order("created_at", { ascending: false });
  if (!roles.includes("Administrator")) opportunityQuery = opportunityQuery.eq("owner_id", user.id);
  let customerQuery = supabase.from("customers").select("id,name").order("name");
  if (!canReadAllCustomers(roles)) customerQuery = customerQuery.eq("created_by", user.id);
  const [opportunities, customers, projects, owners] = await Promise.all([
    opportunityQuery,
    customerQuery,
    supabase.from("projects").select("id,name,customer_id").order("name"),
    roles.includes("Administrator") ? supabase.from("profiles").select("id,full_name,email").order("full_name") : Promise.resolve({ data: [{ id: user.id, full_name: null, email: user.email ?? null }], error: null }),
  ]);
  const opportunityPermissions = { create: hasPermission(roles, "sales_opportunities:create"), update: hasPermission(roles, "sales_opportunities:update"), delete: hasPermission(roles, "sales_opportunities:delete") };
  const opportunityRows = (opportunities.data ?? []) as OpportunityRecord[];
  return <div className="space-y-10"><OpportunityList opportunities={opportunityRows} customers={customers.data ?? []} projects={projects.data ?? []} owners={owners.data ?? []} permissions={opportunityPermissions} canFilterOwners={roles.includes("Administrator")} schemaUnavailable={missingSchema(opportunities.error)} loadError={Boolean(opportunities.error && !missingSchema(opportunities.error))} relatedDataError={Boolean(customers.error || projects.error || owners.error)} /></div>;
}
