"use client";
import Link from "next/link";
import { useMoney } from "@/components/settings/workspace-currency";
import type { ReactNode } from "react";
import { AlertTriangle, ArrowLeft, BriefcaseBusiness, CalendarClock, CheckCircle2, CircleDollarSign, ClipboardList, MapPin, Package, TrendingUp, Users } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";
import { StatusBadge } from "@/components/dashboard/project-table";

type Availability = "migration" | "error" | null;
type MaterialInfo = { id: string; material_code: string; name: string; unit: string; available_quantity: number; low_stock_threshold: number | string };
export type Project360Data = {
  project: { id: string; project_code: string | null; name: string; customer_id: string | null; description: string | null; status: string | null; start_date: string | null; end_date: string | null; estimated_cost: number | string | null; created_at: string | null };
  customer: { id: string; name: string; company_name: string | null; contact_person: string | null; email: string | null; phone: string | null } | null;
  members: { id: string; name: string }[];
  tasks: { id: string; title: string; status: string | null; due_date: string | null; assigned_to: string | null; assigned_to_name: string | null; created_at: string | null }[];
  visits: { id: string; visit_date: string; observations: string | null; work_completed: string | null; issues: string | null; visited_by: string | null; visited_by_name: string | null }[];
  expenses: { id: string; description: string; amount: number | string; expense_date: string; category: string | null; recorded_by: string | null; recorded_by_name: string | null }[];
  opportunities: { id: string; opportunity_number: string; title: string; stage: string; estimated_value: number | string; probability: number; expected_close_date: string | null; owner_id: string; archived_at: string | null }[];
  quotations: { id: string; quotation_number: string; title: string; status: string; valid_until: string; grand_total: number | string }[];
  releases: { sales: boolean; quotations: boolean; tenders: boolean; materials: boolean };
  tenders: { id: string; tender_number: string; title: string; status: string; submission_deadline: string; estimated_amount: number | string; quoted_amount: number | string; customer_id: string | null }[];
  movements: { id: string; movement_type: string; quantity: number | string; unit_cost: number | string; notes: string | null; occurred_at: string; material: MaterialInfo | null }[];
  materialAllocations: { issue_transaction_id: string; issued: number | string; consumed: number | string; returned: number | string; remaining: number | string; material: MaterialInfo | null }[];
  materialRequests: { id: string; requested_quantity: number | string; approved_quantity: number | string | null; status: string; needed_by: string | null; notes: string | null; created_at: string; material: MaterialInfo | null }[];
  lowStockMaterials: MaterialInfo[];
  access: { customer: boolean; members: boolean; quotations: boolean; balances: boolean; tasks: boolean; visits: boolean; expenses: boolean; sales: boolean; tenders: boolean; materials: boolean };
  canOpenFinance: boolean;
  errors: { tasks: boolean; visits: boolean; expenses: boolean; members: boolean; core: boolean; customer: boolean; sales: Availability; quotations: Availability; tenders: Availability; materials: Availability; inventoryMembership: boolean; materialAllocations: Availability; materialLookup: Availability; balances: Availability; materialRequests: Availability };
  referenceDate: string;
};

