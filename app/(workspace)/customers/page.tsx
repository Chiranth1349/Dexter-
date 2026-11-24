import { connection } from "next/server";
import { CustomerList } from "@/components/customers/customer-list";
import { requireRouteAccess } from "@/lib/auth/server";
import { canReadAllCustomers, hasPermission } from "@/lib/auth/permissions";

export default async function CustomersPage() {
  await connection();
  const { supabase, user, roles } = await requireRouteAccess("/customers");

  let query = supabase
    .from("customers")
    .select("id,name,contact_person,email,phone,address,company_name,created_at")
    .order("created_at", { ascending: false });

  if (!canReadAllCustomers(roles)) query = query.eq("created_by", user.id);

  const { data, error } = await query;

  return (
    <CustomerList
      customers={data ?? []}
      loadError={Boolean(error)}
      permissions={{
        create: hasPermission(roles, "customers:create"),
        update: hasPermission(roles, "customers:update"),
        delete: hasPermission(roles, "customers:delete"),
      }}
    />
  );
}
