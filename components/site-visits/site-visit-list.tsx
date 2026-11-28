"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ClipboardList, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Dialog } from "@/components/dashboard/dialog";
import { DirectoryToolbar } from "@/components/ui/directory-toolbar";
import { ModuleHeader } from "@/components/ui/module-header";
import { createSiteVisit, deleteSiteVisit, updateSiteVisit, type SiteVisitActionResult, type SiteVisitInput } from "@/app/(workspace)/site-visits/actions";

export type SiteVisitRecord = {
  id: string;
  project_id: string;
  visited_by: string | null;
  visit_date: string;
  observations: string | null;
  work_completed: string | null;
  issues: string | null;
  project_name: string;
  visited_by_name: string;
};

type ProjectOption = { id: string; name: string };
type Permissions = { create: boolean; update: boolean; delete: boolean };
type FormTarget = SiteVisitRecord | null | undefined;

const fieldClass = "app-control px-3 py-2.5 text-sm";

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

export function SiteVisitList({ visits, projects, loadError, projectLookupError, permissions, initialProject }: {
  visits: SiteVisitRecord[];
  projects: ProjectOption[];
  loadError: boolean;
  projectLookupError: boolean;
  initialProject?: string;
  permissions: Permissions;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState(projects.some(project => project.id === initialProject) ? (initialProject ?? "all") : "all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [selected, setSelected] = useState<SiteVisitRecord | null>(null);
  const [formTarget, setFormTarget] = useState<FormTarget>(undefined);
  const [deletingRecord, setDeletingRecord] = useState<SiteVisitRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [notice, setNotice] = useState("");

  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return visits.filter((visit) => {
      const searchable = [visit.project_name, visit.visited_by_name, visit.observations, visit.work_completed, visit.issues].some((value) => value?.toLocaleLowerCase().includes(term));
      return (!term || searchable) && (projectFilter === "all" || visit.project_id === projectFilter)
        && (!dateFrom || visit.visit_date >= dateFrom) && (!dateTo || visit.visit_date <= dateTo);
    });
  }, [visits, query, projectFilter, dateFrom, dateTo]);

  function beginCreate() { setNotice(""); setFormError(""); setFormTarget(null); }
  function beginEdit(visit: SiteVisitRecord) { setSelected(null); setNotice(""); setFormError(""); setFormTarget(visit); }
  function onRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, visit: SiteVisitRecord) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelected(visit); }
  }
  function clearFilters() { setQuery(""); setProjectFilter("all"); setDateFrom(""); setDateTo(""); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const values: SiteVisitInput = {
      project_id: String(data.get("project_id") ?? ""),
      visit_date: String(data.get("visit_date") ?? ""),
      observations: String(data.get("observations") ?? ""),
      work_completed: String(data.get("work_completed") ?? ""),
      issues: String(data.get("issues") ?? ""),
    };
    setBusy(true); setFormError("");
    let result: SiteVisitActionResult;
    try { result = formTarget ? await updateSiteVisit(formTarget.id, values) : await createSiteVisit(values); }
    catch { result = { ok: false, message: "The site visit could not be saved. Please try again." }; }
    setBusy(false);
    if (!result.ok) { setFormError(result.message); return; }
    setNotice(formTarget ? "Site visit was updated." : "Site visit was created.");
    setFormTarget(undefined);
    router.refresh();
  }

  async function confirmDelete() {
    if (!deletingRecord) return;
    setBusy(true); setDeleteError("");
    let result: SiteVisitActionResult;
    try { result = await deleteSiteVisit(deletingRecord.id); }
    catch { result = { ok: false, message: "The site visit could not be deleted. Please try again." }; }
    setBusy(false);
    if (!result.ok) { setDeleteError(result.message); return; }
    setNotice(`Site visit for ${deletingRecord.project_name} was deleted.`);
    setDeletingRecord(null); router.refresh();
  }

  return (
    <div className="app-page space-y-6">
      <ModuleHeader title="Site Visits" description="Field visit records for projects available to your account." countLabel="Visit count" count={loadError ? "—" : visits.length} icon={CalendarDays} action={permissions.create ? { label: "Record visit", disabled: projects.length === 0, onClick: beginCreate } : undefined} />

      {notice && <p role="status" className="app-feedback app-feedback-success">{notice}</p>}
      {projectLookupError && <p role="status" className="app-feedback app-feedback-warning">Some visitor names could not be loaded. Visit records remain available.</p>}

      <section aria-label="Site visit records" className="app-card">
        <DirectoryToolbar title="Visit directory" summary={loadError ? "Records are unavailable" : `Showing ${filtered.length} of ${visits.length} visits`}>
          <label className="app-filter-control relative"><span className="sr-only">Search site visits</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search visits" className={`${fieldClass} pl-9`} /></label>
          <label className="app-filter-control"><span className="sr-only">Filter visits by project</span><select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)} className={fieldClass}><option value="all">All projects</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className="app-filter-control text-xs text-slate-500"><span className="mb-1 block">From date</span><input aria-label="Filter visits from date" type="date" value={dateFrom} max={dateTo || undefined} onChange={(event) => setDateFrom(event.target.value)} className={fieldClass} /></label>
          <label className="app-filter-control text-xs text-slate-500"><span className="mb-1 block">To date</span><input aria-label="Filter visits through date" type="date" value={dateTo} min={dateFrom || undefined} onChange={(event) => setDateTo(event.target.value)} className={fieldClass} /></label>
        </DirectoryToolbar>
        {loadError ? <div role="alert" className="px-5 py-14 text-center"><p className="text-sm font-semibold text-red-800">Site visits could not be loaded</p><p className="mt-1 text-xs text-slate-500">Please try loading the visit directory again.</p><button type="button" onClick={() => router.refresh()} className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Retry</button></div>
          : visits.length === 0 ? <div className="px-5 py-14 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><ClipboardList size={20} aria-hidden="true" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No site visits yet</p><p className="mt-1 text-xs text-slate-500">Visits for projects available to your account will appear here.</p>{permissions.create && projects.length > 0 && <button type="button" onClick={beginCreate} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={16} aria-hidden="true" />Record the first visit</button>}</div>
            : filtered.length === 0 ? <div className="px-5 py-12 text-center"><p className="text-sm font-semibold text-slate-800">No matching visits</p><p className="mt-1 text-xs text-slate-500">Try different search terms, projects or dates.</p><button type="button" onClick={clearFilters} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Clear filters</button></div>
          : <div className="app-table-scroll" tabIndex={0} role="region" aria-label="Site visit directory; scroll horizontally to view all columns"><table className="app-data-table w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr><th scope="col" className="px-5 py-3.5">Project</th><th scope="col" className="px-5 py-3.5">Visit date</th><th scope="col" className="px-5 py-3.5">Visited by</th><th scope="col" className="px-5 py-3.5">Summary</th><th scope="col" className="px-5 py-3.5"><span className="sr-only">Actions</span></th></tr></thead><tbody>{filtered.map((visit) => <tr key={visit.id} tabIndex={0} aria-label={`${visit.project_name}, ${formatDate(visit.visit_date)}. Open visit details.`} onClick={() => setSelected(visit)} onKeyDown={(event) => onRowKeyDown(event, visit)} className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50 focus-visible:bg-blue-50 focus-visible:outline-none"><td className="px-5 py-4 font-semibold text-slate-900">{visit.project_name}</td><td className="px-5 py-4 text-slate-600">{formatDate(visit.visit_date)}</td><td className="px-5 py-4 text-slate-600">{visit.visited_by_name}</td><td className="max-w-sm px-5 py-4 text-slate-600"><p className="truncate">{visit.observations || visit.work_completed || visit.issues || "No notes recorded"}</p></td><td className="px-5 py-4"><div className="flex justify-end gap-1">{permissions.update && <button type="button" aria-label={`Edit visit for ${visit.project_name}`} onClick={(event) => { event.stopPropagation(); beginEdit(visit); }} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700"><Pencil size={16} aria-hidden="true" /></button>}{permissions.delete && <button type="button" aria-label={`Delete visit for ${visit.project_name}`} onClick={(event) => { event.stopPropagation(); setDeleteError(""); setDeletingRecord(visit); }} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"><Trash2 size={16} aria-hidden="true" /></button>}</div></td></tr>)}</tbody></table></div>}
      </section>

      {formTarget !== undefined && <Dialog title={formTarget ? "Edit site visit" : "Record site visit"} onClose={() => !busy && setFormTarget(undefined)} size="large"><form onSubmit={save} className="space-y-4">
        {formError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">{formError}</p>}
        <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold text-slate-700">Project <span className="text-red-600">*</span><select name="project_id" required defaultValue={formTarget?.project_id ?? ""} className={`${fieldClass} mt-1.5`}><option value="" disabled>Select a project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label><label className="text-sm font-semibold text-slate-700">Visit date <span className="text-red-600">*</span><input name="visit_date" required type="date" defaultValue={formTarget?.visit_date ?? new Date().toISOString().slice(0, 10)} className={`${fieldClass} mt-1.5`} /></label></div>
        {formTarget && <p className="text-xs text-slate-500">Visited by: {formTarget.visited_by_name}. The original visitor is retained when editing.</p>}
        <label className="block text-sm font-semibold text-slate-700">Observations<textarea name="observations" rows={3} maxLength={5000} defaultValue={formTarget?.observations ?? ""} className={`${fieldClass} mt-1.5 resize-y`} /></label>
        <label className="block text-sm font-semibold text-slate-700">Work completed<textarea name="work_completed" rows={3} maxLength={5000} defaultValue={formTarget?.work_completed ?? ""} className={`${fieldClass} mt-1.5 resize-y`} /></label>
        <label className="block text-sm font-semibold text-slate-700">Issues<textarea name="issues" rows={3} maxLength={5000} defaultValue={formTarget?.issues ?? ""} className={`${fieldClass} mt-1.5 resize-y`} /></label>
        <div className="app-form-actions"><button type="button" disabled={busy} onClick={() => setFormTarget(undefined)} className="app-button app-button-secondary">Cancel</button><button type="submit" disabled={busy || projects.length === 0} className="app-button app-button-primary">{busy ? "Saving…" : formTarget ? "Save changes" : "Record visit"}</button></div>
      </form></Dialog>}

      {selected && <Dialog title="Site visit details" onClose={() => setSelected(null)} size="large"><div className="space-y-5"><div className="grid gap-4 sm:grid-cols-2"><Detail label="Project" value={selected.project_name} /><Detail label="Visit date" value={formatDate(selected.visit_date)} /><Detail label="Visited by" value={selected.visited_by_name} /></div><Detail label="Observations" value={selected.observations} /><Detail label="Work completed" value={selected.work_completed} /><Detail label="Issues" value={selected.issues} /><div className="app-form-actions">{permissions.update && <button type="button" onClick={() => beginEdit(selected)} className="app-button app-button-primary">Edit visit</button>}{permissions.delete && <button type="button" onClick={() => { setSelected(null); setDeletingRecord(selected); setDeleteError(""); }} className="app-button app-button-danger">Delete</button>}</div></div></Dialog>}

      {deletingRecord && <Dialog title="Delete site visit?" onClose={() => !busy && setDeletingRecord(null)}><div className="space-y-4"><p className="text-sm leading-6 text-slate-600">Delete the visit for <span className="font-semibold text-slate-900">{deletingRecord.project_name}</span> on {formatDate(deletingRecord.visit_date)}? This action cannot be undone.</p>{deleteError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">{deleteError}</p>}<div className="app-form-actions"><button type="button" disabled={busy} onClick={() => setDeletingRecord(null)} className="app-button app-button-secondary">Cancel</button><button type="button" disabled={busy} onClick={confirmDelete} className="app-button app-button-danger">{busy ? "Deleting…" : "Delete visit"}</button></div></div></Dialog>}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-800">{value?.trim() || "No details recorded"}</p></div>;
}