export function Project360({ data }: { data: Project360Data }) {
  const money = useMoney();
  const { project } = data;
  const actualExpenses = data.expenses.reduce((sum, expense) => sum + Number(expense.amount || 0), 0);
  const estimatedCost = project.estimated_cost === null ? null : Number(project.estimated_cost);
  const completedTasks = data.tasks.filter((task) => task.status === "Completed").length;
  const overdueTasks = data.tasks.filter((task) => isOverdue(task.due_date, data.referenceDate) && task.status !== "Completed");
  const alerts = buildAlerts(data);
  const inventoryIncomplete = Boolean(data.errors.inventoryMembership || data.errors.materials || data.errors.materialRequests ||
    data.errors.materialAllocations || data.errors.materialLookup || data.errors.balances);
  const alertsIncomplete = Boolean(data.errors.tasks || data.errors.sales || data.errors.quotations || data.errors.tenders || inventoryIncomplete);
  const activityIncomplete = Boolean(data.errors.tasks || data.errors.visits || data.errors.expenses ||
    data.errors.inventoryMembership || data.errors.materials || data.errors.materialRequests);
  const activity = [
    ...data.tasks.filter(row => row.created_at).map(row => ({ id: `task-${row.id}`, at: row.created_at!, label: `Task created: ${row.title}` })),
    ...data.visits.map(row => ({ id: `visit-${row.id}`, at: row.visit_date, label: "Site visit recorded" })),
    ...data.expenses.map(row => ({ id: `expense-${row.id}`, at: row.expense_date, label: `Expense: ${row.description}` })),
    ...data.movements.map(row => ({ id: `movement-${row.id}`, at: row.occurred_at, label: `${row.movement_type}: ${row.material?.name || "Material"}` })),
    ...data.materialRequests.map(row => ({ id: `request-${row.id}`, at: row.created_at, label: `Material requested: ${row.material?.name || "Material"}` })),
  ].filter(row => Number.isFinite(Date.parse(row.at)))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.id.localeCompare(b.id)).slice(0, 10);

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
      {data.releases.sales && <Summary icon={TrendingUp} label="Active opportunities" value={!data.access.sales ? "Restricted" : data.errors.sales ? "Unavailable" : String(data.opportunities.filter(item => !item.archived_at && !["Won", "Lost"].includes(item.stage)).length)} detail="Project-linked pipeline" />}
      {data.releases.materials && <Summary icon={Package} label="Material activity" value={data.errors.inventoryMembership ? "Unavailable" : !data.access.materials ? "Restricted" : data.errors.materials ? "Unavailable" : String(data.movements.length)} detail={data.access.materials && data.access.balances && !data.errors.balances && !data.errors.materialLookup ? `${data.lowStockMaterials.length} low-stock items` : ""} />}
    </section>

    <section className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
      <div className="space-y-6">
        <Card title="Project overview" icon={BriefcaseBusiness}>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><Detail label="Customer" value={!project.customer_id ? "No customer associated" : !data.access.customer ? "Restricted" : data.customer?.name || "Customer unavailable"} /><Detail label="Start date" value={date(project.start_date)} /><Detail label="End date" value={date(project.end_date)} /><Detail label="Estimated project cost" value={estimatedCost === null ? "Not provided" : money(estimatedCost)} /><Detail label="Actual recorded expenses" value={data.access.expenses ? data.errors.expenses ? "Unavailable" : money(actualExpenses) : "Restricted"} /><Detail label="Created" value={date(project.created_at)} /></dl>
          {data.customer && <div className="mt-5 min-w-0 rounded-xl border border-slate-200 p-4"><p className="break-words font-semibold text-slate-900">{data.customer.company_name || data.customer.name}</p><p className="mt-1 break-words text-sm text-slate-500">{[data.customer.contact_person, data.customer.email, data.customer.phone].filter(Boolean).join(" · ") || "No contact details"}</p></div>}
        </Card>

        <Card title="Tasks and deadlines" icon={ClipboardList} action={data.access.tasks && <Link href={`/tasks?project=${encodeURIComponent(project.id)}`} className="text-xs font-semibold text-blue-700">Open tasks</Link>}>
          {!data.access.tasks ? <Restricted /> : data.errors.tasks ? <LoadFailure /> : data.tasks.length === 0 ? <Empty text="No tasks are associated with this project." /> : <div className="divide-y divide-slate-100">{data.tasks.slice(0, 12).map((task) => <div key={task.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold text-slate-900">{task.title}</p><p className="text-xs text-slate-500">{task.assigned_to_name || "Unassigned"}</p></div><div className="flex items-center gap-2"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${isOverdue(task.due_date, data.referenceDate) && task.status !== "Completed" ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-700"}`}>{task.due_date ? date(task.due_date) : "No deadline"}</span><span className="text-xs font-semibold text-slate-600">{task.status || "Pending"}</span></div></div>)}</div>}
        </Card>

        <Card title="Site visit history" icon={MapPin} action={data.access.visits && <Link href={`/site-visits?project=${encodeURIComponent(project.id)}`} className="text-xs font-semibold text-blue-700">Open visits</Link>}>
          {!data.access.visits ? <Restricted /> : data.errors.visits ? <LoadFailure /> : data.visits.length === 0 ? <Empty text="No site visits are recorded for this project." /> : <div className="space-y-3">{data.visits.slice(0, 8).map((visit) => <article key={visit.id} className="min-w-0 rounded-xl border border-slate-200 p-4"><div className="flex flex-col gap-1 sm:flex-row sm:justify-between sm:gap-3"><p className="font-semibold text-slate-900">{date(visit.visit_date)}</p><p className="break-words text-xs text-slate-500">{visit.visited_by_name || "Team member"}</p></div><p className="mt-2 break-words text-sm text-slate-600">{visit.work_completed || visit.observations || "No visit notes recorded."}</p>{visit.issues && <p className="mt-2 break-words text-sm text-amber-700">Issue: {visit.issues}</p>}</article>)}</div>}
        </Card>

        <Card title="Project expenses" icon={CircleDollarSign} action={data.canOpenFinance && <Link href={`/finance?project=${encodeURIComponent(project.id)}`} className="text-xs font-semibold text-blue-700">Open expenses</Link>}>
          {!data.access.expenses ? <Restricted /> : data.errors.expenses ? <LoadFailure /> : data.expenses.length === 0 ? <Empty text="No expenses are recorded for this project." /> : <><div className="mb-4 grid gap-3 sm:grid-cols-2"><Metric label="Actual recorded expenditure" value={money(actualExpenses)} /><Metric label="Estimated project cost" value={estimatedCost === null ? "Not provided" : money(estimatedCost)} /></div><div className="divide-y divide-slate-100">{data.expenses.slice(0, 10).map((expense) => <div key={expense.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"><div className="min-w-0"><p className="break-words font-semibold text-slate-900">{expense.description}</p><p className="text-xs text-slate-500">{expense.category || "Uncategorized"} · {date(expense.expense_date)}</p></div><p className="shrink-0 font-semibold text-slate-900">{money(Number(expense.amount))}</p></div>)}</div></>}
        </Card>

        {data.releases.sales && <OptionalCard title="Sales opportunities" icon={TrendingUp} access={data.access.sales} state={data.errors.sales} migrationText="Apply the Sales Opportunities migration to connect the project pipeline.">
          {data.opportunities.length === 0 ? <Empty text="No sales opportunities are associated with this project." /> : <div className="divide-y divide-slate-100">{data.opportunities.map((item) => <div key={item.id} className="flex items-center justify-between gap-4 py-3"><div><p className="font-semibold text-slate-900">{item.title}</p><p className="text-xs text-slate-500">{item.opportunity_number} · {item.stage}{item.archived_at ? " · Archived" : ""}</p></div><div className="text-right"><p className="font-semibold text-slate-900">{money(Number(item.estimated_value))}</p><p className="text-xs text-slate-500">{item.probability}% probability</p></div></div>)}</div>}
        </OptionalCard>}

        {data.releases.quotations && <OptionalCard title="Quotations" icon={BriefcaseBusiness} access={data.access.quotations}
          state={data.errors.quotations} migrationText="The Quotations migration is required before linked quotations can be shown.">
          {data.quotations.length === 0 ? <Empty text="No visible quotations link directly to this project." /> :
            <div className="divide-y divide-slate-100">{data.quotations.map(item => <div key={item.id} className="flex flex-wrap justify-between gap-2 py-3">
              <div><p className="font-semibold">{item.title}</p><p className="text-xs text-slate-500">{item.quotation_number} · {item.status} · Valid until {date(item.valid_until)}</p></div>
              <p className="font-semibold">{money(Number(item.grand_total))}</p>
            </div>)}</div>}
        </OptionalCard>}

        {data.releases.tenders && <OptionalCard title="Tenders" icon={CalendarClock} access={data.access.tenders} state={data.errors.tenders} migrationText="The Tender project relationship migration is required before project-linked tenders can be shown.">
          {data.tenders.length === 0 ? <Empty text="No tenders are associated with this project." /> : <div className="divide-y divide-slate-100">{data.tenders.map((item) => <div key={item.id} className="flex items-center justify-between gap-4 py-3"><div><p className="font-semibold text-slate-900">{item.title}</p><p className="text-xs text-slate-500">{item.tender_number} · {item.status}</p></div><div className="text-right"><p className="text-sm font-semibold text-slate-900">{dateTime(item.submission_deadline)}</p><p className="text-xs text-slate-500">Submission deadline</p></div></div>)}</div>}
        </OptionalCard>}

        {data.releases.materials && <OptionalCard title="Materials, allocations and consumption" icon={Package} access={data.access.materials || data.errors.inventoryMembership} state={data.errors.inventoryMembership ? "error" : null} migrationText="Apply the Materials and Inventory migration to connect stock activity.">
          {inventoryIncomplete && <p role="status" className="app-feedback app-feedback-warning mb-4">Some inventory sources are unavailable. Available records are shown below.</p>}
          {data.errors.materialRequests && <SourceFailure label="Material requests" state={data.errors.materialRequests} />}
          {data.errors.materialAllocations && <SourceFailure label="Project allocation balances" state={data.errors.materialAllocations} />}
          {data.access.balances && data.errors.balances && <SourceFailure label="Warehouse balances" state={data.errors.balances} />}
          {!data.errors.materialRequests && data.materialRequests.length === 0 && <Empty text="No visible material requests for this project." />}
          {data.materialRequests.length > 0 && <><h4 className="text-sm font-semibold text-slate-800">Material requests</h4><div className="divide-y divide-slate-100">{data.materialRequests.map((request) => <div key={request.id} className="flex justify-between gap-4 py-3 text-sm"><span>{request.material?.name || "Material"}<small className="block text-slate-500">{request.status} · Needed {date(request.needed_by)}</small></span><span className="font-semibold">{request.requested_quantity} {request.material?.unit || "units"}</span></div>)}</div></>}
          {data.materialAllocations.length > 0 && <><h4 className="mt-4 text-sm font-semibold text-slate-800">Project allocation balances</h4>
            <ul className="divide-y divide-slate-100">{data.materialAllocations.map(row => <li key={row.issue_transaction_id} className="py-2 text-sm">
              {row.material?.name || "Material"} · {row.issued} issued · {row.consumed} consumed · {row.returned} returned · {row.remaining} remaining
            </li>)}</ul></>}
          {!data.errors.materialAllocations && data.materialAllocations.length === 0 && <Empty text="No visible stock allocations for this project." />}
          <h4 className="mt-4 text-sm font-semibold text-slate-800">Stock movements</h4>{data.errors.materials ? <SourceFailure label="Stock movements" state={data.errors.materials} /> : data.movements.length === 0 ? <Empty text="No project material movements are recorded." /> : <div className="divide-y divide-slate-100">{data.movements.map((movement) => <div key={movement.id} className="flex justify-between gap-4 py-3 text-sm"><span>{movement.material?.name || "Material"}<small className="block text-slate-500">{movement.movement_type} · {dateTime(movement.occurred_at)}</small></span><span className="font-semibold">{movement.quantity} {movement.material?.unit || "units"}</span></div>)}</div>}
        </OptionalCard>}
      </div>

      <aside className="space-y-6">
        <Card title="Recent project activity" icon={CalendarClock}>
          {activityIncomplete && <p role="status" className="app-feedback app-feedback-warning mb-3">Some activity sources could not be loaded.</p>}
          {activity.length ? <ul className="divide-y divide-slate-100">{activity.map(row => <li key={row.id} className="py-2 text-sm">
            <p className="break-words font-semibold">{row.label}</p><p className="text-xs text-slate-500">{date(row.at)}</p>
          </li>)}</ul> : activityIncomplete ? <LoadFailure /> : <Empty text="No visible project activity yet." />}
        </Card>
        <Card title="Operational alerts" icon={AlertTriangle}>
          {alertsIncomplete && alerts.length > 0 && <p role="status" className="app-feedback app-feedback-warning mb-3">Some alert sources are unavailable.</p>}
          {alerts.length === 0 && alertsIncomplete ? <LoadFailure /> : alerts.length === 0 ? <div className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 size={17} />No current project alerts.</div> : <div className="space-y-3">{alerts.map((alert) => <div key={alert.id} className={`rounded-xl border p-3 ${alert.level === "urgent" ? "border-rose-200 bg-rose-50" : "border-amber-200 bg-amber-50"}`}><p className={`text-sm font-semibold ${alert.level === "urgent" ? "text-rose-800" : "text-amber-800"}`}>{alert.title}</p><p className="mt-1 text-xs text-slate-600">{alert.detail}</p></div>)}</div>}
        </Card>
        <Card title="Project team" icon={Users}>
          {!data.access.members ? <Restricted /> : data.errors.members ? <LoadFailure /> : data.members.length === 0 ? <Empty text="No project members are assigned." /> : <ul className="space-y-2">{data.members.map((member) => <li key={member.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800">{initials(member.name)}</span><span className="text-sm font-semibold text-slate-800">{member.name}</span></li>)}</ul>}
        </Card>
      </aside>
    </section>
  </div>;
}

function buildAlerts(data: Project360Data) {
  const alerts: { id: string; title: string; detail: string; level: "urgent" | "warning" }[] = [];
  for (const task of data.tasks) if (task.status !== "Completed" && isOverdue(task.due_date, data.referenceDate)) alerts.push({ id: `task-${task.id}`, title: "Overdue task", detail: `${task.title} was due ${date(task.due_date)}.`, level: "urgent" });
  if (isWithin(data.project.end_date, data.referenceDate, 14)) alerts.push({ id: `project-${data.project.id}`, title: "Project deadline approaching", detail: `Project end date is ${date(data.project.end_date)}.`, level: "warning" });
  for (const item of data.opportunities) if (!item.archived_at && !["Won", "Lost"].includes(item.stage) && isWithin(item.expected_close_date, data.referenceDate, 14)) alerts.push({ id: `opportunity-${item.id}`, title: "Opportunity close date approaching", detail: `${item.title} is expected to close ${date(item.expected_close_date)}.`, level: "warning" });
  for (const item of data.quotations) if (["Draft", "Sent"].includes(item.status) && isWithin(item.valid_until, data.referenceDate, 7)) alerts.push({ id: `quotation-${item.id}`, title: "Quotation validity ending", detail: `${item.title} is valid until ${date(item.valid_until)}.`, level: "warning" });
  for (const tender of data.tenders) if (!["Won", "Lost", "Withdrawn"].includes(tender.status) && (isPast(tender.submission_deadline, data.referenceDate) || isWithin(tender.submission_deadline, data.referenceDate, 7))) alerts.push({ id: `tender-${tender.id}`, title: isPast(tender.submission_deadline, data.referenceDate) ? "Tender deadline passed" : "Tender deadline approaching", detail: `${tender.title} is due ${dateTime(tender.submission_deadline)}.`, level: isPast(tender.submission_deadline, data.referenceDate) ? "urgent" : "warning" });
  for (const request of data.materialRequests) if (["Pending", "Requested"].includes(request.status)) alerts.push({ id: `request-${request.id}`, title: "Pending material request", detail: `${request.material?.name || "Material"}: ${request.requested_quantity} ${request.material?.unit || "units"}.`, level: "warning" });
  for (const material of data.lowStockMaterials) alerts.push({ id: `stock-${material.id}`, title: "Low inventory", detail: `${material.name} has ${material.available_quantity} ${material.unit} available; threshold ${material.low_stock_threshold}.`, level: "warning" });
  return alerts;
}

function SourceFailure({ label, state }: { label: string; state: Exclude<Availability, null> }) {
  return <p className="py-2 text-sm text-slate-600">{label}: {state === "migration" ? "Migration required" : "Data unavailable"}.</p>;
}

function Card({ title, icon: Icon, action, children }: { title: string; icon: typeof BriefcaseBusiness; action?: ReactNode; children: ReactNode }) { return <section className="app-card min-w-0 p-4 sm:p-5"><header className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-3"><h2 className="flex min-w-0 items-center gap-2 font-bold text-slate-900"><Icon size={18} className="shrink-0 text-blue-700" /><span className="break-words">{title}</span></h2>{action}</header>{children}</section>; }
function OptionalCard({ title, icon, access, state, migrationText, children }: { title: string; icon: typeof BriefcaseBusiness; access: boolean; state: Availability; migrationText: string; children: ReactNode }) { return <Card title={title} icon={icon}>{!access ? <Restricted /> : state === "migration" ? <Unavailable title="Migration required" text={migrationText} /> : state === "error" ? <Unavailable title="Data unavailable" text="This module could not be loaded. Try again later." /> : children}</Card>; }
function Summary({ icon: Icon, label, value, detail }: { icon: typeof BriefcaseBusiness; label: string; value: string; detail: string }) { return <div className="app-card min-w-0 p-4"><div className="flex items-start gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500"><Icon size={16} className="shrink-0" /><span className="break-words">{label}</span></div><p className="mt-3 break-words text-2xl font-bold text-slate-900">{value}</p><p className="mt-1 break-words text-xs text-slate-500">{detail}</p></div>; }
function Metric({ label, value }: { label: string; value: string }) { return <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 font-bold text-slate-900">{value}</p></div>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="min-w-0"><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm text-slate-900">{value}</dd></div>; }
function LoadFailure() { return <Unavailable title="Data unavailable" text="This section could not be loaded. Refresh the page to try again." />; }
function Restricted() { return <Unavailable title="Restricted" text="Your assigned role does not include access to this module." />; }
function Unavailable({ title, text }: { title: string; text: string }) { return <div className="rounded-xl border border-dashed border-slate-300 p-4"><p className="text-sm font-semibold text-slate-800">{title}</p><p className="mt-1 text-xs text-slate-500">{text}</p></div>; }
function Empty({ text }: { text: string }) { return <p className="py-5 text-center text-sm text-slate-500">{text}</p>; }
function isOverdue(value: string | null, reference: string) { return Boolean(value && value.slice(0, 10) < reference.slice(0, 10)); }
function isPast(value: string | null, reference: string) { return Boolean(value && new Date(value).getTime() < new Date(reference).getTime()); }
function isWithin(value: string | null, reference: string, days: number) { if (!value) return false; const referenceDate = /^\d{4}-\d{2}-\d{2}$/.test(value) ? reference.slice(0, 10) : reference; const difference = new Date(value).getTime() - new Date(referenceDate).getTime(); return difference >= 0 && difference <= days * 86_400_000; }
function date(value: string | null) { if (!value) return "Not provided"; const parsed = new Date(value.includes("T") ? value : `${value}T00:00:00Z`); return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(parsed); }
function dateTime(value: string) { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(parsed); }
function initials(value: string) { return value.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "TM"; }
