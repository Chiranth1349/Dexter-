import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, ArrowLeft, BriefcaseBusiness, CheckCircle2, CircleDollarSign, ClipboardList, MapPin, Users } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";
import { StatusBadge } from "@/components/dashboard/project-table";

export type Project360Data = {
  project: { id: string; project_code: string | null; name: string; customer_id: string | null; description: string | null; status: string | null; start_date: string | null; end_date: string | null; estimated_cost: number | string | null; created_at: string | null };
  customer: { id: string; name: string; company_name: string | null; contact_person: string | null; email: string | null; phone: string | null } | null;
  members: { id: string; name: string }[];
  tasks: { id: string; title: string; status: string | null; due_date: string | null; assigned_to: string | null; assigned_to_name: string | null; created_at: string | null }[];
  visits: { id: string; visit_date: string; observations: string | null; work_completed: string | null; issues: string | null; visited_by: string | null; visited_by_name: string | null }[];
  expenses: { id: string; description: string; amount: number | string; expense_date: string; category: string | null; recorded_by: string | null; recorded_by_name: string | null }[];
  access: { tasks: boolean; visits: boolean; expenses: boolean };
  canOpenFinance: boolean;
  errors: { tasks: boolean; visits: boolean; expenses: boolean; members: boolean; core: boolean };
  referenceDate: string;
};

