import { connection } from "next/server";
import { SiteVisitList, type SiteVisitRecord } from "@/components/site-visits/site-visit-list";
import { canReadAllProjects, hasPermission } from "@/lib/auth/permissions";
import { requireServerPermission } from "@/lib/auth/server";

export default async function SiteVisitsPage({ searchParams }: { searchParams?: Promise<{ project?: string | string[] }> } = {}) {
  await connection();
  const requestedProject = (await searchParams)?.project;
  const initialProject = typeof requestedProject === "string" ? requestedProject : undefined;
  const { supabase, user, roles } = await requireServerPermission("site_visits:read");
  const permissions = {
    create: hasPermission(roles, "site_visits:create"),
    update: hasPermission(roles, "site_visits:update"),
    delete: hasPermission(roles, "site_visits:delete"),
  };

  let visibleProjectIds: string[] | null = null;
  if (!canReadAllProjects(roles)) {
    const { data, error } = await supabase.from("project_members").select("project_id").eq("user_id", user.id);
    if (error) return <SiteVisitList key={initialProject} initialProject={initialProject} visits={[]} projects={[]} loadError projectLookupError={false} permissions={permissions} />;
    visibleProjectIds = Array.from(new Set((data ?? []).map(({ project_id }) => project_id).filter((id): id is string => Boolean(id))));
  }

  if (visibleProjectIds?.length === 0) return <SiteVisitList key={initialProject} initialProject={initialProject} visits={[]} projects={[]} loadError={false} projectLookupError={false} permissions={permissions} />;

  let projectQuery = supabase.from("projects").select("id,name").order("name", { ascending: true });
  if (visibleProjectIds) projectQuery = projectQuery.in("id", visibleProjectIds);
  const { data: projectRows, error: projectError } = await projectQuery;
  const projects = (projectRows ?? []).map(({ id, name }) => ({ id, name }));
  const projectIds = projects.map(({ id }) => id);

  let rows: SiteVisitRecord[] = [];
  let loadError = Boolean(projectError);
  if (projectIds.length > 0) {
    const visitQuery = supabase.from("site_visits")
      .select("id,project_id,visited_by,visit_date,observations,work_completed,issues")
      .in("project_id", projectIds)
      .order("visit_date", { ascending: false });
    const { data, error } = await visitQuery;
    rows = (data ?? []) as SiteVisitRecord[];
    loadError = loadError || Boolean(error);
  }

  const visitorIds = Array.from(new Set(rows.map(({ visited_by }) => visited_by).filter((id): id is string => Boolean(id))));
  let visitors: Record<string, string> = {};
  let projectLookupError = false;
  if (visitorIds.length > 0) {
    const { data, error } = await supabase.from("profiles").select("id,full_name,email").in("id", visitorIds);
    projectLookupError = Boolean(error);
    visitors = Object.fromEntries((data ?? []).map(({ id, full_name, email }) => [id, full_name?.trim() || email || "Team member"]));
  }
  const projectNames = Object.fromEntries(projects.map(({ id, name }) => [id, name]));
  const visits = rows.map((visit) => ({
    ...visit,
    project_name: projectNames[visit.project_id] ?? "Project",
    visited_by_name: visit.visited_by ? visitors[visit.visited_by] ?? "Team member" : "Unknown team member",
  }));

  return <SiteVisitList key={initialProject} initialProject={initialProject} visits={visits} projects={projects} loadError={loadError} projectLookupError={projectLookupError} permissions={permissions} />;
}
