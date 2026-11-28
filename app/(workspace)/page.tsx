import { PROJECT_STATUSES, TASK_STATUSES } from "@/lib/statuses";
import { connection } from "next/server";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import type { DashboardActivity, DashboardData, DashboardTask } from "@/components/dashboard/types";
import { canAccessRoute, canReadAllCustomers, canReadAllProjects, hasPermission, needsProjectMembershipScope } from "@/lib/auth/permissions";
import { requireRouteAccess } from "@/lib/auth/server";

export const instant = false;


function metric(available = false, error = false, value: number | null = null) {
  return { available, error, value };
}

function emptyDashboardData(permissions: { customers: boolean; projects: boolean; tasks: boolean; expenses: boolean; activity: boolean }): DashboardData {
  return {
    customers: metric(permissions.customers, permissions.customers),
    projects: {
      available: permissions.projects,
      total: metric(permissions.projects, permissions.projects),
      ongoing: metric(permissions.projects, permissions.projects),
      completed: metric(permissions.projects, permissions.projects),
      statusDistribution: [],
      statusError: permissions.projects,
      recent: [],
      recentError: permissions.projects,
      customerLookupError: false,
    },
    tasks: {
      available: permissions.tasks,
      error: permissions.tasks,
      pending: metric(permissions.tasks, permissions.tasks),
      overdue: metric(permissions.tasks, permissions.tasks),
      statusDistribution: [],
      upcoming: [],
      overdueItems: [],
      projectLookupError: false,
    },
    expenses: {
      available: permissions.expenses,
      error: permissions.expenses,
      count: metric(permissions.expenses, permissions.expenses),
      total: metric(permissions.expenses, permissions.expenses),
      categoryBreakdown: [],
    },
    activity: { available: permissions.activity, error: permissions.activity, items: [] },
    performance: { error: false, months: [] },
  };
}

