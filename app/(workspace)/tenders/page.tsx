import { connection } from "next/server";
import { TenderList, type TenderRecord } from "@/components/tenders/tender-list";
import { hasPermission } from "@/lib/auth/permissions";
import { requireRouteAccess } from "@/lib/auth/server";
export const instant = false;
const absent = (error: unknown) => Boolean(error && typeof error === "object" && "code" in error && (error.code === "PGRST205" || error.code === "42P01"));
export default async function TendersPage() { await connection(); const { supabase, roles } = await requireRouteAccess("/tenders"); const [result, customers] = await Promise.all([supabase.from("tenders").select("id,tender_number,title,description,issuing_organization,customer_id,submission_deadline,estimated_amount,quoted_amount,status,owner_id,created_at,updated_at").order("submission_deadline"), supabase.from("customers").select("id,name").order("name")]); return <TenderList tenders={(result.data ?? []) as TenderRecord[]} customers={customers.data ?? []} referenceTime={new Date().toISOString()} schemaUnavailable={absent(result.error)} loadError={Boolean((result.error && !absent(result.error)) || customers.error)} permissions={{ create: hasPermission(roles,"tenders:create"), update: hasPermission(roles,"tenders:update"), delete: hasPermission(roles,"tenders:delete") }} />; }
