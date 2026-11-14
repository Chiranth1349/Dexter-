"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { ArrowDownAZ, ArrowUpAZ, ChevronDown, FilterX, Search } from "lucide-react";
import type { DashboardProject } from "./types";

type SortKey = "name" | "client" | "progress";

type ProjectTableProps = {
  projects: DashboardProject[];
  onSelectProject: (project: DashboardProject) => void;
  loadError?: boolean;
};

export function ProjectTable({ projects, onSelectProject, loadError = false }: ProjectTableProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [descending, setDescending] = useState(false);
  const statuses = useMemo(() => Array.from(new Set(projects.map((project) => project.status))), [projects]);
  const hasFilters = query.trim() !== "" || status !== "all" || sortKey !== "name" || descending;

  const visibleProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const filtered = projects.filter((project) => {
      const matchesQuery = !normalizedQuery || `${project.name} ${project.client}`.toLocaleLowerCase().includes(normalizedQuery);
      const matchesStatus = status === "all" || project.status === status;
      return matchesQuery && matchesStatus;
    });
    return filtered.sort((first, second) => {
      let comparison = 0;
      if (sortKey === "progress") comparison = (first.progress ?? -1) - (second.progress ?? -1);
      else comparison = first[sortKey].localeCompare(second[sortKey], undefined, { sensitivity: "base" });
      return descending ? -comparison : comparison;
    });
  }, [projects, query, status, sortKey, descending]);

  function resetFilters() {
    setQuery("");
    setStatus("all");
    setSortKey("name");
    setDescending(false);
  }

  function handleRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, project: DashboardProject) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelectProject(project);
    }
  }

  return (
    <section id="project-table" aria-labelledby="recent-projects-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <h2 id="recent-projects-heading" className="font-bold text-slate-900">Recent Projects</h2>
          <p className="mt-1 text-xs text-slate-500">Monitor your ongoing work</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[180px] flex-1 sm:flex-none">
            <span className="sr-only">Search projects by name or customer</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter projects" className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />
          </label>
          <label>
            <span className="sr-only">Filter projects by status</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)} className="max-w-[160px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
              <option value="all">All statuses</option>
              {statuses.map((projectStatus) => <option key={projectStatus} value={projectStatus}>{projectStatus}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Sort projects by</span>
            <select value={sortKey} onChange={(event) => setSortKey(event.target.value as SortKey)} className="max-w-[150px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
              <option value="name">Sort: project</option>
              <option value="client">Sort: customer</option>
              <option value="progress">Sort: progress</option>
            </select>
          </label>
          <button type="button" onClick={() => setDescending((value) => !value)} aria-label={`Sort ${descending ? "ascending" : "descending"}`} title={descending ? "Ascending order" : "Descending order"} className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
            {descending ? <ArrowDownAZ size={16} aria-hidden="true" /> : <ArrowUpAZ size={16} aria-hidden="true" />}
          </button>
          {hasFilters && (
            <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
              <FilterX size={15} aria-hidden="true" /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600" tabIndex={0} role="region" aria-label="Recent projects table; scroll horizontally to view all columns">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <tr>
              <th scope="col" className="px-5 py-3.5">Project</th>
              <th scope="col" className="px-5 py-3.5">Customer</th>
              <th scope="col" className="px-5 py-3.5">Progress</th>
              <th scope="col" className="px-5 py-3.5">Status</th>
              <th scope="col" className="px-5 py-3.5"><span className="sr-only">Open project details</span></th>
            </tr>
          </thead>
          <tbody>
            {visibleProjects.map((project) => (
              <tr
                key={project.id}
                tabIndex={0}
                aria-label={`${project.name}, ${project.client}, ${project.status}. Open project details.`}
                onClick={() => onSelectProject(project)}
                onKeyDown={(event) => handleRowKeyDown(event, project)}
                className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50 focus-visible:bg-blue-50 focus-visible:outline-none"
              >
                <th scope="row" className="px-5 py-4 text-left font-semibold text-slate-800">
                  <span className="decoration-blue-400 decoration-2 underline-offset-4 group-hover:underline">{project.name}</span>
                  {project.source === "temporary" && <span className="ml-2 whitespace-nowrap rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-700">Session only</span>}
                </th>
                <td className="px-5 py-4 text-slate-600">{project.client}</td>
                <td className="min-w-36 px-5 py-4">
                  {typeof project.progress === "number" ? (
                    <div className="flex items-center gap-2" aria-label={`Progress ${project.progress}%`}>
                      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-blue-600 transition-[width]" style={{ width: `${Math.max(0, Math.min(100, project.progress))}%` }} />
                      </div>
                      <span className="text-xs tabular-nums text-slate-500">{project.progress}%</span>
                    </div>
                  ) : <span className="text-xs text-slate-400">Not provided</span>}
                </td>
                <td className="px-5 py-4"><StatusBadge status={project.status} /></td>
                <td className="px-4 py-4 text-right text-slate-400"><ChevronDown size={16} className="-rotate-90" aria-hidden="true" /></td>
              </tr>
            ))}
            {visibleProjects.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center">
                  <div className="mx-auto max-w-sm">
                    <p className="text-sm font-semibold text-slate-700">{projects.length === 0 ? loadError ? "Project list unavailable" : "No project records are visible to your account" : "No projects match these filters"}</p>
                    <p className="mt-1 text-xs text-slate-500">{projects.length === 0 ? loadError ? "The project query failed, so the available records could not be determined." : "Projects available under your account's access will appear here." : "Clear the search or status filter to see available projects."}</p>
                    {hasFilters && <button type="button" onClick={resetFilters} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Clear filters</button>}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-400">
        <span>{visibleProjects.length} of {projects.length} available projects</span>
        <span className="hidden sm:inline">Selecting a row opens project details</span>
      </div>
    </section>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const styles = status === "Completed"
    ? "bg-emerald-50 text-emerald-700"
    : status === "Near completion"
      ? "bg-violet-50 text-violet-700"
      : status === "Planning"
        ? "bg-amber-50 text-amber-700"
        : "bg-blue-50 text-blue-700";
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles}`}>{status}</span>;
}
