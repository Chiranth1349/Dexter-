"use client";
import { useMoney, useWorkspaceCurrency } from "@/components/settings/workspace-currency";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, BriefcaseBusiness, CalendarDays, CircleDollarSign, FileText, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Dialog } from "@/components/dashboard/dialog";
import { DirectoryToolbar } from "@/components/ui/directory-toolbar";
import { ModuleHeader } from "@/components/ui/module-header";
import { StatusBadge } from "@/components/dashboard/project-table";
import { PROJECT_STATUSES } from "@/lib/statuses";
import { createProject, deleteProject, updateProject, type ProjectActionResult, type ProjectInput } from "@/app/(workspace)/projects/actions";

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

type CustomerOption = { id: string; name: string };
type ProjectPermissions = { create: boolean; update: boolean; delete: boolean };
type ProjectFormValues = ProjectInput;

const emptyForm: ProjectFormValues = {
  project_code: "",
  name: "",
  customer_id: "",
  description: "",
  status: "Planning",
  start_date: "",
  end_date: "",
  estimated_cost: "0",
};

export function ProjectList({
  projects,
  loadError,
  customerLookupError,
  customerOptions,
  customerOptionsError,
  permissions,
  selectProject = false,
  initialStatus = "all",
}: {
  projects: ProjectRecord[];
  loadError: boolean;
  customerLookupError: boolean;
  customerOptions: CustomerOption[];
  customerOptionsError: boolean;
  permissions: ProjectPermissions;
  selectProject?: boolean;
  initialStatus?: string;
}) {
  const formatAmount = useMoney();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [selectedProject, setSelectedProject] = useState<ProjectRecord | null>(null);
  const [formTarget, setFormTarget] = useState<ProjectRecord | null | undefined>(undefined);
  const [deletingProject, setDeletingProject] = useState<ProjectRecord | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");
  const filteredProjects = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return projects.filter((project) => {
      const matchesQuery = !normalized || [project.name, project.project_code, project.customer_name]
        .some((value) => value?.toLocaleLowerCase().includes(normalized));
      const matchesStatus = status === "all" || (project.status || "Unspecified") === status;
      return matchesQuery && matchesStatus;
    });
  }, [projects, query, status]);

  function handleRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, project: ProjectRecord) {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelectedProject(project);
    }
  }

  function beginEdit(project: ProjectRecord) {
    setNotice("");
    setSelectedProject(null);
    setFormTarget(project);
  }

  function beginDelete(project: ProjectRecord) {
    setDeleteError("");
    setSelectedProject(null);
    setDeletingProject(project);
  }

  async function saveProject(values: ProjectInput): Promise<ProjectActionResult> {
    try {
      const result = formTarget
        ? await updateProject(formTarget.id, values)
        : await createProject(values);
      if (result.ok) {
        setFormTarget(undefined);
        setNotice(formTarget ? `${formTarget.name} was updated.` : `${values.name.trim()} was created.`);
        router.refresh();
      }
      return result;
    } catch {
      return { ok: false, message: "The project could not be saved. Please try again." };
    }
  }

  async function confirmDelete() {
    if (!deletingProject) return;
    setDeleting(true);
    setDeleteError("");
    let result: ProjectActionResult;
    try {
      result = await deleteProject(deletingProject.id);
    } catch {
      result = { ok: false, message: "The project could not be deleted. Please try again." };
    }
    setDeleting(false);
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    setNotice(`${deletingProject.name} was deleted.`);
    setDeletingProject(null);
    router.refresh();
  }

  return (
    <div className="app-page space-y-6">
      <ModuleHeader title={selectProject ? "Project 360" : "Projects"} description={selectProject ? "Choose a project to open its integrated workspace." : "Project records visible to your account."} countLabel="Project count" count={loadError ? "—" : projects.length} icon={BriefcaseBusiness} action={permissions.create ? { label: "Add project", onClick: () => { setNotice(""); setFormTarget(null); } } : undefined} />

      {notice && <p role="status" className="app-feedback app-feedback-success">{notice}</p>}
      {customerLookupError && !loadError && <p role="status" className="app-feedback app-feedback-warning">Some customer names could not be loaded. Project records remain available to your account.</p>}

      <section aria-label="Project records" className="app-card">
        <DirectoryToolbar title="Project directory" summary={loadError ? "Records are unavailable" : `Showing ${filteredProjects.length} of ${projects.length} projects`} inline>
          <label className="app-filter-control relative"><span className="sr-only">Search projects by name, code or customer</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects" className="app-control w-full py-2.5 pl-9 pr-9 text-sm" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear project search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><X size={15} aria-hidden="true" /></button>}</label>
          <label className="app-filter-control"><span className="sr-only">Filter projects by status</span><select value={status} onChange={(event) => setStatus(event.target.value)} className="app-control px-3 py-2.5 text-sm"><option value="all">All statuses</option>{PROJECT_STATUSES.map((projectStatus) => <option key={projectStatus} value={projectStatus}>{projectStatus}</option>)}</select></label>
        </DirectoryToolbar>

        {loadError ? (
          <div role="alert" className="px-5 py-14 text-center"><p className="text-sm font-semibold text-red-800">Projects could not be loaded</p><p className="mt-1 text-xs text-slate-500">Please try loading the project directory again.</p><button type="button" onClick={() => router.refresh()} className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">Retry</button></div>
        ) : projects.length === 0 ? (
          <div className="px-5 py-14 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><BriefcaseBusiness size={20} aria-hidden="true" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No project records yet</p><p className="mt-1 text-xs text-slate-500">Projects available to your account will appear here.</p>{permissions.create && <button type="button" onClick={() => setFormTarget(null)} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={16} aria-hidden="true" />Add the first project</button>}</div>
        ) : filteredProjects.length === 0 ? (
          <div className="px-5 py-12 text-center"><p className="text-sm font-semibold text-slate-800">No matching projects</p><p className="mt-1 text-xs text-slate-500">Try another name, code, customer or status.</p><button type="button" onClick={() => { setQuery(""); setStatus("all"); }} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Clear filters</button></div>
        ) : (
          <div className="app-table-scroll" tabIndex={0} role="region" aria-label="Project directory; scroll horizontally to view all columns">
            <table className="app-data-table w-full min-w-[800px] text-left text-sm">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr><th scope="col" className="px-5 py-3.5">Project</th><th scope="col" className="px-5 py-3.5">Customer</th><th scope="col" className="px-5 py-3.5">Status</th><th scope="col" className="px-5 py-3.5">Start date</th><th scope="col" className="px-5 py-3.5"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {filteredProjects.map((project) => (
                  <tr key={project.id} tabIndex={0} aria-label={`${project.name}${project.project_code ? `, ${project.project_code}` : ""}. Open project details.`} onClick={() => setSelectedProject(project)} onKeyDown={(event) => handleRowKeyDown(event, project)} className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50 focus-visible:bg-blue-50 focus-visible:outline-none">
                    <th scope="row" className="px-5 py-4 text-left">{selectProject ? <Link href={`/projects/${project.id}`} onClick={(event) => event.stopPropagation()} className="block rounded font-semibold text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">{project.name}</Link> : <span className="block font-semibold text-slate-800">{project.name}</span>}{project.project_code && <span className="mt-0.5 block text-xs text-slate-500">{project.project_code}</span>}</th>
                    <td className="px-5 py-4 text-slate-600">{project.customer_name || (project.customer_id ? "Customer unavailable" : "No customer selected")}</td>
                    <td className="px-5 py-4"><StatusBadge status={project.status || "Unspecified"} /></td>
                    <td className="px-5 py-4 text-slate-600">{project.start_date ? formatDate(project.start_date) : "—"}</td>
                    <td className="px-5 py-4"><div className="flex justify-end gap-1">
                      {permissions.update && <button type="button" aria-label={`Edit ${project.name}`} onClick={(event) => { event.stopPropagation(); beginEdit(project); }} className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><Pencil size={16} aria-hidden="true" /></button>}
                      {permissions.delete && <button type="button" aria-label={`Delete ${project.name}`} onClick={(event) => { event.stopPropagation(); beginDelete(project); }} className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"><Trash2 size={16} aria-hidden="true" /></button>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loadError && projects.length > 0 && <footer className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">Projects are loaded from Supabase and scoped to your account access.</footer>}
      </section>

      {selectedProject && <Dialog title="Project details" onClose={() => setSelectedProject(null)}>
        <div className="space-y-5">
          <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{selectedProject.project_code || "Project"}</p><h3 className="mt-1 text-xl font-bold text-slate-900">{selectedProject.name}</h3></div>
          <div className="flex flex-wrap items-center gap-3"><StatusBadge status={selectedProject.status || "Unspecified"} /><span className="text-sm text-slate-600">Customer: {selectedProject.customer_name || (selectedProject.customer_id ? "Unavailable" : "None selected")}</span></div>
          <dl className="grid gap-4 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
            <DetailField icon={<BriefcaseBusiness size={15} />} label="Project code" value={selectedProject.project_code} />
            <DetailField icon={<BriefcaseBusiness size={15} />} label="Customer" value={selectedProject.customer_name} />
            <DetailField icon={<CalendarDays size={15} />} label="Start date" value={selectedProject.start_date ? formatDate(selectedProject.start_date) : null} />
            <DetailField icon={<CalendarDays size={15} />} label="End date" value={selectedProject.end_date ? formatDate(selectedProject.end_date) : null} />
            <DetailField icon={<CircleDollarSign size={15} />} label="Estimated cost" value={formatAmount(selectedProject.estimated_cost)} />
            {selectedProject.created_at && <DetailField icon={<CalendarDays size={15} />} label="Created" value={formatDate(selectedProject.created_at)} />}
          </dl>
          <div><h4 className="flex items-center gap-2 text-sm font-semibold text-slate-700"><FileText size={15} aria-hidden="true" />Description</h4><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{selectedProject.description || "No description provided."}</p></div>
          {(permissions.update || permissions.delete) && <div className="app-form-actions">
            {permissions.delete && <button type="button" onClick={() => beginDelete(selectedProject)} className="app-button app-button-danger inline-flex items-center justify-center gap-2"><Trash2 size={16} aria-hidden="true" />Delete project</button>}
            {permissions.update && <button type="button" onClick={() => beginEdit(selectedProject)} className="app-button app-button-primary inline-flex items-center justify-center gap-2"><Pencil size={16} aria-hidden="true" />Edit project</button>}
          </div>}
          <Link href={`/projects/${selectedProject.id}`} className="app-button app-button-secondary flex w-full items-center justify-center">Open Project 360</Link>
        </div>
      </Dialog>}

      {formTarget !== undefined && <ProjectFormDialog key={formTarget?.id ?? "new-project"} project={formTarget} customers={customerOptions} customerOptionsError={customerOptionsError} onClose={() => setFormTarget(undefined)} onSave={saveProject} />}

      {deletingProject && <Dialog title="Delete project?" onClose={() => { if (!deleting) setDeletingProject(null); }}>
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600">This will permanently delete <strong className="text-slate-900">{deletingProject.name}</strong>. Projects with linked expenses, tasks, site visits or team assignments cannot be deleted.</p>
          {deleteError && <p role="alert" className="flex items-start gap-2 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />{deleteError}</p>}
        <div className="app-form-actions">
            <button type="button" disabled={deleting} onClick={() => setDeletingProject(null)} className="app-button app-button-secondary">Cancel</button>
            <button type="button" disabled={deleting} onClick={confirmDelete} className="app-button app-button-danger">{deleting ? "Deleting…" : "Delete project"}</button>
          </div>
        </div>
      </Dialog>}
    </div>
  );
}

function ProjectFormDialog({ project, customers, customerOptionsError, onClose, onSave }: { project: ProjectRecord | null; customers: CustomerOption[]; customerOptionsError: boolean; onClose: () => void; onSave: (values: ProjectInput) => Promise<ProjectActionResult> }) {
  const { currency } = useWorkspaceCurrency();
  const [form, setForm] = useState<ProjectFormValues>(() => project ? {
    project_code: project.project_code ?? "",
    name: project.name,
    customer_id: project.customer_id ?? "",
    description: project.description ?? "",
    status: project.status ?? "Planning",
    start_date: project.start_date ?? "",
    end_date: project.end_date ?? "",
    estimated_cost: project.estimated_cost === null ? "" : String(project.estimated_cost),
  } : emptyForm);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function updateField(field: keyof ProjectFormValues, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setSubmitError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.project_code.trim()) return setSubmitError("Enter a project code.");
    if (!form.name.trim()) return setSubmitError("Enter a project name.");
    if (form.start_date && form.end_date && form.end_date < form.start_date) return setSubmitError("The end date cannot be before the start date.");
    if (form.estimated_cost.trim() && (!Number.isFinite(Number(form.estimated_cost)) || Number(form.estimated_cost) < 0)) {
      return setSubmitError("Enter an estimated cost of zero or more.");
    }

    setSubmitting(true);
    setSubmitError("");
    const result = await onSave(form);
    if (!result.ok) setSubmitError(result.message);
    setSubmitting(false);
  }

  return (
    <Dialog title={project ? "Edit project" : "Create project"} onClose={() => { if (!submitting) onClose(); }} size="large">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        {customerOptionsError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Customer choices could not be loaded. You can save this project without a customer and select one later.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <ProjectField id="project-code" label="Project code" required value={form.project_code} onChange={(value) => updateField("project_code", value)} placeholder="e.g. PRJ-2026-001" />
          <ProjectField id="project-name" label="Project name" required value={form.name} onChange={(value) => updateField("name", value)} placeholder="Project name" />
          <div className="min-w-0">
            <label htmlFor="project-customer" className="mb-1.5 block text-sm font-semibold text-slate-700">Customer</label>
            <select id="project-customer" value={form.customer_id} onChange={(event) => updateField("customer_id", event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
              <option value="">No customer selected</option>
              {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="project-status" className="mb-1.5 block text-sm font-semibold text-slate-700">Status</label>
            <select id="project-status" value={form.status} onChange={(event) => updateField("status", event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
              {PROJECT_STATUSES.map((projectStatus) => <option key={projectStatus} value={projectStatus}>{projectStatus}</option>)}
            </select>
          </div>
          <ProjectField id="project-start-date" label="Start date" type="date" value={form.start_date} onChange={(value) => updateField("start_date", value)} placeholder="" />
          <ProjectField id="project-end-date" label="End date" type="date" value={form.end_date} onChange={(value) => updateField("end_date", value)} placeholder="" />
          <ProjectField id="project-estimated-cost" label={`Estimated cost (${currency})`} type="number" min="0" step="0.01" value={form.estimated_cost} onChange={(value) => updateField("estimated_cost", value)} placeholder="0.00" />
          <div className="min-w-0 sm:col-span-2"><label htmlFor="project-description" className="mb-1.5 block text-sm font-semibold text-slate-700">Description</label><textarea id="project-description" value={form.description} onChange={(event) => updateField("description", event.target.value)} rows={4} className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100" placeholder="Project overview or scope" /></div>
        </div>
        {submitError && <p role="alert" className="flex items-start gap-2 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />{submitError}</p>}
        <div className="app-form-actions">
          <button type="button" disabled={submitting} onClick={onClose} className="app-button app-button-secondary">Cancel</button>
          <button type="submit" disabled={submitting} className="app-button app-button-primary">{submitting ? "Saving…" : project ? "Save changes" : "Create project"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function ProjectField({ id, label, value, onChange, type = "text", required = false, placeholder, min, step }: { id: string; label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; placeholder: string; min?: string; step?: string }) {
  return <div className="min-w-0"><label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}{required && <span aria-hidden="true"> <span className="text-red-600">*</span></span>}</label><input id={id} name={id} type={type} min={min} step={step} required={required} aria-required={required} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="app-control px-3 py-2.5 text-sm placeholder:text-slate-400" /></div>;
}

function DetailField({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | null }) {
  return <div className="min-w-0"><dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">{icon}{label}</dt><dd className="mt-1 break-words text-sm text-slate-800">{value || "Not provided"}</dd></div>;
}

function formatDate(value: string) {
  const date = new Date(value.includes("T") ? value : `${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}
