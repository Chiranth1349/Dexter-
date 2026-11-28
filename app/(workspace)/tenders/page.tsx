import { connection } from "next/server";
import { TenderList, type TenderRecord } from "@/components/tenders/tender-list";
import { canReadAllCustomers, hasPermission } from "@/lib/auth/permissions";
import { requireRouteAccess } from "@/lib/auth/server";

export const instant = false;

function missingTable(error: { code?: string } | null) {
  return ["PGRST200", "PGRST204", "PGRST205", "42703", "42P01"].includes(error?.code ?? "");
}

export default async function TendersPage() {
  await connection();
  const { supabase, roles, user } = await requireRouteAccess("/tenders");
  let tenders = supabase.from("tenders").select(
    "id,tender_number,title,description,issuing_organization,customer_id,project_id,submission_deadline,estimated_amount,quoted_amount,status,owner_id,created_at,updated_at,tender_documents(id,file_name,size_bytes)",
  ).order("submission_deadline");
  if (!roles.includes("Administrator")) tenders = tenders.eq("owner_id", user.id);
  let customerQuery = supabase.from("customers").select("id,name").order("name");
  if (!canReadAllCustomers(roles)) customerQuery = customerQuery.eq("created_by", user.id);
  const [result, customers, projects] = await Promise.all([
    tenders,
    customerQuery,
    supabase.from("projects").select("id,name,customer_id").order("name"),
  ]);
  return <TenderList
    tenders={(result.data ?? []) as TenderRecord[]}
    customers={customers.data ?? []}
    projects={projects.data ?? []}
    referenceTime={new Date().toISOString()}
    schemaUnavailable={missingTable(result.error)}
    loadError={Boolean((result.error && !missingTable(result.error)) || customers.error || projects.error)}
    permissions={{
      create: hasPermission(roles, "tenders:create"),
      update: hasPermission(roles, "tenders:update"),
      delete: hasPermission(roles, "tenders:delete"),
    }}
  />;
}
