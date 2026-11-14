import { connection } from "next/server";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import type { DashboardData } from "@/components/dashboard/types";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function HomePage() {
  await connection();

  const dashboardData: DashboardData = {
    customerCount: null,
    customerCountError: true,
    projectCount: null,
    projectCountError: true,
    recentProjects: [],
    recentProjectsError: true,
    customerLookupError: false,
  };

  try {
    const supabase = await createClient();
    const [customersCountResult, projectsCountResult, projectsResult] = await Promise.all([
      supabase.from("customers").select("id", { count: "exact", head: true }),
      supabase.from("projects").select("id", { count: "exact", head: true }),
      supabase
        .from("projects")
        .select("id,name,customer_id,description,status,start_date")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

    dashboardData.customerCount = customersCountResult.error ? null : customersCountResult.count;
    dashboardData.customerCountError = Boolean(customersCountResult.error);
    dashboardData.projectCount = projectsCountResult.error ? null : projectsCountResult.count;
    dashboardData.projectCountError = Boolean(projectsCountResult.error);
    dashboardData.recentProjectsError = Boolean(projectsResult.error);

    const projectRows = projectsResult.error ? [] : projectsResult.data ?? [];
    const customerIds = Array.from(new Set(projectRows
      .map((project) => project.customer_id)
      .filter((id): id is string => Boolean(id))));
    let customerNames: Record<string, string> = {};

    if (customerIds.length > 0) {
      const { data: customerRows, error } = await supabase
        .from("customers")
        .select("id,name")
        .in("id", customerIds);
      const visibleCustomerIds = new Set((customerRows ?? []).map((customer) => customer.id));
      dashboardData.customerLookupError = Boolean(error) || customerIds.some((id) => !visibleCustomerIds.has(id));
      customerNames = Object.fromEntries((customerRows ?? []).map((customer) => [customer.id, customer.name]));
    }

    dashboardData.recentProjects = projectRows.map((project) => ({
      id: project.id,
      name: project.name,
      client: project.customer_id ? customerNames[project.customer_id] ?? "Customer unavailable" : "Unassigned",
      status: project.status ?? "Status unavailable",
      ...(project.start_date ? { startDate: project.start_date } : {}),
      ...(project.description ? { description: project.description } : {}),
      source: "database",
    }));
  } catch {
    // Keep the dashboard usable and surface each failed data source as unavailable.
  }

  return <DashboardClient data={dashboardData} />;
}
