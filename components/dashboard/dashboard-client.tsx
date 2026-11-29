"use client";
import { useMoney } from "@/components/settings/workspace-currency";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { AlertTriangle, ArrowUpRight, BriefcaseBusiness, CheckCircle2, Clock3, Receipt, Users } from "lucide-react";
import { hasPermission } from "@/lib/auth/permissions";
import { ProjectTable } from "./project-table";
import { useDashboardWorkspace } from "./workspace-shell";
import type { DashboardChartDatum, DashboardData, DashboardMetric, DashboardTask } from "./types";

const chartColors = ["var(--app-brand-600)", "var(--app-brand-500)", "#7199d5", "#8ca6c9", "#aabbd1", "#d2dce9"];

function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function isDesktop() {
  return window.matchMedia("(min-width: 768px)").matches;
}


function formatDate(value: string, withTime = false) {
  const date = new Date(value.includes("T") ? value : `${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", withTime
    ? { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }
    : { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

function metricLabel(metric: DashboardMetric, format: (value: number) => string = (value) => value.toLocaleString("en-US")) {
  if (!metric.available) return null;
  if (metric.error || metric.value === null) return "Unavailable";
  return format(metric.value);
}

function MetricCard({ title, metric, href, icon: Icon, caption, tone = "blue", format }: {
  title: string;
  metric: DashboardMetric;
  href?: string;
  icon: typeof Users;
  caption: string;
  tone?: "blue" | "navy" | "amber" | "red" | "green";
  format?: (value: number) => string;
}) {
  if (!metric.available) return null;
  const value = metricLabel(metric, format);
  const iconStyles = tone === "red" ? "bg-rose-50 text-rose-700" : tone === "amber" ? "bg-amber-50 text-amber-700" : tone === "green" ? "bg-emerald-50 text-emerald-700" : tone === "navy" ? "bg-slate-100 text-slate-800" : "bg-blue-50 text-blue-700";
  const accent = tone === "red" ? "#e35c6a" : tone === "amber" ? "#d9a043" : tone === "green" ? "#36a886" : tone === "navy" ? "#7896c3" : "#5089dd";
  const cardClass = "dashboard-kpi app-card relative flex min-h-28 min-w-0 flex-col justify-between p-2.5 sm:min-h-36 sm:p-5";
  const content = <>
      <div className="flex items-start justify-between gap-1 sm:gap-3">
        <p className="min-w-0 text-xs font-semibold leading-4 text-slate-800 sm:text-sm sm:font-medium sm:leading-5 sm:text-slate-600">{title}</p>
        <span className={`inline-flex shrink-0 rounded-lg p-1 sm:rounded-xl sm:p-2.5 ${iconStyles}`}><Icon size={16} aria-hidden="true" /></span>
      </div>
      <div>
        <p className={`mt-2 break-all text-xl font-bold tracking-tight tabular-nums sm:mt-3 sm:text-2xl ${metric.error ? "text-rose-700" : "text-slate-900"}`}>{value}</p>
        <p className="mt-1 hidden text-xs leading-4 text-slate-500 sm:block">{metric.error ? "Could not load this value" : caption}</p>
      </div>
      {href && <ArrowUpRight size={15} aria-hidden="true" className="absolute bottom-4 right-4 text-slate-400 opacity-0 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100 group-focus-visible:opacity-100" />}
  </>;
  return href
    ? <Link href={href} style={{ "--kpi-accent": accent } as React.CSSProperties} aria-label={`${title}: ${value}`} className={`${cardClass} group transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600`}>{content}</Link>
    : <div style={{ "--kpi-accent": accent } as React.CSSProperties} className={cardClass}>{content}</div>;
}

function ChartEmpty({ error, emptyText }: { error: boolean; emptyText: string }) {
  return <div className="flex h-56 flex-col items-center justify-center px-6 text-center">
    {error ? <AlertTriangle size={21} className="text-amber-600" aria-hidden="true" /> : <span className="h-2 w-2 rounded-full bg-slate-300" aria-hidden="true" />}
    <p className="mt-3 text-sm font-semibold text-slate-700">{error ? "Data could not be loaded" : "No records yet"}</p>
    <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{error ? "Try refreshing the dashboard." : emptyText}</p>
  </div>;
}

function ChartCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <section className="app-card min-w-0 p-4 sm:p-5" aria-label={title}>
    <div className="mb-3"><h2 className="text-sm font-bold text-slate-900">{title}</h2><p className="mt-1 text-xs text-slate-500">{description}</p></div>
    {children}
  </section>;
}

function prepareCategoryBreakdown(rows: DashboardChartDatum[]) {
  const top = rows.slice(0, 6);
  const remaining = rows.slice(6).reduce((sum, row) => sum + row.value, 0);
  return remaining > 0 ? [...top, { name: "Other", value: remaining }] : top;
}

function TaskRows({ tasks, emptyText, overdue = false }: { tasks: DashboardTask[]; emptyText: string; overdue?: boolean }) {
  if (tasks.length === 0) return <p className="px-4 py-7 text-center text-sm text-slate-500">{emptyText}</p>;
  return <ul className="divide-y divide-slate-100">
    {tasks.map((task) => <li key={task.id} className="flex flex-col items-start gap-2 py-3 first:pt-1 last:pb-1 sm:flex-row sm:justify-between sm:gap-3">
      <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{task.title}</p><p className="mt-1 truncate text-xs text-slate-500">{task.projectName ?? "Project name unavailable"}</p></div>
      <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${overdue ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>{formatDate(task.dueDate)}</span>
    </li>)}
  </ul>;
}

export function DashboardClient({ data, canOpenFinance }: { data: DashboardData; canOpenFinance: boolean }) {
  const formatAmount = useMoney();
  const router = useRouter();
  const desktop = useSyncExternalStore(subscribeDesktop, isDesktop, () => false);
  const [monthRange, setMonthRange] = useState<3 | 6 | 12>(6);
  const { identity, setProjects, setActivities, setActivityAvailable, setActivityError, selectProject } = useDashboardWorkspace();
  const canCreateProjects = hasPermission(identity.roles, "projects:create");

  useEffect(() => {
    setProjects(data.projects.recent);
    setActivities(data.activity.items);
    setActivityAvailable(data.activity.available);
    setActivityError(data.activity.error);
  }, [data.activity, data.projects.recent, setActivities, setActivityAvailable, setActivityError, setProjects]);

  const completedTasks = data.tasks.statusDistribution.find(({ name }) => name === "Completed")?.value ?? 0;
  const kpis = [
    { title: "Total customers", href: "/customers", metric: data.customers, icon: Users, caption: "Customers visible to your account", tone: "blue" as const },
    { title: "Total projects", href: "/projects", metric: data.projects.total, icon: BriefcaseBusiness, caption: "Projects visible to your account", tone: "navy" as const },
    { title: "Ongoing projects", href: "/projects?status=Ongoing", metric: data.projects.ongoing, icon: Clock3, caption: "Status: Ongoing", tone: "blue" as const },
    { title: "Completed projects", href: "/projects?status=Completed", metric: data.projects.completed, icon: CheckCircle2, caption: "Status: Completed", tone: "green" as const },
    { title: "Pending tasks", href: "/tasks?status=Pending", metric: data.tasks.pending, icon: Clock3, caption: "Status: Pending", tone: "amber" as const },
    { title: "Overdue tasks", href: "/tasks?filter=overdue", metric: data.tasks.overdue, icon: AlertTriangle, caption: "Past due and not completed", tone: "red" as const },
    ...(!desktop ? [
      { title: "Completed tasks", href: "/tasks?status=Completed", metric: { available: data.tasks.available, error: data.tasks.error, value: data.tasks.error ? null : completedTasks }, icon: CheckCircle2, caption: "Status: Completed", tone: "green" as const },
      { title: "Expense records", href: canOpenFinance ? "/finance" : undefined, metric: data.expenses.count, icon: Receipt, caption: "Recorded expenses", tone: "navy" as const },
    ] : []),
    { title: "Recorded expenses", href: canOpenFinance ? "/finance" : undefined, metric: data.expenses.total, icon: Receipt, caption: `${metricLabel(data.expenses.count)} expense records`, tone: "navy" as const, format: formatAmount },
  ];
  const categoryData = useMemo(() => prepareCategoryBreakdown(data.expenses.categoryBreakdown), [data.expenses.categoryBreakdown]);
  const performanceData = data.performance.months.slice(-monthRange).map((row) => ({ ...row, label: new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(new Date(`${row.month}T00:00:00Z`)) }));
  const pendingTasks = data.tasks.pending.value ?? 0;
  const overdueTasks = data.tasks.overdue.value ?? 0;
  const taskTotal = data.tasks.statusDistribution.reduce((sum, row) => sum + row.value, 0);
  const hasKpis = kpis.some(({ metric }) => metric.available);
  const tasksTodayLabel = data.tasks.available ? "Due in the next 7 days" : "Task access unavailable";

  return (
    <div className="app-page space-y-7">
      <section className="flex items-start justify-between gap-3 sm:items-center sm:gap-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-blue-700">Workspace overview</p>
          <h1 className="app-page-title mt-1">Welcome back, {identity.displayName || "User"}</h1>
          <p className="app-page-description">Project, task and expense performance visible to your account.</p>
        </div>
        {canCreateProjects && <Link href="/projects" aria-label="Create a project" className="app-button app-button-primary shrink-0 self-start px-3 text-xs sm:self-auto sm:text-sm"><BriefcaseBusiness size={16} aria-hidden="true" />{desktop ? "Create a project" : "Create"}</Link>}
      </section>

      {hasKpis ? <section aria-label="Business summary" className="grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4">
        {kpis.map((kpi) => <MetricCard key={kpi.title} {...kpi} />)}
      </section> : <section className="app-card p-6"><p className="text-sm font-semibold text-slate-800">Dashboard metrics are unavailable</p><p className="mt-1 text-sm text-slate-500">Your current role does not have access to the supported summary data.</p></section>}

      {(data.projects.available || data.expenses.available) && <section aria-label="Project performance over time" className="app-card min-w-0 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-sm font-bold text-slate-900">Project performance over time</h2><p className="mt-1 text-xs text-slate-500">Projects created and recorded expenses by month.</p></div><label className="text-xs font-semibold text-slate-600">Date range <select value={monthRange} onChange={(event) => setMonthRange(Number(event.target.value) as 3 | 6 | 12)} className="ml-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5"><option value={3}>3 months</option><option value={6}>6 months</option><option value={12}>12 months</option></select></label></div>
        {data.performance.error || performanceData.every((row) => row.projects === 0 && row.expenses === 0) ? <ChartEmpty error={data.performance.error} emptyText="No projects were created or expenses recorded in this date range." /> : <div role="img" aria-label="Monthly project count and expense amount" className="h-64 min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={performanceData} margin={{ top: 8, right: 12, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 11 }} /><YAxis yAxisId="projects" allowDecimals={false} tick={{ fontSize: 10 }} /><YAxis yAxisId="expenses" orientation="right" tick={{ fontSize: 10 }} tickFormatter={(value: number) => formatAmount(value)} /><Tooltip formatter={(value, name) => name === "Expenses" ? formatAmount(Number(value)) : Number(value)} /><Legend /><Line yAxisId="projects" type="monotone" dataKey="projects" name="Projects" stroke="var(--app-brand-600)" strokeWidth={2} dot={false} /><Line yAxisId="expenses" type="monotone" dataKey="expenses" name="Expenses" stroke="#d08a37" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>}
      </section>}

      <section aria-label="Data visualizations" className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        {data.projects.available && <ChartCard title="Project status" description="Visible projects grouped by current status.">
          {data.projects.statusError || data.projects.statusDistribution.every(({ value }) => value === 0)
            ? <ChartEmpty error={data.projects.statusError} emptyText="Project status data will appear when projects are available." />
            : <><div role="img" aria-label="Project status distribution chart" className="h-60 w-full"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.projects.statusDistribution} dataKey="value" nameKey="name" innerRadius={55} outerRadius={83} paddingAngle={2}>{data.projects.statusDistribution.map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}</Pie><Tooltip /><Legend verticalAlign="bottom" height={38} wrapperStyle={{ fontSize: "11px" }} /></PieChart></ResponsiveContainer></div><div className="mt-2 flex flex-wrap gap-2">{data.projects.statusDistribution.filter(({ value }) => value > 0).map(({ name, value }) => <Link key={name} href={`/projects?status=${encodeURIComponent(name)}`} className="rounded-lg bg-slate-50 px-2 py-1 text-xs text-blue-700 hover:bg-blue-50">{name}: {value}</Link>)}</div></>}
        </ChartCard>}

        {data.expenses.available && <ChartCard title="Expenses by category" description="Recorded amounts across projects you can access.">
          {data.expenses.error || categoryData.length === 0
            ? <ChartEmpty error={data.expenses.error} emptyText="Expense categories will appear when expenses are recorded." />
            : <><div role="img" aria-label="Expense amounts by category chart" className="w-full" style={{ height: Math.max(220, categoryData.length * 38) }}><ResponsiveContainer width="100%" height="100%"><BarChart data={categoryData} layout="vertical" margin={{ top: 4, right: 12, bottom: 4, left: 8 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} /><YAxis type="category" dataKey="name" width={82} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} /><Tooltip formatter={(value) => formatAmount(Number(value))} /><Bar dataKey="value" name="Amount" fill="var(--app-brand-600)" radius={[0, 5, 5, 0]} maxBarSize={22} /></BarChart></ResponsiveContainer></div>{canOpenFinance && <div className="mt-2 flex flex-wrap gap-2">{data.expenses.categoryBreakdown.slice(0, 6).map(({ name }) => <Link key={name} href={`/finance?category=${encodeURIComponent(name)}`} className="rounded-lg bg-slate-50 px-2 py-1 text-xs text-blue-700 hover:bg-blue-50">View {name}</Link>)}</div>}</>}
        </ChartCard>}

        {data.tasks.available && <ChartCard title="Task progress" description="Tasks for projects visible to your account.">
          {!data.tasks.error && <div className="mb-3"><div className="flex flex-wrap gap-3 text-xs font-semibold"><Link href="/tasks?status=Completed" className="text-emerald-700">Completed {completedTasks}</Link><Link href="/tasks?status=Pending" className="text-amber-700">Pending {pendingTasks}</Link><Link href="/tasks?filter=overdue" className="text-rose-700">Overdue {overdueTasks}</Link></div><div role="progressbar" aria-label="Completed tasks" aria-valuenow={completedTasks} aria-valuemin={0} aria-valuemax={taskTotal} className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-emerald-500" style={{ width: `${taskTotal ? completedTasks / taskTotal * 100 : 0}%` }} /></div></div>}
          {data.tasks.error || data.tasks.statusDistribution.every(({ value }) => value === 0)
            ? <ChartEmpty error={data.tasks.error} emptyText="Task status data will appear when tasks are available." />
            : <div role="img" aria-label="Task status overview chart" className="h-60 w-full"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.tasks.statusDistribution} margin={{ top: 8, right: 12, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} /><Tooltip /><Bar dataKey="value" name="Tasks" fill="var(--app-brand-500)" radius={[5, 5, 0, 0]} maxBarSize={42} /></BarChart></ResponsiveContainer></div>}
        </ChartCard>}
      </section>

      {data.projects.available && <section aria-label="Recent projects" className="min-w-0">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-1">
          <div><h2 className="text-base font-bold text-slate-900">Recent projects</h2><p className="mt-1 text-xs text-slate-500">Latest projects visible to your account</p></div>
          <Link href="/projects" className="rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50">View projects <span aria-hidden="true">→</span></Link>
        </div>
        {data.projects.customerLookupError && <p role="status" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Some customer names are unavailable under your current access.</p>}
        <ProjectTable projects={data.projects.recent} onSelectProject={selectProject} loadError={data.projects.recentError} />
      </section>}

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {data.tasks.available && <section aria-labelledby="overdue-tasks-heading" className="app-card min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-3"><div><h2 id="overdue-tasks-heading" className="text-sm font-bold text-slate-900">Overdue tasks</h2><p className="mt-1 text-xs text-slate-500">Past-due tasks that are not completed</p></div><span className="rounded-xl bg-rose-50 p-2 text-rose-700"><AlertTriangle size={17} aria-hidden="true" /></span></div>
          {data.tasks.error ? <ChartEmpty error emptyText="Overdue task details could not be loaded." /> : <TaskRows tasks={data.tasks.overdueItems} overdue emptyText="No overdue tasks." />}
          {data.tasks.projectLookupError && <p role="status" className="mt-2 text-xs text-amber-700">Some project names are unavailable.</p>}
          <Link href="/tasks" className="mt-3 inline-flex rounded-lg px-2 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Open tasks <span className="ml-1" aria-hidden="true">→</span></Link>
        </section>}

        {data.tasks.available && <section aria-labelledby="upcoming-tasks-heading" className="app-card min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-3"><div><h2 id="upcoming-tasks-heading" className="text-sm font-bold text-slate-900">Upcoming tasks</h2><p className="mt-1 text-xs text-slate-500">{tasksTodayLabel}</p></div><span className="rounded-xl bg-blue-50 p-2 text-blue-700"><Clock3 size={17} aria-hidden="true" /></span></div>
          {data.tasks.error ? <ChartEmpty error emptyText="Upcoming task details could not be loaded." /> : <TaskRows tasks={data.tasks.upcoming} emptyText="No tasks due in the next 7 days." />}
          {data.tasks.projectLookupError && <p role="status" className="mt-2 text-xs text-amber-700">Some project names are unavailable.</p>}
          <Link href="/tasks" className="mt-3 inline-flex rounded-lg px-2 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Open tasks <span className="ml-1" aria-hidden="true">→</span></Link>
        </section>}
      </section>

      <section aria-labelledby="recent-activity-heading" className="app-card">
        <div className="border-b border-slate-100 p-4 sm:p-5"><h2 id="recent-activity-heading" className="text-sm font-bold text-slate-900">Recent activity</h2><p className="mt-1 text-xs text-slate-500">Record creation and event dates from data you can access.</p></div>
        {!data.activity.available ? <p className="px-5 py-8 text-sm text-slate-500">Activity data is unavailable for your current permissions.</p>
          : data.activity.items.length === 0 ? <p className="px-5 py-8 text-sm text-slate-500">{data.activity.error ? "Activity data could not be loaded." : "No recent activity is recorded in the data available to your account."}</p>
            : <ul className="divide-y divide-slate-100 px-4 sm:px-5">{data.activity.items.map((activity) => <li key={activity.id} className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4"><div className="flex min-w-0 items-start gap-3"><span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700"><CheckCircle2 size={16} aria-hidden="true" /></span><div className="min-w-0"><p className="text-sm font-semibold text-slate-800">{activity.title}</p><p className="mt-0.5 break-words text-xs text-slate-500 sm:truncate">{activity.detail}</p></div></div><time dateTime={activity.occurredAt} className="ml-11 shrink-0 text-xs text-slate-500 sm:ml-0 sm:pt-1">{formatDate(activity.occurredAt, activity.occurredAt.includes("T"))}</time></li>)}</ul>}
        {data.activity.error && data.activity.items.length > 0 && <p role="status" className="border-t border-amber-100 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-800">Some activity sources could not be loaded; the entries shown are partial.</p>}
      </section>

      {data.projects.available && data.projects.total.error && <p role="alert" className="app-feedback app-feedback-error">Project summary data could not be loaded. <button type="button" onClick={() => router.refresh()} className="font-semibold underline">Retry</button></p>}
      {data.expenses.available && data.expenses.error && <p role="status" className="app-feedback app-feedback-warning">Expense totals may be unavailable because some expense records could not be read.</p>}
      <footer className="border-t border-slate-200 pt-5 text-center text-xs text-slate-400">Gridline Technologies — Infra Partner</footer>
    </div>
  );
}
