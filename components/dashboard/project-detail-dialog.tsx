"use client";

import { Building2, CalendarDays, MapPin, TrendingUp } from "lucide-react";
import { Dialog } from "./dialog";
import { StatusBadge } from "./project-table";
import type { DashboardProject, SearchSelection } from "./types";

type ProjectDetailDialogProps = {
  selection: SearchSelection | null;
  projects: DashboardProject[];
  onClose: () => void;
  onSelectProject: (project: DashboardProject) => void;
};

export function ProjectDetailDialog({ selection, projects, onClose, onSelectProject }: ProjectDetailDialogProps) {
  if (!selection) return null;

  if (selection.type === "project") {
    const project = projects.find((item) => item.id === selection.project.id) ?? selection.project;
    return (
      <Dialog title="Project details" onClose={onClose}>
        <div className="space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Project</p>
            <h3 className="mt-1 text-xl font-bold text-slate-900">{project.name}</h3>
            <p className="mt-1 text-sm text-slate-600">Customer: {project.client}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={project.status} />
            {project.progress !== undefined && <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600"><TrendingUp size={13} aria-hidden="true" />{project.progress}% progress</span>}
          </div>

          {project.progress !== undefined && (
            <div>
              <div className="mb-1.5 flex justify-between text-xs text-slate-500"><span>Progress</span><span>{project.progress}%</span></div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.max(0, Math.min(100, project.progress))}%` }} />
              </div>
            </div>
          )}

          <dl className="grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
            <DetailField icon={<Building2 size={15} />} label="Customer" value={project.client} />
            {project.location && <DetailField icon={<MapPin size={15} />} label="Location" value={project.location} />}
            {project.startDate && <DetailField icon={<CalendarDays size={15} />} label="Start date" value={formatDate(project.startDate)} />}
            {!project.progress && project.progress !== 0 && <DetailField icon={<TrendingUp size={15} />} label="Progress" value="Not available for this project record" />}
          </dl>

          {project.description && (
            <div>
              <h4 className="text-sm font-semibold text-slate-700">Description</h4>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{project.description}</p>
            </div>
          )}

          {!project.startDate && <p className="text-xs text-slate-400">A start date is not available for this project record.</p>}
        </div>
      </Dialog>
    );
  }

  const customerProjects = projects.filter((project) => project.client === selection.customerName);
  return (
    <Dialog title="Customer details" onClose={onClose}>
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl bg-violet-50 p-4">
          <span className="rounded-xl bg-white p-2 text-violet-700"><Building2 size={19} aria-hidden="true" /></span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-700">Available customer record</p>
            <h3 className="mt-1 text-lg font-bold text-slate-900">{selection.customerName}</h3>
            <p className="mt-1 text-xs text-slate-500">This name is available as a client on sample project records. No other customer details are loaded.</p>
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-800">Associated projects</h4>
            <span className="text-xs text-slate-400">{customerProjects.length}</span>
          </div>
          {customerProjects.length > 0 ? (
            <ul className="space-y-2">
              {customerProjects.map((project) => (
                <li key={project.id}>
                  <button type="button" onClick={() => onSelectProject(project)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-3 text-left transition hover:border-blue-200 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
                    <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800">{project.name}</span><span className="mt-1 block text-xs text-slate-500">{project.progress === undefined ? "Progress not provided" : `${project.progress}% progress`}</span></span>
                    <StatusBadge status={project.status} />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No currently available projects are associated with this customer.</p>}
        </div>
      </div>
    </Dialog>
  );
}

function DetailField({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return <div className="min-w-0"><dt className="flex items-center gap-1.5 text-xs text-slate-500">{icon}{label}</dt><dd className="mt-1 break-words text-sm font-medium text-slate-800">{value}</dd></div>;
}

function formatDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}