export default async function HomePage() {
  await connection();
  const { supabase, user, roles } = await requireRouteAccess("/");
  const canReadCustomers = hasPermission(roles, "customers:read");
  const canReadProjects = hasPermission(roles, "projects:read");
  const canReadTasks = hasPermission(roles, "tasks:read");
  const canReadExpenses = hasPermission(roles, "expenses:read");
  const canReadSiteVisits = hasPermission(roles, "site_visits:read");
  const financeRole = roles.includes("Accounts / Finance");
  const canReadAllProjectRows = canReadAllProjects(roles);
  const permissions = {
    customers: canReadCustomers,
    projects: canReadProjects,
    tasks: canReadTasks,
    expenses: canReadExpenses,
    activity: canReadCustomers || canReadProjects || canReadTasks || canReadExpenses || canReadSiteVisits,
  };
  const dashboardData = emptyDashboardData(permissions);
  const monthStarts = Array.from({ length: 12 }, (_, index) => {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + index, 1)).toISOString().slice(0, 10);
  });
  dashboardData.performance.months = monthStarts.map((month) => ({ month, projects: 0, expenses: 0 }));

  let projectScopeIds: string[] | null = null;
  let projectScopeError = false;
  const needsMembershipScope = needsProjectMembershipScope(roles);

  if (needsMembershipScope) {
    const { data: memberships, error } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("user_id", user.id);
    projectScopeError = Boolean(error);
    if (!error) {
      projectScopeIds = Array.from(new Set((memberships ?? [])
        .map(({ project_id }) => project_id)
        .filter((id): id is string => Boolean(id))));
    }
  }

  if (canReadCustomers) {
    let query = supabase.from("customers").select("id", { count: "exact", head: true });
    if (!canReadAllCustomers(roles)) query = query.eq("created_by", user.id);
    const { count, error } = await query;
    dashboardData.customers = metric(true, Boolean(error), error ? null : count ?? 0);
  }

  let recentProjectRows: { id: string; name: string; customer_id: string | null; description: string | null; status: string | null; start_date: string | null; created_at: string | null }[] = [];
  if (canReadProjects) {
    if (projectScopeError) {
      dashboardData.projects.total = metric(true, true);
      dashboardData.projects.ongoing = metric(true, true);
      dashboardData.projects.completed = metric(true, true);
      dashboardData.projects.statusError = true;
      dashboardData.projects.recentError = true;
    } else if (projectScopeIds?.length === 0) {
      dashboardData.projects.total = metric(true, false, 0);
      dashboardData.projects.ongoing = metric(true, false, 0);
      dashboardData.projects.completed = metric(true, false, 0);
      dashboardData.projects.statusDistribution = PROJECT_STATUSES.map((status) => ({ name: status, value: 0 }));
      dashboardData.projects.statusError = false;
      dashboardData.projects.recentError = false;
    } else {
      let totalQuery = supabase.from("projects").select("id", { count: "exact", head: true });
      if (projectScopeIds) totalQuery = totalQuery.in("id", projectScopeIds);
      const statusQueries = PROJECT_STATUSES.map((status) => {
        let query = supabase.from("projects").select("id", { count: "exact", head: true }).eq("status", status);
        if (projectScopeIds) query = query.in("id", projectScopeIds);
        return query;
      });
      let recentQuery = supabase.from("projects")
        .select("id,name,customer_id,description,status,start_date,created_at")
        .order("created_at", { ascending: false })
        .limit(6);
      if (projectScopeIds) recentQuery = recentQuery.in("id", projectScopeIds);

      const [totalResult, statusResults, recentResult] = await Promise.all([
        totalQuery,
        Promise.all(statusQueries),
        recentQuery,
      ]);
      const statusError = statusResults.some((result) => Boolean(result.error));
      const ongoingResult = statusResults[PROJECT_STATUSES.indexOf("Ongoing")];
      const completedResult = statusResults[PROJECT_STATUSES.indexOf("Completed")];
      dashboardData.projects.total = metric(true, Boolean(totalResult.error), totalResult.error ? null : totalResult.count ?? 0);
      dashboardData.projects.ongoing = metric(true, Boolean(ongoingResult?.error), ongoingResult?.error ? null : ongoingResult?.count ?? 0);
      dashboardData.projects.completed = metric(true, Boolean(completedResult?.error), completedResult?.error ? null : completedResult?.count ?? 0);
      dashboardData.projects.statusError = statusError;
      dashboardData.projects.statusDistribution = statusResults.map((result, index) => ({ name: PROJECT_STATUSES[index], value: result.count ?? 0 }));
      dashboardData.projects.recentError = Boolean(recentResult.error);
      recentProjectRows = recentResult.data ?? [];

      const customerIds = Array.from(new Set(recentProjectRows.map(({ customer_id }) => customer_id).filter((id): id is string => Boolean(id))));
      let customerNames: Record<string, string> = {};
      if (customerIds.length > 0 && canReadCustomers) {
        let namesQuery = supabase.from("customers").select("id,name").in("id", customerIds);
        if (!canReadAllCustomers(roles)) namesQuery = namesQuery.eq("created_by", user.id);
        const { data: customerRows, error } = await namesQuery;
        const visibleIds = new Set((customerRows ?? []).map(({ id }) => id));
        dashboardData.projects.customerLookupError = Boolean(error) || customerIds.some((id) => !visibleIds.has(id));
        customerNames = Object.fromEntries((customerRows ?? []).map(({ id, name }) => [id, name]));
      } else if (customerIds.length > 0) {
        dashboardData.projects.customerLookupError = true;
      }

      dashboardData.projects.recent = recentProjectRows.map((project) => ({
        id: project.id,
        name: project.name,
        client: project.customer_id ? customerNames[project.customer_id] ?? "Customer unavailable" : "Unassigned",
        status: project.status ?? "Unspecified",
        startDate: project.start_date,
        ...(project.description ? { description: project.description } : {}),
      }));
    }
  }

  if (canReadProjects && !projectScopeError && projectScopeIds?.length !== 0) {
    const monthlyCounts = await Promise.all(monthStarts.map((start, index) => {
      const end = index < 11 ? monthStarts[index + 1] : new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
      let query = supabase.from("projects").select("id", { count: "exact", head: true }).gte("created_at", start).lt("created_at", end);
      if (projectScopeIds) query = query.in("id", projectScopeIds);
      return query;
    }));
    dashboardData.performance.error = monthlyCounts.some(({ error }) => Boolean(error));
    monthlyCounts.forEach(({ count }, index) => { dashboardData.performance.months[index].projects = count ?? 0; });
  } else if (projectScopeError) dashboardData.performance.error = true;

  const todayDate = new Date();
  const today = todayDate.toISOString().slice(0, 10);
  todayDate.setUTCDate(todayDate.getUTCDate() + 7);
  const upcomingEndDate = todayDate.toISOString().slice(0, 10);
  if (canReadTasks) {
    if (projectScopeError) {
      dashboardData.tasks.error = true;
      dashboardData.tasks.pending = metric(true, true);
      dashboardData.tasks.overdue = metric(true, true);
    } else if (projectScopeIds?.length === 0) {
      dashboardData.tasks.error = false;
      dashboardData.tasks.pending = metric(true, false, 0);
      dashboardData.tasks.overdue = metric(true, false, 0);
      dashboardData.tasks.statusDistribution = TASK_STATUSES.map((status) => ({ name: status, value: 0 }));
    } else {
      const statusQueries = TASK_STATUSES.map((status) => {
        const counts = supabase.from("tasks").select("id", { count: "exact", head: true });
        // The task directory treats legacy null statuses as Pending.
        let query = status === "Pending"
          ? counts.or("status.is.null,status.eq.Pending")
          : counts.eq("status", status);
        if (projectScopeIds) query = query.in("project_id", projectScopeIds);
        return query;
      });
      let overdueCountQuery = supabase.from("tasks").select("id", { count: "exact", head: true })
        .not("due_date", "is", null).lt("due_date", today).or("status.is.null,status.neq.Completed");
      let upcomingQuery = supabase.from("tasks").select("id,title,project_id,status,due_date")
        .not("due_date", "is", null).gte("due_date", today).lte("due_date", upcomingEndDate)
        .or("status.is.null,status.neq.Completed").order("due_date", { ascending: true }).limit(5);
      let overdueItemsQuery = supabase.from("tasks").select("id,title,project_id,status,due_date")
        .not("due_date", "is", null).lt("due_date", today)
        .or("status.is.null,status.neq.Completed").order("due_date", { ascending: true }).limit(5);
      if (projectScopeIds) {
        overdueCountQuery = overdueCountQuery.in("project_id", projectScopeIds);
        upcomingQuery = upcomingQuery.in("project_id", projectScopeIds);
        overdueItemsQuery = overdueItemsQuery.in("project_id", projectScopeIds);
      }

      const [statusResults, overdueCountResult, upcomingResult, overdueItemsResult] = await Promise.all([
        Promise.all(statusQueries), overdueCountQuery, upcomingQuery, overdueItemsQuery,
      ]);
      const pendingResult = statusResults[TASK_STATUSES.indexOf("Pending")];
      const taskQueryError = statusResults.some((result) => Boolean(result.error)) || Boolean(overdueCountResult.error) || Boolean(upcomingResult.error) || Boolean(overdueItemsResult.error);
      dashboardData.tasks.error = taskQueryError;
      dashboardData.tasks.pending = metric(true, Boolean(pendingResult?.error), pendingResult?.error ? null : pendingResult?.count ?? 0);
      dashboardData.tasks.overdue = metric(true, Boolean(overdueCountResult.error), overdueCountResult.error ? null : overdueCountResult.count ?? 0);
      dashboardData.tasks.statusDistribution = statusResults.map((result, index) => ({ name: TASK_STATUSES[index], value: result.count ?? 0 }));

      const taskRows = [...(upcomingResult.data ?? []), ...(overdueItemsResult.data ?? [])];
      const taskProjectIds = Array.from(new Set(taskRows.map(({ project_id }) => project_id).filter((id): id is string => Boolean(id))));
      let projectNames: Record<string, string> = {};
      if (taskProjectIds.length > 0) {
        const { data: projectRows, error } = await supabase.from("projects").select("id,name").in("id", taskProjectIds);
        dashboardData.tasks.projectLookupError = Boolean(error);
        projectNames = Object.fromEntries((projectRows ?? []).map(({ id, name }) => [id, name]));
      }
      const mapTask = (task: { id: string; title: string; project_id: string | null; status: string | null; due_date: string | null }): DashboardTask => ({
        id: task.id,
        title: task.title,
        status: task.status,
        dueDate: task.due_date ?? "",
        projectName: task.project_id ? projectNames[task.project_id] ?? null : null,
      });
      dashboardData.tasks.upcoming = (upcomingResult.data ?? []).map(mapTask);
      dashboardData.tasks.overdueItems = (overdueItemsResult.data ?? []).map(mapTask);
    }
  }

  const expenseFinanceWideScope = canReadAllProjectRows || financeRole;
  const expenseProjectScopeIds = canReadExpenses && !expenseFinanceWideScope ? projectScopeIds : null;
  if (canReadExpenses) {
    if (projectScopeError && !expenseFinanceWideScope) {
      dashboardData.expenses.error = true;
      dashboardData.expenses.count = metric(true, true);
      dashboardData.expenses.total = metric(true, true);
    } else if (expenseProjectScopeIds?.length === 0) {
      dashboardData.expenses.error = false;
      dashboardData.expenses.count = metric(true, false, 0);
      dashboardData.expenses.total = metric(true, false, 0);
    } else {
      const amounts: (number | string | null)[] = [];
      const categories = new Map<string, number>();
      let lastExpenseId: string | undefined;
      let expenseError = false;
      while (true) {
        let query = supabase.from("expenses").select("id,amount,category,expense_date").order("id").limit(250);
        if (lastExpenseId) query = query.gt("id", lastExpenseId);
        if (expenseProjectScopeIds) query = query.in("project_id", expenseProjectScopeIds);
        const { data: rows, error } = await query;
        if (error) { expenseError = true; break; }
        const batch = rows ?? [];
        for (const row of batch) {
          amounts.push(row.amount);
          const category = row.category?.trim() || "Uncategorized";
          const amount = Number(row.amount);
          if (!Number.isFinite(amount)) expenseError = true;
          else {
            categories.set(category, (categories.get(category) ?? 0) + amount);
            const month = dashboardData.performance.months.find((item) => item.month === `${row.expense_date?.slice(0, 7)}-01`);
            if (month) month.expenses += amount;
          }
        }
        if (!batch.length) break;
        const nextId = batch.at(-1)?.id;
        if (!nextId || nextId === lastExpenseId) { expenseError = true; break; }
        lastExpenseId = nextId;
      }
      const totalAmount = amounts.reduce<number>((sum, amount) => {
        const value = Number(amount);
        return Number.isFinite(value) ? sum + value : sum;
      }, 0);
      dashboardData.expenses.error = expenseError;
      dashboardData.performance.error ||= expenseError;
      dashboardData.expenses.count = metric(true, expenseError, expenseError ? null : amounts.length);
      dashboardData.expenses.total = metric(true, expenseError, expenseError ? null : totalAmount);
      dashboardData.expenses.categoryBreakdown = Array.from(categories, ([name, value]) => ({ name, value }))
        .sort((first, second) => second.value - first.value);
    }
  }

  const activitySources = [canReadCustomers, canReadProjects, canReadTasks, canReadSiteVisits, canReadExpenses];
  dashboardData.activity.available = activitySources.some(Boolean);
  let activityError = projectScopeError && (canReadTasks || canReadSiteVisits || (canReadExpenses && !expenseFinanceWideScope));
  const activityItems: DashboardActivity[] = [];

  if (canReadCustomers) {
    let query = supabase.from("customers").select("id,name,created_at").order("created_at", { ascending: false }).limit(4);
    if (!canReadAllCustomers(roles)) query = query.eq("created_by", user.id);
    const { data, error } = await query;
    activityError = activityError || Boolean(error);
    for (const row of data ?? []) if (row.created_at) activityItems.push({ id: `customer:${row.id}`, title: "Customer added", detail: row.name, occurredAt: row.created_at });
  }

  if (canReadProjects) {
    activityError = activityError || dashboardData.projects.recentError;
    for (const row of recentProjectRows) if (row.created_at) activityItems.push({ id: `project:${row.id}`, title: "Project created", detail: row.name, occurredAt: row.created_at });
  }

  if (canReadTasks) {
    if (projectScopeError) activityError = true;
    else if (projectScopeIds?.length !== 0) {
      let query = supabase.from("tasks").select("id,title,created_at").order("created_at", { ascending: false }).limit(4);
      if (projectScopeIds) query = query.in("project_id", projectScopeIds);
      const { data, error } = await query;
      activityError = activityError || Boolean(error);
      for (const row of data ?? []) if (row.created_at) activityItems.push({ id: `task:${row.id}`, title: "Task created", detail: row.title, occurredAt: row.created_at });
    }
  }

  const siteVisitProjectScope = canReadAllProjectRows ? null : projectScopeIds;
  if (canReadSiteVisits) {
    if (projectScopeError) activityError = true;
    else if (siteVisitProjectScope?.length !== 0) {
      let query = supabase.from("site_visits").select("id,project_id,visit_date").order("visit_date", { ascending: false }).limit(4);
      if (siteVisitProjectScope) query = query.in("project_id", siteVisitProjectScope);
      const { data, error } = await query;
      activityError = activityError || Boolean(error);
      for (const row of data ?? []) activityItems.push({ id: `site-visit:${row.id}`, title: "Site visit", detail: "Visit date", occurredAt: row.visit_date });
    }
  }

  if (canReadExpenses) {
    if (projectScopeError && !expenseFinanceWideScope) activityError = true;
    else if (expenseProjectScopeIds?.length !== 0) {
      let query = supabase.from("expenses").select("id,description,category,expense_date").order("expense_date", { ascending: false }).limit(4);
      if (expenseProjectScopeIds) query = query.in("project_id", expenseProjectScopeIds);
      const { data, error } = await query;
      activityError = activityError || Boolean(error);
      for (const row of data ?? []) activityItems.push({
        id: `expense:${row.id}`,
        title: "Expense date",
        detail: row.category ? `${row.description} · ${row.category}` : row.description,
        occurredAt: row.expense_date,
      });
    }
  }

  dashboardData.activity.error = activityError;
  dashboardData.activity.items = activityItems
    .sort((first, second) => new Date(second.occurredAt).getTime() - new Date(first.occurredAt).getTime())
    .slice(0, 8);

  return <DashboardClient data={dashboardData} canOpenFinance={canAccessRoute(roles, "/finance")} />;
}
