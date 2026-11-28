"use client";
import { useMoney, useWorkspaceCurrency } from "@/components/settings/workspace-currency";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Receipt, Search, Trash2 } from "lucide-react";
import { Dialog } from "@/components/dashboard/dialog";
import { DirectoryToolbar } from "@/components/ui/directory-toolbar";
import { ModuleHeader } from "@/components/ui/module-header";
import { createExpense, deleteExpense, updateExpense, type ExpenseActionResult, type ExpenseInput } from "@/app/(workspace)/finance/actions";

export type ExpenseRecord = {
  id: string;
  project_id: string | null;
  description: string;
  amount: number | string;
  expense_date: string;
  category: string;
  recorded_by: string | null;
  project_name: string;
  recorded_by_name: string;
};
type ProjectOption = { id: string; name: string };
type Permissions = { create: boolean; update: boolean; delete: boolean };
type FormTarget = ExpenseRecord | null | undefined;

const controlClass = "app-control px-3 py-2.5 text-sm";

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

export function ExpenseList({ expenses, projects, loadError, projectLookupError, permissions, initialProject, initialCategory }: {
  expenses: ExpenseRecord[];
  projects: ProjectOption[];
  loadError: boolean;
  projectLookupError: boolean;
  initialProject?: string;
  initialCategory?: string;
  permissions: Permissions;
}) {
  const { currency } = useWorkspaceCurrency();
  const formatAmount = useMoney();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState(projects.some(project => project.id === initialProject) ? (initialProject ?? "all") : "all");
  const [categoryFilter, setCategoryFilter] = useState(expenses.some(expense => expense.category === initialCategory) ? (initialCategory ?? "all") : "all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selected, setSelected] = useState<ExpenseRecord | null>(null);
  const [formTarget, setFormTarget] = useState<FormTarget>(undefined);
  const [deletingExpense, setDeletingExpense] = useState<ExpenseRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [notice, setNotice] = useState("");
  const categories = useMemo(() => Array.from(new Set(expenses.map((expense) => expense.category).filter(Boolean))).sort((a, b) => a.localeCompare(b)), [expenses]);
  const filteredExpenses = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return expenses.filter((expense) => {
      const matchesText = !term || expense.description.toLocaleLowerCase().includes(term) || expense.category.toLocaleLowerCase().includes(term);
      return matchesText && (projectFilter === "all" || expense.project_id === projectFilter)
        && (categoryFilter === "all" || expense.category === categoryFilter)
        && (!dateFrom || expense.expense_date >= dateFrom) && (!dateTo || expense.expense_date <= dateTo);
    });
  }, [expenses, query, projectFilter, categoryFilter, dateFrom, dateTo]);

  function clearFilters() { setQuery(""); setProjectFilter("all"); setCategoryFilter("all"); setDateFrom(""); setDateTo(""); }
  function beginCreate() { setNotice(""); setFormError(""); setFormTarget(null); }
  function beginEdit(expense: ExpenseRecord) { setSelected(null); setNotice(""); setFormError(""); setFormTarget(expense); }
  function onRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, expense: ExpenseRecord) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(expense); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: ExpenseInput = {
      project_id: String(data.get("project_id") ?? ""),
      description: String(data.get("description") ?? ""),
      amount: String(data.get("amount") ?? ""),
      expense_date: String(data.get("expense_date") ?? ""),
      category: String(data.get("category") ?? ""),
    };
    setBusy(true); setFormError("");
    let result: ExpenseActionResult;
    try { result = formTarget ? await updateExpense(formTarget.id, values) : await createExpense(values); }
    catch { result = { ok: false, message: "The expense could not be saved. Please try again." }; }
    setBusy(false);
    if (!result.ok) { setFormError(result.message); return; }
    setNotice(formTarget ? "Expense was updated." : "Expense was created.");
    setFormTarget(undefined); router.refresh();
  }

  async function confirmDelete() {
    if (!deletingExpense) return;
    setBusy(true); setDeleteError("");
    let result: ExpenseActionResult;
    try { result = await deleteExpense(deletingExpense.id); }
    catch { result = { ok: false, message: "The expense could not be deleted. Please try again." }; }
    setBusy(false);
    if (!result.ok) { setDeleteError(result.message); return; }
    setNotice(`${deletingExpense.description} was deleted.`);
    setDeletingExpense(null); router.refresh();
  }

  return (
    <div className="app-page space-y-6">
      <ModuleHeader title="Expenses" description="Project expenses available to your account." countLabel="Expense count" count={loadError ? "—" : expenses.length} icon={Receipt} action={permissions.create ? { label: "Add expense", disabled: projects.length === 0, onClick: beginCreate } : undefined} />
      {notice && <p role="status" className="app-feedback app-feedback-success">{notice}</p>}
      {projectLookupError && <p role="status" className="app-feedback app-feedback-warning">Some recorder names could not be loaded. Expense records remain available.</p>}

      <section aria-label="Expense records" className="app-card">
        <DirectoryToolbar title="Expense directory" summary={loadError ? "Records are unavailable" : `Showing ${filteredExpenses.length} of ${expenses.length} expenses`}>
          <label className="app-filter-control relative"><span className="sr-only">Search expenses by description or category</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search expenses" className={`${controlClass} pl-9`} /></label>
          <label className="app-filter-control"><span className="sr-only">Filter expenses by project</span><select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)} className={controlClass}><option value="all">All projects</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className="app-filter-control"><span className="sr-only">Filter expenses by category</span><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className={controlClass}><option value="all">All categories</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
          <label className="app-filter-control text-xs text-slate-500"><span className="mb-1 block">From date</span><input aria-label="Filter expenses from date" type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} className={controlClass} /></label>
          <label className="app-filter-control text-xs text-slate-500"><span className="mb-1 block">To date</span><input aria-label="Filter expenses through date" type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} className={controlClass} /></label>
        </DirectoryToolbar>
        {loadError ? <div role="alert" className="px-5 py-14 text-center"><p className="text-sm font-semibold text-red-800">Expenses could not be loaded</p><p className="mt-1 text-xs text-slate-500">Please try loading the expense directory again.</p><button type="button" onClick={() => router.refresh()} className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Retry</button></div>
          : expenses.length === 0 ? <div className="px-5 py-14 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Receipt size={20} aria-hidden="true" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No expenses yet</p><p className="mt-1 text-xs text-slate-500">Expenses for projects available to your account will appear here.</p>{permissions.create && projects.length > 0 && <button type="button" onClick={beginCreate} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={16} aria-hidden="true" />Add the first expense</button>}</div>
            : filteredExpenses.length === 0 ? <div className="px-5 py-12 text-center"><p className="text-sm font-semibold text-slate-800">No matching expenses</p><p className="mt-1 text-xs text-slate-500">Try different search terms, projects, categories or dates.</p><button type="button" onClick={clearFilters} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Clear filters</button></div>
              : <div className="app-table-scroll" tabIndex={0} role="region" aria-label="Expense directory; scroll horizontally to view all columns"><table className="app-data-table w-full min-w-[900px] text-left text-sm"><thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr><th scope="col" className="px-5 py-3.5">Description</th><th scope="col" className="px-5 py-3.5">Project</th><th scope="col" className="px-5 py-3.5">Category</th><th scope="col" className="px-5 py-3.5">Date</th><th scope="col" className="px-5 py-3.5 text-right">Amount</th><th scope="col" className="px-5 py-3.5"><span className="sr-only">Actions</span></th></tr></thead><tbody>{filteredExpenses.map((expense) => <tr key={expense.id} tabIndex={0} aria-label={`${expense.description}, ${expense.category}, ${formatAmount(expense.amount)}. Open expense details.`} onClick={() => setSelected(expense)} onKeyDown={(event) => onRowKeyDown(event, expense)} className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50 focus-visible:bg-blue-50 focus-visible:outline-none"><td className="max-w-xs px-5 py-4 font-semibold text-slate-900"><p className="truncate">{expense.description}</p></td><td className="px-5 py-4 text-slate-600">{expense.project_name}</td><td className="px-5 py-4 text-slate-600">{expense.category}</td><td className="px-5 py-4 text-slate-600">{formatDate(expense.expense_date)}</td><td className="px-5 py-4 text-right font-semibold tabular-nums text-slate-800">{formatAmount(expense.amount)}</td><td className="px-5 py-4"><div className="flex justify-end gap-1">{permissions.update && <button type="button" aria-label={`Edit expense ${expense.description}`} onClick={(event) => { event.stopPropagation(); beginEdit(expense); }} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Pencil size={16} aria-hidden="true" /></button>}{permissions.delete && <button type="button" aria-label={`Delete expense ${expense.description}`} onClick={(event) => { event.stopPropagation(); setDeleteError(""); setDeletingExpense(expense); }} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"><Trash2 size={16} aria-hidden="true" /></button>}</div></td></tr>)}</tbody></table></div>}
      </section>

      {formTarget !== undefined && <Dialog title={formTarget ? "Edit expense" : "Add expense"} onClose={() => !busy && setFormTarget(undefined)} size="large"><form onSubmit={save} className="space-y-4">
        {formError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">{formError}</p>}
        <label className="block text-sm font-semibold text-slate-700">Description <span className="text-red-600">*</span><input name="description" required defaultValue={formTarget?.description ?? ""} className={`${controlClass} mt-1.5`} /></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold text-slate-700">Project <span className="text-red-600">*</span><select name="project_id" required defaultValue={formTarget?.project_id ?? ""} className={`${controlClass} mt-1.5`}><option value="" disabled>Select a project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className="text-sm font-semibold text-slate-700">Category <span className="text-red-600">*</span><input name="category" required defaultValue={formTarget?.category ?? ""} placeholder="e.g. Travel, Materials" className={`${controlClass} mt-1.5`} /></label></div>
        <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold text-slate-700">Amount ({currency}) <span className="text-red-600">*</span><input name="amount" required type="number" min="0" step="any" inputMode="decimal" defaultValue={formTarget ? String(formTarget.amount) : ""} className={`${controlClass} mt-1.5`} /></label><label className="text-sm font-semibold text-slate-700">Expense date <span className="text-red-600">*</span><input name="expense_date" required type="date" defaultValue={formTarget?.expense_date ?? new Date().toISOString().slice(0, 10)} className={`${controlClass} mt-1.5`} /></label></div>
        {formTarget && <p className="text-xs text-slate-500">Recorded by: {formTarget.recorded_by_name}. The original recorder is retained when editing.</p>}
        <div className="app-form-actions"><button type="button" disabled={busy} onClick={() => setFormTarget(undefined)} className="app-button app-button-secondary">Cancel</button><button type="submit" disabled={busy || projects.length === 0} className="app-button app-button-primary">{busy ? "Saving…" : formTarget ? "Save changes" : "Add expense"}</button></div>
      </form></Dialog>}

      {selected && <Dialog title="Expense details" onClose={() => setSelected(null)} size="large"><div className="space-y-5"><div className="grid gap-4 sm:grid-cols-2"><Detail label="Description" value={selected.description} /><Detail label="Project" value={selected.project_name} /><Detail label="Category" value={selected.category} /><Detail label="Expense date" value={formatDate(selected.expense_date)} /><Detail label="Amount" value={formatAmount(selected.amount)} /><Detail label="Recorded by" value={selected.recorded_by_name} /></div><div className="app-form-actions">{permissions.update && <button type="button" onClick={() => beginEdit(selected)} className="app-button app-button-primary">Edit expense</button>}{permissions.delete && <button type="button" onClick={() => { setSelected(null); setDeletingExpense(selected); setDeleteError(""); }} className="app-button app-button-danger">Delete</button>}</div></div></Dialog>}

      {deletingExpense && <Dialog title="Delete expense?" onClose={() => !busy && setDeletingExpense(null)}><div className="space-y-4"><p className="text-sm leading-6 text-slate-600">Delete <span className="font-semibold text-slate-900">{deletingExpense.description}</span> ({formatAmount(deletingExpense.amount)})? This action cannot be undone.</p>{deleteError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">{deleteError}</p>}<div className="app-form-actions"><button type="button" disabled={busy} onClick={() => setDeletingExpense(null)} className="app-button app-button-secondary">Cancel</button><button type="button" disabled={busy} onClick={confirmDelete} className="app-button app-button-danger">{busy ? "Deleting…" : "Delete expense"}</button></div></div></Dialog>}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{value || "No details recorded"}</p></div>;
}
