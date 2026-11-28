import { connection } from "next/server";
import { ProjectList } from "@/components/projects/project-list";
import type { ProjectRecord } from "@/components/projects/project-list";
import { requireRouteAccess } from "@/lib/auth/server";
import { canReadAllCustomers, canReadAllProjects, hasPermission } from "@/lib/auth/permissions";
import { PROJECT_STATUSES } from "@/lib/statuses";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ status?: string | string[]; view?: string | string[] }> }) {
  await connection();
  const params = await searchParams;
  const selectProject = params.view === "360";
  const requestedStatus = Array.isArray(params.status) ? params.status[0] : params.status;
  const initialStatus = PROJECT_STATUSES.includes(requestedStatus as (typeof PROJECT_STATUSES)[number])
    ? requestedStatus as string
    : "all";
  const { supabase, user, roles } = await requireRouteAccess("/projects");
  const permissions = {
    create: !selectProject && hasPermission(roles, "projects:create"),
    update: !selectProject && hasPermission(roles, "projects:update"),
    delete: !selectProject && hasPermission(roles, "projects:delete"),
  };

  let customerOptions: { id: string; name: string }[] = [];
  let customerOptionsError = false;
  if (permissions.create) {
    const { data: options, error: optionsError } = await supabase
      .from("customers")
      .select("id,name")
      .order("name", { ascending: true });
    customerOptions = options ?? [];
    customerOptionsError = Boolean(optionsError);
  }

  let assignedProjectIds: string[] | null = null;
  if (!canReadAllProjects(roles)) {
    const { data: memberships, error: membershipError } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("user_id", user.id);

    if (membershipError) {
      return <ProjectList key={initialStatus} selectProject={selectProject} projects={[]} loadError customerLookupError={false} customerOptions={[]} customerOptionsError={false} permissions={permissions} initialStatus={initialStatus} />;
    }

    assignedProjectIds = Array.from(new Set((memberships ?? [])
      .map(({ project_id }) => project_id)
      .filter((projectId): projectId is string => Boolean(projectId))));
  }

  if (assignedProjectIds?.length === 0) {
    return <ProjectList key={initialStatus} selectProject={selectProject} projects={[]} loadError={false} customerLookupError={false} customerOptions={customerOptions} customerOptionsError={customerOptionsError} permissions={permissions} initialStatus={initialStatus} />;
  }

  let projectsQuery = supabase
    .from("projects")
    .select("id,project_code,name,customer_id,description,status,start_date,end_date,estimated_cost,created_at")
    .order("created_at", { ascending: false });

  if (assignedProjectIds) projectsQuery = projectsQuery.in("id", assignedProjectIds);

  const { data, error } = await projectsQuery;

  let customerNames: Record<string, string> = {};
  let customerLookupError = false;
  const customerIds = Array.from(new Set((data ?? []).map((project) => project.customer_id).filter((id): id is string => Boolean(id))));

  const customerAccess = hasPermission(roles, "customers:read");
  if (!error && customerIds.length > 0 && customerAccess) {
    let customersQuery = supabase
      .from("customers")
      .select("id,name")
      .in("id", customerIds);

    if (!canReadAllCustomers(roles)) customersQuery = customersQuery.eq("created_by", user.id);

    const { data: customerRows, error: customersError } = await customersQuery;
    customerLookupError = Boolean(customersError);
    customerNames = Object.fromEntries((customerRows ?? []).map((customer) => [customer.id, customer.name]));
  }

  if (!error && customerIds.length > 0 && !customerAccess) customerLookupError = true;

  const projects: ProjectRecord[] = (data ?? []).map((project) => ({
    ...project,
    customer_name: project.customer_id ? customerNames[project.customer_id] ?? null : null,
  }));

  return <ProjectList
    key={initialStatus}
    selectProject={selectProject}
    projects={projects}
    loadError={Boolean(error)}
    customerLookupError={customerLookupError}
    customerOptions={customerOptions}
    customerOptionsError={customerOptionsError}
    permissions={permissions}
    initialStatus={initialStatus}
  />;
}
