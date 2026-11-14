import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CustomerList } from "@/components/customers/customer-list";
import { createClient } from "@/lib/supabase/server";

export default async function CustomersPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("customers")
    .select("id,name,contact_person,email,phone,address,company_name,created_at")
    .order("created_at", { ascending: false });

  return <CustomerList customers={data ?? []} loadError={Boolean(error)} />;
}
