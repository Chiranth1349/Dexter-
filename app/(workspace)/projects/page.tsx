import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ProjectList } from "@/components/projects/project-list";
import type { ProjectRecord } from "@/components/projects/project-list";
import { createClient } from "@/lib/supabase/server";

export default async function ProjectsPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("projects")
    .select("id,project_code,name,customer_id,description,status,start_date,end_date,estimated_cost,created_at")
    .order("created_at", { ascending: false });

  let customerNames: Record<string, string> = {};
  let customerLookupError = false;
  const customerIds = Array.from(new Set((data ?? []).map((project) => project.customer_id).filter((id): id is string => Boolean(id))));

  if (!error && customerIds.length > 0) {
    const { data: customerRows, error: customersError } = await supabase
      .from("customers")
      .select("id,name")
      .in("id", customerIds);
    customerLookupError = Boolean(customersError);
    customerNames = Object.fromEntries((customerRows ?? []).map((customer) => [customer.id, customer.name]));
  }

  const projects: ProjectRecord[] = (data ?? []).map((project) => ({
    ...project,
    customer_name: project.customer_id ? customerNames[project.customer_id] ?? null : null,
  }));

  return <ProjectList projects={projects} loadError={Boolean(error)} customerLookupError={customerLookupError} />;
}
