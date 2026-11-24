import { connection } from "next/server";
import { ExpenseList, type ExpenseRecord } from "@/components/expenses/expense-list";
import { canReadAllProjects, hasPermission } from "@/lib/auth/permissions";
import { requireServerPermission } from "@/lib/auth/server";

export default async function FinancePage() {
  await connection();
  const { supabase, user, roles } = await requireServerPermission("expenses:read");
  const permissions = {
    create: hasPermission(roles, "expenses:create"),
    update: hasPermission(roles, "expenses:update"),
    delete: hasPermission(roles, "expenses:delete"),
  };

  // Finance roles need the expense directory across projects; field staff remain scoped to memberships.
  const canReadAllExpenseProjects = canReadAllProjects(roles) || roles.includes("Accounts / Finance");
  let visibleProjectIds: string[] | null = null;
  if (!canReadAllExpenseProjects) {
    const { data: memberships, error } = await supabase.from("project_members").select("project_id").eq("user_id", user.id);
    if (error) return <ExpenseList expenses={[]} projects={[]} loadError projectLookupError={false} permissions={permissions} />;
    visibleProjectIds = Array.from(new Set((memberships ?? []).map(({ project_id }) => project_id).filter((id): id is string => Boolean(id))));
  }
  if (visibleProjectIds?.length === 0) return <ExpenseList expenses={[]} projects={[]} loadError={false} projectLookupError={false} permissions={permissions} />;

  let projectQuery = supabase.from("projects").select("id,name").order("name", { ascending: true });
  if (visibleProjectIds) projectQuery = projectQuery.in("id", visibleProjectIds);
  const { data: projectRows, error: projectsError } = await projectQuery;
  const projects = (projectRows ?? []).map(({ id, name }) => ({ id, name }));
  const projectIds = projects.map(({ id }) => id);

  let rows: ExpenseRecord[] = [];
  let loadError = Boolean(projectsError);
  if (projectIds.length > 0) {
    const { data, error } = await supabase.from("expenses")
      .select("id,project_id,description,amount,expense_date,category,recorded_by")
      .in("project_id", projectIds)
      .order("expense_date", { ascending: false });
    rows = (data ?? []) as ExpenseRecord[];
    loadError = loadError || Boolean(error);
  }

  const recorderIds = Array.from(new Set(rows.map(({ recorded_by }) => recorded_by).filter((id): id is string => Boolean(id))));
  let recorders: Record<string, string> = {};
  let projectLookupError = false;
  if (recorderIds.length > 0) {
    const { data, error } = await supabase.from("profiles").select("id,full_name,email").in("id", recorderIds);
    projectLookupError = Boolean(error);
    recorders = Object.fromEntries((data ?? []).map(({ id, full_name, email }) => [id, full_name?.trim() || email || "Team member"]));
  }
  const projectNames = Object.fromEntries(projects.map(({ id, name }) => [id, name]));
  const expenses = rows.map((expense) => ({
    ...expense,
    project_name: projectNames[expense.project_id] ?? "Project",
    recorded_by_name: expense.recorded_by ? recorders[expense.recorded_by] ?? "Team member" : "Unknown team member",
  }));
  return <ExpenseList expenses={expenses} projects={projects} loadError={loadError} projectLookupError={projectLookupError} permissions={permissions} />;
}