export function Project360({ data }: { data: Project360Data }) {
  const { project } = data;
  const actualExpenses = data.expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const estimatedCost = project.estimated_cost === null ? null : Number(project.estimated_cost);
  const completedTasks = data.tasks.filter((task) => task.status === "Completed").length;
  const overdueTasks = data.tasks.filter((task) => isOverdue(task.due_date, data.referenceDate) && task.status !== "Completed");
  const alerts = buildAlerts(data);

  return <div className="app-page space-y-6">
    <Link href="/projects" className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><ArrowLeft size={16} />Back to projects</Link>
    <section className="app-module-header">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">{project.project_code || "Project workspace"}</p><PageHeading title={project.name} description={project.description || "Integrated project operations and financial overview."} /></div>
      <StatusBadge status={project.status || "Unspecified"} />
    </section>

    {data.errors.core && <p role="alert" className="app-feedback app-feedback-warning">Some core project records could not be loaded. Available sections remain visible.</p>}

    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Project management summary">
      <Summary icon={ClipboardList} label="Task completion" value={data.access.tasks ? data.errors.tasks ? "Unavailable" : `${completedTasks} / ${data.tasks.length}` : "Restricted"} detail={data.access.tasks && !data.errors.tasks ? `${overdueTasks.length} overdue` : ""} />
      <Summary icon={CircleDollarSign} label="Recorded expenses" value={data.access.expenses ? data.errors.expenses ? "Unavailable" : money(actualExpenses) : "Restricted"} detail={estimatedCost === null ? "No estimated cost" : `Estimate: ${money(estimatedCost)}`} />
    </section>

    <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <div className="space-y-6">
        <Card title="Project overview" icon={BriefcaseBusiness}>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Detail label="Customer" value={data.customer?.name || (project.customer_id ? "Customer unavailable" : "No customer associated")} /><Detail label="Start date" value={date(project.start_date)} /><Detail label="End date" value={date(project.end_date)} /><Detail label="Estimated project cost" value={estimatedCost === null ? "Not provided" : money(estimatedCost)} /><Detail label="Actual recorded expenses" value={data.access.expenses ? data.errors.expenses ? "Unavailable" : money(actualExpenses) : "Restricted"} /><Detail label="Created" value={date(project.created_at)} /></dl>
          {data.customer && <div className="mt-5 min-w-0 rounded-xl border border-slate-200 p-4"><p className="break-words font-semibold text-slate-900">{data.customer.company_name || data.customer.name}</p><p className="mt-1 break-words text-sm text-slate-500">{[data.customer.contact_person, data.customer.email, data.customer.phone].filter(Boolean).join(" · ") || "No contact details"}</p></div>}
        </Card>

        <Card title="Tasks and deadlines" icon={ClipboardList} action={<Link href="/tasks" className="text-xs font-semibold text-blue-700">Open tasks</Link>}>
          {!data.access.tasks ? <Restricted /> : data.errors.tasks ? <LoadFailure /> : data.tasks.length === 0 ? <Empty text="No tasks are associated with this project." /> : <div className="divide-y divide-slate-100">{data.tasks.slice(0, 12).map((task) => <div key={task.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold text-slate-900">{task.title}</p><p className="text-xs text-slate-500">{task.assigned_to_name || "Unassigned"}</p></div><div className="flex items-center gap-2"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${isOverdue(task.due_date, data.referenceDate) && task.status !== "Completed" ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-700"}`}>{task.due_date ? date(task.due_date) : "No deadline"}</span><span className="text-xs font-semibold text-slate-600">{task.status || "Pending"}</span></div></div>)}</div>}
        </Card>

        <Card title="Site visit history" icon={MapPin} action={<Link href="/site-visits" className="text-xs font-semibold text-blue-700">Open visits</Link>}>
          {!data.access.visits ? <Restricted /> : data.errors.visits ? <LoadFailure /> : data.visits.length === 0 ? <Empty text="No site visits are recorded for this project." /> : <div className="space-y-3">{data.visits.slice(0, 8).map((visit) => <article key={visit.id} className="min-w-0 rounded-xl border border-slate-200 p-4"><div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-3"><p className="font-semibold text-slate-900">{date(visit.visit_date)}</p><p className="break-words text-xs text-slate-500">{visit.visited_by_name || "Team member"}</p></div><p className="mt-2 break-words text-sm text-slate-600">{visit.work_completed || visit.observations || "No visit notes recorded."}</p>{visit.issues && <p className="mt-2 break-words text-sm text-amber-700">Issue: {visit.issues}</p>}</article>)}</div>}
        </Card>

        <Card title="Project expenses" icon={CircleDollarSign} action={data.canOpenFinance && <Link href="/finance" className="text-xs font-semibold text-blue-700">Open expenses</Link>}>
          {!data.access.expenses ? <Restricted /> : data.errors.expenses ? <LoadFailure /> : data.expenses.length === 0 ? <Empty text="No expenses are recorded for this project." /> : <><div className="mb-4 grid gap-3 sm:grid-cols-2"><Metric label="Actual recorded expenditure" value={money(actualExpenses)} /><Metric label="Estimated project cost" value={estimatedCost === null ? "Not provided" : money(estimatedCost)} /></div><div className="divide-y divide-slate-100">{data.expenses.slice(0, 10).map((expense) => <div key={expense.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"><div className="min-w-0"><p className="break-words font-semibold text-slate-900">{expense.description}</p><p className="text-xs text-slate-500">{expense.category || "Uncategorized"} · {date(expense.expense_date)}</p></div><p className="shrink-0 font-semibold text-slate-900">{money(Number(expense.amount))}</p></div>)}</div></>}
        </Card>

      </div>

      <aside className="space-y-6">
        <Card title="Operational alerts" icon={AlertTriangle}>
          {alerts.length === 0 && data.errors.tasks ? <LoadFailure /> : alerts.length === 0 ? <div className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 size={17} />No current project alerts.</div> : <div className="space-y-3">{alerts.map((alert) => <div key={alert.id} className={`rounded-xl border p-3 ${alert.level === "urgent" ? "border-rose-200 bg-rose-50" : "border-amber-200 bg-amber-50"}`}><p className={`text-sm font-semibold ${alert.level === "urgent" ? "text-rose-800" : "text-amber-800"}`}>{alert.title}</p><p className="mt-1 text-xs text-slate-600">{alert.detail}</p></div>)}</div>}
        </Card>
        <Card title="Project team" icon={Users}>
          {data.errors.members ? <LoadFailure /> : data.members.length === 0 ? <Empty text="No project members are assigned." /> : <ul className="space-y-2">{data.members.map((member) => <li key={member.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800">{initials(member.name)}</span><span className="text-sm font-semibold text-slate-800">{member.name}</span></li>)}</ul>}
        </Card>
      </aside>
    </section>
  </div>;
}

function buildAlerts(data: Project360Data) {
  const alerts: { id: string; title: string; detail: string; level: "urgent" | "warning" }[] = [];
  for (const task of data.tasks) if (task.status !== "Completed" && isOverdue(task.due_date, data.referenceDate)) alerts.push({ id: `task-${task.id}`, title: "Overdue task", detail: `${task.title} was due ${date(task.due_date)}.`, level: "urgent" });
  if (isWithin(data.project.end_date, data.referenceDate, 14)) alerts.push({ id: `project-${data.project.id}`, title: "Project deadline approaching", detail: `Project end date is ${date(data.project.end_date)}.`, level: "warning" });
  return alerts;
}

function Card({ title, icon: Icon, action, children }: { title: string; icon: typeof BriefcaseBusiness; action?: ReactNode; children: ReactNode }) { return <section className="app-card min-w-0 p-4 sm:p-5"><header className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-3"><h2 className="flex min-w-0 items-center gap-2 font-bold text-slate-900"><Icon size={18} className="shrink-0 text-blue-700" /><span className="break-words">{title}</span></h2>{action}</header>{children}</section>; }
function Summary({ icon: Icon, label, value, detail }: { icon: typeof BriefcaseBusiness; label: string; value: string; detail: string }) { return <div className="app-card min-w-0 p-4"><div className="flex items-start gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500"><Icon size={16} className="shrink-0" /><span className="break-words">{label}</span></div><p className="mt-3 break-words text-2xl font-bold text-slate-900">{value}</p><p className="mt-1 break-words text-xs text-slate-500">{detail}</p></div>; }
function Metric({ label, value }: { label: string; value: string }) { return <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 font-bold text-slate-900">{value}</p></div>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="min-w-0"><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm text-slate-900">{value}</dd></div>; }
function LoadFailure() { return <Unavailable title="Data unavailable" text="This section could not be loaded. Refresh the page to try again." />; }
function Restricted() { return <Unavailable title="Restricted" text="Your assigned role does not include access to this module." />; }
function Unavailable({ title, text }: { title: string; text: string }) { return <div className="rounded-xl border border-dashed border-slate-300 p-4"><p className="text-sm font-semibold text-slate-800">{title}</p><p className="mt-1 text-xs text-slate-500">{text}</p></div>; }
function Empty({ text }: { text: string }) { return <p className="py-5 text-center text-sm text-slate-500">{text}</p>; }
function isOverdue(value: string | null, reference: string) { return Boolean(value && value.slice(0, 10) < reference.slice(0, 10)); }
function isWithin(value: string | null, reference: string, days: number) { if (!value) return false; const difference = new Date(value).getTime() - new Date(reference).getTime(); return difference >= 0 && difference <= days * 86_400_000; }
function date(value: string | null) { if (!value) return "Not provided"; const parsed = new Date(value.includes("T") ? value : `${value}T00:00:00Z`); return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(parsed); }
function money(value: number) { return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(value); }
function initials(value: string) { return value.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "TM"; }
