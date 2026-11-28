import { connection } from "next/server";
import { TaskList } from "@/components/tasks/task-list";
import type { TaskRecord } from "@/components/tasks/task-list";
import { canReadAllProjects, hasPermission } from "@/lib/auth/permissions";
import { requireServerPermission } from "@/lib/auth/server";
import { TASK_STATUSES } from "@/lib/statuses";

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ project?: string | string[]; status?: string | string[]; filter?: string | string[] }> }) {
  await connection();
  const params = await searchParams;
  const initialProject = typeof params.project === "string" ? params.project : undefined;
  const requestedStatus = Array.isArray(params.status) ? params.status[0] : params.status;
  const requestedFilter = Array.isArray(params.filter) ? params.filter[0] : params.filter;
  const initialStatus = requestedFilter === "overdue"
    ? "overdue"
    : TASK_STATUSES.includes(requestedStatus as (typeof TASK_STATUSES)[number]) ? requestedStatus as string : "all";
  const overdueBefore = new Date().toISOString().slice(0, 10);
  const { supabase, user, roles } = await requireServerPermission("tasks:read");
  const permissions = {
    create: hasPermission(roles, "tasks:create"),
    update: hasPermission(roles, "tasks:update"),
    delete: hasPermission(roles, "tasks:delete"),
  };

  let visibleProjectIds: string[] | null = null;
  if (!canReadAllProjects(roles)) {
    const { data: memberships, error } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("user_id", user.id);
    if (error) {
      return <TaskList initialProject={initialProject} key={`${initialProject}:${initialStatus}:${overdueBefore}`} tasks={[]} projects={[]} teamMembers={[]} loadError teamMembersError={false} permissions={permissions} initialStatus={initialStatus} overdueBefore={overdueBefore} />;
    }
    visibleProjectIds = Array.from(new Set((memberships ?? [])
      .map(({ project_id }) => project_id)
      .filter((projectId): projectId is string => Boolean(projectId))));
  }

  if (visibleProjectIds?.length === 0) {
    return <TaskList initialProject={initialProject} key={`${initialProject}:${initialStatus}:${overdueBefore}`} tasks={[]} projects={[]} teamMembers={[]} loadError={false} teamMembersError={false} permissions={permissions} initialStatus={initialStatus} overdueBefore={overdueBefore} />;
  }

  let projectsQuery = supabase.from("projects").select("id,name").order("name", { ascending: true });
  if (visibleProjectIds) projectsQuery = projectsQuery.in("id", visibleProjectIds);
  const { data: projectRows, error: projectsError } = await projectsQuery;
  const projects = (projectRows ?? []).map(({ id, name }) => ({ id, name }));
  const projectIds = projects.map(({ id }) => id);

  let taskRows: TaskRecord[] = [];
  let tasksError = Boolean(projectsError);
  if (projectIds.length > 0) {
    const { data, error } = await supabase
      .from("tasks")
      .select("id,project_id,title,description,assigned_to,status,due_date,created_at")
      .in("project_id", projectIds)
      .order("due_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });
    taskRows = (data ?? []) as TaskRecord[];
    tasksError = tasksError || Boolean(error);
  }

  let teamMembers: { id: string; project_id: string; name: string }[] = [];
  let teamMembersError = false;
  if (projectIds.length > 0) {
    const { data: memberships, error: membershipsError } = await supabase
      .from("project_members")
      .select("project_id,user_id")
      .in("project_id", projectIds);

    if (membershipsError) {
      teamMembersError = true;
    } else {
      const userIds = Array.from(new Set((memberships ?? [])
        .map(({ user_id }) => user_id)
        .filter((userId): userId is string => Boolean(userId))));
      if (userIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .from("profiles")
          .select("id,full_name,email,is_active")
          .in("id", userIds);
        teamMembersError = Boolean(profilesError);
        const activeProfiles = (profiles ?? []).filter((profile) => profile.is_active === true);
        const namesById = new Map(activeProfiles.map((profile) => [profile.id, profile.full_name?.trim() || profile.email || "Team member"]));
        teamMembers = (memberships ?? [])
          .filter(({ project_id, user_id }) => Boolean(project_id && user_id && namesById.has(user_id)))
          .map(({ project_id, user_id }) => ({ id: user_id as string, project_id: project_id as string, name: namesById.get(user_id as string) as string }))
          .filter((member, index, all) => all.findIndex((other) => other.id === member.id && other.project_id === member.project_id) === index);
      }
    }
  }

  const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
  const memberNames = new Map(teamMembers.map(({ id, name }) => [id, name]));
  const tasks = taskRows.map((task) => ({
    ...task,
    project_name: task.project_id ? projectNames.get(task.project_id) ?? null : null,
    assigned_to_name: task.assigned_to ? memberNames.get(task.assigned_to) ?? null : null,
  }));

  return <TaskList initialProject={initialProject} key={`${initialProject}:${initialStatus}:${overdueBefore}`} tasks={tasks} projects={projects} teamMembers={teamMembers} loadError={tasksError} teamMembersError={teamMembersError} permissions={permissions} initialStatus={initialStatus} overdueBefore={overdueBefore} />;
}
