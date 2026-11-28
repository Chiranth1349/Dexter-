import { connection } from "next/server";
import { QuotationList, type QuotationRecord } from "@/components/sales/quotation-list";
import { canReadAllCustomers, hasPermission, isDeferredReleasePermission, isDeferredReleaseRoute } from "@/lib/auth/permissions";
import { requireRouteAccess } from "@/lib/auth/server";

export const instant = false;

function missingSchema(error: unknown) {
  return Boolean(error && typeof error === "object" && "code" in error &&
    ["PGRST200", "PGRST204", "PGRST205", "42703", "42P01"].includes(String(error.code)));
}

export default async function SalesQuotationsPage() {
  await connection();
  const { supabase, user, roles } = await requireRouteAccess("/sales-quotations");
  const canReadSales = !isDeferredReleaseRoute("/sales-opportunities") &&
    !isDeferredReleasePermission("sales_opportunities:read") && hasPermission(roles, "sales_opportunities:read");
  let opportunityQuery = canReadSales ? supabase.from("sales_opportunities").select("id,opportunity_number,customer_id,project_id,title,description,stage,estimated_value,probability,expected_close_date,owner_id,created_by,archived_at,created_at,updated_at").order("created_at", { ascending: false }) : null;
  if (opportunityQuery && !roles.includes("Administrator")) opportunityQuery = opportunityQuery.eq("owner_id", user.id);
  let customerQuery = supabase.from("customers").select("id,name").order("name");
  if (!canReadAllCustomers(roles)) customerQuery = customerQuery.eq("created_by", user.id);
  let quotationQuery = supabase.from("quotations").select("id,quotation_number,opportunity_id,customer_id,project_id,title,issue_date,valid_until,status,subtotal,tax_rate,tax_amount,grand_total,notes,owner_id,revision,quotation_line_items(id,description,quantity,unit_price,line_total,sort_order)").order("created_at", { ascending: false });
  if (!roles.includes("Administrator")) quotationQuery = quotationQuery.eq("owner_id", user.id);
  const [opportunities, quotations, customers, projects] = await Promise.all([
    opportunityQuery ?? { data: [], error: null },
    quotationQuery,
    customerQuery,
    supabase.from("projects").select("id,name,customer_id").order("name"),
  ]);
  const quotationPermissions = { create: hasPermission(roles, "quotations:create"), update: hasPermission(roles, "quotations:update"), delete: hasPermission(roles, "quotations:delete") };
  const opportunityRows = (opportunities.data ?? []);
  return <QuotationList quotations={(quotations.data ?? []).map((row) => ({ ...row, line_items: [...(row.quotation_line_items ?? [])].sort((a, b) => a.sort_order - b.sort_order) })) as QuotationRecord[]} customers={customers.data ?? []} projects={projects.data ?? []} opportunities={opportunityRows.map((row) => ({ id: row.id, name: `${row.opportunity_number} — ${row.title}`, customer_id: row.customer_id, project_id: row.project_id, archived_at: row.archived_at }))} permissions={quotationPermissions} schemaUnavailable={missingSchema(quotations.error)} loadError={Boolean((quotations.error && !missingSchema(quotations.error)) || customers.error || projects.error)} />;
}
