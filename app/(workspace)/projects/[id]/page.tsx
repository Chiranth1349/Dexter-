import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Project360, type Project360Data } from "@/components/projects/project-360";
import { canAccessRoute, canReadAllProjects, hasPermission } from "@/lib/auth/permissions";
import { requireServerPermission } from "@/lib/auth/server";

export const instant = false;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function ProjectWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!uuid.test(id)) notFound();
  const { supabase, user, roles } = await requireServerPermission("projects:read");

  if (!canReadAllProjects(roles)) {
    const membership = await supabase.from("project_members").select("project_id").eq("project_id", id).eq("user_id", user.id).maybeSingle();
    if (membership.error) return <ProjectUnavailable />;
    if (!membership.data) redirect("/access-denied?reason=unauthorized");
  }

  const projectResult = await supabase.from("projects").select("id,project_code,name,customer_id,description,status,start_date,end_date,estimated_cost,created_at").eq("id", id).maybeSingle();
  if (projectResult.error) return <ProjectUnavailable />;
  if (!projectResult.data) notFound();
  const project = projectResult.data;

  const canReadCustomer = hasPermission(roles, "customers:read");
  const canReadTasks = hasPermission(roles, "tasks:read");
  const canReadVisits = hasPermission(roles, "site_visits:read");
  const canReadExpenses = hasPermission(roles, "expenses:read");

  const [customerResult, membersResult, tasksResult, visitsResult, expensesResult] = await Promise.all([
    canReadCustomer && project.customer_id ? supabase.from("customers").select("id,name,company_name,contact_person,email,phone").eq("id", project.customer_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    supabase.from("project_members").select("user_id").eq("project_id", id),
    canReadTasks ? supabase.from("tasks").select("id,title,status,due_date,assigned_to,created_at").eq("project_id", id).order("due_date", { ascending: true, nullsFirst: false }) : Promise.resolve({ data: [], error: null }),
    canReadVisits ? supabase.from("site_visits").select("id,visited_by,visit_date,observations,work_completed,issues").eq("project_id", id).order("visit_date", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    canReadExpenses ? supabase.from("expenses").select("id,description,amount,expense_date,category,recorded_by").eq("project_id", id).order("expense_date", { ascending: false }) : Promise.resolve({ data: [], error: null }),
  ]);

  const memberIds = Array.from(new Set([
    ...(membersResult.data ?? []).map((row) => row.user_id),
    ...(tasksResult.data ?? []).map((row) => row.assigned_to),
    ...(visitsResult.data ?? []).map((row) => row.visited_by),
    ...(expensesResult.data ?? []).map((row) => row.recorded_by),
  ].filter((value): value is string => Boolean(value))));
  const profilesResult = memberIds.length ? await supabase.from("profiles").select("id,full_name,email").in("id", memberIds) : { data: [], error: null };
  const profileNames = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile.full_name?.trim() || profile.email || "Team member"]));

  const data: Project360Data = {
    project,
    customer: customerResult.data,
    members: (membersResult.data ?? []).map((row) => ({ id: row.user_id, name: profileNames.get(row.user_id) ?? "Team member" })),
    tasks: (tasksResult.data ?? []).map((row) => ({ ...row, assigned_to_name: row.assigned_to ? profileNames.get(row.assigned_to) ?? null : null })),
    visits: (visitsResult.data ?? []).map((row) => ({ ...row, visited_by_name: row.visited_by ? profileNames.get(row.visited_by) ?? null : null })),
    expenses: (expensesResult.data ?? []).map((row) => ({ ...row, recorded_by_name: row.recorded_by ? profileNames.get(row.recorded_by) ?? null : null })),
    access: { tasks: canReadTasks, visits: canReadVisits, expenses: canReadExpenses },
    errors: {
      tasks: Boolean(tasksResult.error),
      visits: Boolean(visitsResult.error),
      expenses: Boolean(expensesResult.error),
      members: Boolean(membersResult.error),
      core: Boolean(customerResult.error || membersResult.error || tasksResult.error || visitsResult.error || expensesResult.error || profilesResult.error),
    },
    canOpenFinance: canAccessRoute(roles, "/finance"),
    referenceDate: new Date().toISOString(),
  };

  return <Project360 data={data} />;
}
function ProjectUnavailable() {
  return <div className="app-page"><p role="alert" className="app-feedback app-feedback-error">Project data could not be loaded. Refresh the page to try again.</p></div>;
}
