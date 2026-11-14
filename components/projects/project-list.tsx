"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { BriefcaseBusiness, CalendarDays, CircleDollarSign, FileText, Search, X } from "lucide-react";
import { Dialog } from "@/components/dashboard/dialog";
import { StatusBadge } from "@/components/dashboard/project-table";

export type ProjectRecord = {
  id: string;
  project_code: string | null;
  name: string;
  customer_id: string | null;
  customer_name: string | null;
  description: string | null;
  status: string | null;
  start_date: string | null;
  end_date: string | null;
  estimated_cost: number | string | null;
  created_at: string | null;
};

export function ProjectList({ projects, loadError, customerLookupError }: { projects: ProjectRecord[]; loadError: boolean; customerLookupError: boolean }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selectedProject, setSelectedProject] = useState<ProjectRecord | null>(null);
  const statuses = useMemo(() => Array.from(new Set(projects.map((project) => project.status || "Unspecified"))), [projects]);
  const filteredProjects = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return projects.filter((project) => {
      const matchesQuery = !normalized || [project.name, project.project_code, project.customer_name, project.description]
        .some((value) => value?.toLocaleLowerCase().includes(normalized));
      const matchesStatus = status === "all" || (project.status || "Unspecified") === status;
      return matchesQuery && matchesStatus;
    });
  }, [projects, query, status]);

  function handleRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, project: ProjectRecord) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelectedProject(project);
    }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 md:p-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold text-blue-700">Workspace / Projects</p><h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Projects</h2><p className="mt-2 text-sm text-slate-500">Project records visible to your account.</p></div>
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm"><span className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><BriefcaseBusiness size={19} aria-hidden="true" /></span><span><span className="block text-xs font-medium text-slate-500">Project count</span><span className="block text-xl font-bold text-slate-900">{loadError ? "—" : projects.length}</span></span></div>
      </section>

      {customerLookupError && !loadError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Some customer names could not be loaded. Project records remain available, filtered by your account’s database permissions.</p>}

      <section aria-label="Project records" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div><h3 className="font-bold text-slate-900">Project directory</h3><p className="mt-1 text-xs text-slate-500">{loadError ? "Records are unavailable" : `Showing ${filteredProjects.length} of ${projects.length} projects`}</p></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative"><span className="sr-only">Search projects</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects or customers" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-9 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-64" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear project search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><X size={15} aria-hidden="true" /></button>}</label>
            <label><span className="sr-only">Filter projects by status</span><select value={status} onChange={(event) => setStatus(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 sm:w-44"><option value="all">All statuses</option>{statuses.map((projectStatus) => <option key={projectStatus} value={projectStatus}>{projectStatus}</option>)}</select></label>
          </div>
        </div>

        {loadError ? (
          <div role="alert" className="px-5 py-14 text-center"><p className="text-sm font-semibold text-red-800">Projects could not be loaded</p><p className="mt-1 text-xs text-slate-500">Please refresh and try again. Your access is governed by your account’s database permissions.</p></div>
        ) : projects.length === 0 ? (
          <div className="px-5 py-14 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><BriefcaseBusiness size={20} aria-hidden="true" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No project records yet</p><p className="mt-1 text-xs text-slate-500">Projects available to your account will appear here.</p></div>
        ) : filteredProjects.length === 0 ? (
          <div className="px-5 py-12 text-center"><p className="text-sm font-semibold text-slate-800">No matching projects</p><p className="mt-1 text-xs text-slate-500">Try another name or status.</p><button type="button" onClick={() => { setQuery(""); setStatus("all"); }} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Clear filters</button></div>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Project directory; scroll horizontally to view all columns">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr><th scope="col" className="px-5 py-3.5">Project</th><th scope="col" className="px-5 py-3.5">Customer</th><th scope="col" className="px-5 py-3.5">Status</th><th scope="col" className="px-5 py-3.5">Start date</th><th scope="col" className="px-5 py-3.5"><span className="sr-only">Open project details</span></th></tr></thead>
              <tbody>
                {filteredProjects.map((project) => (
                  <tr key={project.id} tabIndex={0} aria-label={`${project.name}${project.project_code ? `, ${project.project_code}` : ""}. Open project details.`} onClick={() => setSelectedProject(project)} onKeyDown={(event) => handleRowKeyDown(event, project)} className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50 focus-visible:bg-blue-50 focus-visible:outline-none">
                    <th scope="row" className="px-5 py-4 text-left"><span className="block font-semibold text-slate-800">{project.name}</span>{project.project_code && <span className="mt-0.5 block text-xs text-slate-500">{project.project_code}</span>}</th>
                    <td className="px-5 py-4 text-slate-600">{project.customer_name || "Customer unavailable"}</td>
                    <td className="px-5 py-4"><StatusBadge status={project.status || "Unspecified"} /></td>
                    <td className="px-5 py-4 text-slate-600">{project.start_date ? formatDate(project.start_date) : "—"}</td>
                    <td className="px-5 py-4 text-right text-slate-400"><span aria-hidden="true">›</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loadError && projects.length > 0 && <footer className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">Projects are loaded from Supabase. No location or progress field is assumed.</footer>}
      </section>

      {selectedProject && <Dialog title="Project details" onClose={() => setSelectedProject(null)}>
        <div className="space-y-5">
          <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{selectedProject.project_code || "Project"}</p><h3 className="mt-1 text-xl font-bold text-slate-900">{selectedProject.name}</h3></div>
          <div className="flex flex-wrap items-center gap-3"><StatusBadge status={selectedProject.status || "Unspecified"} /><span className="text-sm text-slate-600">Customer: {selectedProject.customer_name || "Unavailable"}</span></div>
          <dl className="grid gap-4 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
            <DetailField icon={<BriefcaseBusiness size={15} />} label="Project code" value={selectedProject.project_code} />
            <DetailField icon={<BriefcaseBusiness size={15} />} label="Customer" value={selectedProject.customer_name} />
            <DetailField icon={<CalendarDays size={15} />} label="Start date" value={selectedProject.start_date ? formatDate(selectedProject.start_date) : null} />
            <DetailField icon={<CalendarDays size={15} />} label="End date" value={selectedProject.end_date ? formatDate(selectedProject.end_date) : null} />
            <DetailField icon={<CircleDollarSign size={15} />} label="Estimated cost" value={formatAmount(selectedProject.estimated_cost)} />
            {selectedProject.created_at && <DetailField icon={<CalendarDays size={15} />} label="Created" value={formatDate(selectedProject.created_at)} />}
          </dl>
          <div><h4 className="flex items-center gap-2 text-sm font-semibold text-slate-700"><FileText size={15} aria-hidden="true" />Description</h4><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{selectedProject.description || "No description provided."}</p></div>
        </div>
      </Dialog>}
    </div>
  );
}

function DetailField({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | null }) {
  return <div className="min-w-0"><dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">{icon}{label}</dt><dd className="mt-1 break-words text-sm text-slate-800">{value || "Not provided"}</dd></div>;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

function formatAmount(value: number | string | null) {
  if (value === null || value === "") return "Not provided";
  const numeric = Number(value);
  return Number.isFinite(numeric) ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(numeric) : String(value);
}
