"use client";

import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CalendarDays, ClipboardCheck, FileText, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Dialog } from "@/components/dashboard/dialog";
import { DirectoryToolbar } from "@/components/ui/directory-toolbar";
import { ModuleHeader } from "@/components/ui/module-header";
import { StatusBadge } from "@/components/dashboard/project-table";
import { TASK_STATUSES } from "@/lib/statuses";
import { createTask, deleteTask, updateTask, type TaskActionResult, type TaskInput } from "@/app/(workspace)/tasks/actions";

export type TaskRecord = {
  id: string;
  project_id: string | null;
  project_name: string | null;
  title: string;
  description: string | null;
  assigned_to: string | null;
  assigned_to_name: string | null;
  status: string | null;
  due_date: string | null;
  created_at: string | null;
};

type ProjectOption = { id: string; name: string };
type TeamMemberOption = { id: string; project_id: string; name: string };
type TaskPermissions = { create: boolean; update: boolean; delete: boolean };
type TaskFormValues = TaskInput;

const emptyForm: TaskFormValues = {
  project_id: "",
  title: "",
  description: "",
  assigned_to: "",
  status: "Pending",
  due_date: "",
};

export function TaskList({
  tasks,
  projects,
  teamMembers,
  loadError,
  teamMembersError,
  permissions,
  initialProject,
  initialStatus = "all",
  overdueBefore,
}: {
  tasks: TaskRecord[];
  projects: ProjectOption[];
  teamMembers: TeamMemberOption[];
  loadError: boolean;
  teamMembersError: boolean;
  permissions: TaskPermissions;
  initialProject?: string;
  initialStatus?: string;
  overdueBefore: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState(projects.some(project => project.id === initialProject) ? (initialProject ?? "all") : "all");
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [selectedTask, setSelectedTask] = useState<TaskRecord | null>(null);
  const [formTarget, setFormTarget] = useState<TaskRecord | null | undefined>(undefined);
  const [deletingTask, setDeletingTask] = useState<TaskRecord | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");

  const memberOptions = useMemo(() => Array.from(new Map(teamMembers.map((member) => [member.id, member.name])).entries())
    .map(([id, name]) => ({ id, name })), [teamMembers]);
  const filteredTasks = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return tasks.filter((task) => {
      const matchesQuery = !normalized || [task.title, task.description, task.project_name, task.assigned_to_name]
        .some((value) => value?.toLocaleLowerCase().includes(normalized));
      const matchesProject = projectFilter === "all" || task.project_id === projectFilter;
      const matchesStatus = statusFilter === "all"
        || (statusFilter === "overdue"
          ? Boolean(task.due_date && task.due_date < overdueBefore && task.status !== "Completed")
          : (task.status ?? "Pending") === statusFilter);
      const matchesAssignee = assigneeFilter === "all"
        || (assigneeFilter === "unassigned" ? !task.assigned_to : task.assigned_to === assigneeFilter);
      return matchesQuery && matchesProject && matchesStatus && matchesAssignee;
    });
  }, [tasks, query, projectFilter, statusFilter, assigneeFilter, overdueBefore]);

  function handleRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, task: TaskRecord) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelectedTask(task);
    }
  }

  function beginEdit(task: TaskRecord) {
    setNotice("");
    setSelectedTask(null);
    setFormTarget(task);
  }

  function beginDelete(task: TaskRecord) {
    setDeleteError("");
    setSelectedTask(null);
    setDeletingTask(task);
  }

  async function saveTask(values: TaskInput): Promise<TaskActionResult> {
    try {
      const result = formTarget
        ? await updateTask(formTarget.id, values)
        : await createTask(values);
      if (result.ok) {
        setFormTarget(undefined);
        setNotice(formTarget ? `${formTarget.title} was updated.` : `${values.title.trim()} was created.`);
        router.refresh();
      }
      return result;
    } catch {
      return { ok: false, message: "The task could not be saved. Please try again." };
    }
  }

  async function confirmDelete() {
    if (!deletingTask) return;
    setDeleting(true);
    setDeleteError("");
    let result: TaskActionResult;
    try {
      result = await deleteTask(deletingTask.id);
    } catch {
      result = { ok: false, message: "The task could not be deleted. Please try again." };
    }
    setDeleting(false);
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    setNotice(`${deletingTask.title} was deleted.`);
    setDeletingTask(null);
    router.refresh();
  }

  function clearFilters() {
    setQuery("");
    setProjectFilter("all");
    setStatusFilter("all");
    setAssigneeFilter("all");
  }

  return (
    <div className="app-page space-y-6">
      <ModuleHeader title="Tasks" description="Tasks for projects available to your account." countLabel="Task count" count={loadError ? "—" : tasks.length} icon={ClipboardCheck} action={permissions.create ? { label: "Add task", disabled: projects.length === 0, onClick: () => { setNotice(""); setFormTarget(null); } } : undefined} />

      {notice && <p role="status" className="app-feedback app-feedback-success">{notice}</p>}
      {teamMembersError && !loadError && <p role="status" className="app-feedback app-feedback-warning">Team member details could not be loaded. Existing tasks remain available; assignments may be unavailable until access is restored.</p>}

      <section aria-label="Task records" className="app-card">
        <DirectoryToolbar title="Task directory" summary={loadError ? "Records are unavailable" : `Showing ${filteredTasks.length} of ${tasks.length} tasks`}>
          <label className="app-filter-control relative"><span className="sr-only">Search task title, description, project or assigned member</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks" className="app-control py-2.5 pl-9 pr-3 text-sm" /></label>
          <label className="app-filter-control"><span className="sr-only">Filter tasks by project</span><select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)} className="app-control px-3 py-2.5 text-sm"><option value="all">All projects</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className="app-filter-control"><span className="sr-only">Filter tasks by status or due date</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="app-control px-3 py-2.5 text-sm"><option value="all">All statuses</option><option value="overdue">Overdue</option>{TASK_STATUSES.map((taskStatus) => <option key={taskStatus} value={taskStatus}>{taskStatus}</option>)}</select></label>
          <label className="app-filter-control"><span className="sr-only">Filter tasks by assigned member</span><select value={assigneeFilter} onChange={(event) => setAssigneeFilter(event.target.value)} className="app-control px-3 py-2.5 text-sm"><option value="all">All team members</option><option value="unassigned">Unassigned</option>{memberOptions.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
        </DirectoryToolbar>

        {loadError ? (
          <div role="alert" className="px-5 py-14 text-center"><p className="text-sm font-semibold text-red-800">Tasks could not be loaded</p><p className="mt-1 text-xs text-slate-500">Please try loading the task directory again.</p><button type="button" onClick={() => router.refresh()} className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">Retry</button></div>
        ) : tasks.length === 0 ? (
          <div className="px-5 py-14 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><ClipboardCheck size={20} aria-hidden="true" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No tasks available</p><p className="mt-1 text-xs text-slate-500">Tasks for your available projects will appear here.</p>{permissions.create && projects.length > 0 && <button type="button" onClick={() => setFormTarget(null)} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={16} aria-hidden="true" />Add the first task</button>}</div>
        ) : filteredTasks.length === 0 ? (
          <div className="px-5 py-12 text-center"><p className="text-sm font-semibold text-slate-800">No matching tasks</p><p className="mt-1 text-xs text-slate-500">Try different search terms or filters.</p><button type="button" onClick={clearFilters} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Clear filters</button></div>
        ) : (
          <div className="app-table-scroll" tabIndex={0} role="region" aria-label="Task directory; scroll horizontally to view all columns">
            <table className="app-data-table w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr><th scope="col" className="px-5 py-3.5">Task</th><th scope="col" className="px-5 py-3.5">Project</th><th scope="col" className="px-5 py-3.5">Assigned to</th><th scope="col" className="px-5 py-3.5">Status</th><th scope="col" className="px-5 py-3.5">Due date</th><th scope="col" className="px-5 py-3.5"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {filteredTasks.map((task) => (
                  <tr key={task.id} tabIndex={0} aria-label={`${task.title}${task.project_name ? `, ${task.project_name}` : ""}. Open task details.`} onClick={() => setSelectedTask(task)} onKeyDown={(event) => handleRowKeyDown(event, task)} className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50 focus-visible:bg-blue-50 focus-visible:outline-none">
                    <th scope="row" className="px-5 py-4 text-left"><span className="block font-semibold text-slate-800">{task.title}</span>{task.description && <span className="mt-0.5 block max-w-xs truncate text-xs font-normal text-slate-500">{task.description}</span>}</th>
                    <td className="px-5 py-4 text-slate-600">{task.project_name || "Project unavailable"}</td>
                    <td className="px-5 py-4 text-slate-600">{task.assigned_to_name || (task.assigned_to ? "Member unavailable" : "Unassigned")}</td>
                    <td className="px-5 py-4"><StatusBadge status={(task.status ?? "Pending") || "Unspecified"} /></td>
                    <td className="px-5 py-4 text-slate-600">{task.due_date ? formatDate(task.due_date) : "—"}</td>
                    <td className="px-5 py-4"><div className="flex justify-end gap-1">{permissions.update && <button type="button" aria-label={`Edit ${task.title}`} onClick={(event) => { event.stopPropagation(); beginEdit(task); }} className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><Pencil size={16} aria-hidden="true" /></button>}{permissions.delete && <button type="button" aria-label={`Delete ${task.title}`} onClick={(event) => { event.stopPropagation(); beginDelete(task); }} className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"><Trash2 size={16} aria-hidden="true" /></button>}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loadError && tasks.length > 0 && <footer className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">Tasks are loaded from Supabase and limited to projects available to your account.</footer>}
      </section>

      {selectedTask && <Dialog title="Task details" onClose={() => setSelectedTask(null)}>
        <div className="space-y-5">
          <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{selectedTask.project_name || "Project"}</p><h3 className="mt-1 text-xl font-bold text-slate-900">{selectedTask.title}</h3></div>
          <div className="flex flex-wrap items-center gap-3"><StatusBadge status={(selectedTask.status ?? "Pending") || "Unspecified"} /><span className="text-sm text-slate-600">Assigned to: {selectedTask.assigned_to_name || (selectedTask.assigned_to ? "Unavailable" : "No one")}</span></div>
          <dl className="grid gap-4 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
            <TaskDetailField icon={<ClipboardCheck size={15} />} label="Project" value={selectedTask.project_name} />
            <TaskDetailField icon={<CalendarDays size={15} />} label="Due date" value={selectedTask.due_date ? formatDate(selectedTask.due_date) : null} />
            <TaskDetailField icon={<CalendarDays size={15} />} label="Created" value={selectedTask.created_at ? formatDate(selectedTask.created_at) : null} />
          </dl>
          <div><h4 className="flex items-center gap-2 text-sm font-semibold text-slate-700"><FileText size={15} aria-hidden="true" />Description</h4><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{selectedTask.description || "No description provided."}</p></div>
          {(permissions.update || permissions.delete) && <div className="app-form-actions">{permissions.delete && <button type="button" onClick={() => beginDelete(selectedTask)} className="app-button app-button-danger inline-flex items-center justify-center gap-2"><Trash2 size={16} aria-hidden="true" />Delete task</button>}{permissions.update && <button type="button" onClick={() => beginEdit(selectedTask)} className="app-button app-button-primary inline-flex items-center justify-center gap-2"><Pencil size={16} aria-hidden="true" />Edit task</button>}</div>}
        </div>
      </Dialog>}

      {formTarget !== undefined && <TaskFormDialog key={formTarget?.id ?? "new-task"} task={formTarget} projects={projects} teamMembers={teamMembers} teamMembersError={teamMembersError} onClose={() => setFormTarget(undefined)} onSave={saveTask} />}

      {deletingTask && <Dialog title="Delete task?" onClose={() => { if (!deleting) setDeletingTask(null); }}>
        <div className="space-y-4"><p className="text-sm leading-6 text-slate-600">This will permanently delete <strong className="text-slate-900">{deletingTask.title}</strong>. This action cannot be undone.</p>{deleteError && <p role="alert" className="flex items-start gap-2 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />{deleteError}</p>}<div className="app-form-actions"><button type="button" disabled={deleting} onClick={() => setDeletingTask(null)} className="app-button app-button-secondary">Cancel</button><button type="button" disabled={deleting} onClick={confirmDelete} className="app-button app-button-danger">{deleting ? "Deleting…" : "Delete task"}</button></div></div>
      </Dialog>}
    </div>
  );
}

function TaskFormDialog({ task, projects, teamMembers, teamMembersError, onClose, onSave }: { task: TaskRecord | null; projects: ProjectOption[]; teamMembers: TeamMemberOption[]; teamMembersError: boolean; onClose: () => void; onSave: (values: TaskInput) => Promise<TaskActionResult> }) {
  const [form, setForm] = useState<TaskFormValues>(() => task ? {
    project_id: task.project_id ?? "",
    title: task.title,
    description: task.description ?? "",
    assigned_to: task.assigned_to ?? "",
    status: task.status ?? "Pending",
    due_date: task.due_date ?? "",
  } : { ...emptyForm, project_id: projects[0]?.id ?? "" });
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const projectMembers = teamMembers.filter((member) => member.project_id === form.project_id);

  function updateField(field: keyof TaskFormValues, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setSubmitError("");
  }

  function updateProject(projectId: string) {
    const currentAssigneeAvailable = teamMembers.some((member) => member.project_id === projectId && member.id === form.assigned_to);
    setForm((current) => ({ ...current, project_id: projectId, assigned_to: currentAssigneeAvailable ? current.assigned_to : "" }));
    setSubmitError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.project_id) return setSubmitError("Select a project for this task.");
    if (!form.title.trim()) return setSubmitError("Enter a task title.");
    if (form.due_date && !/^\d{4}-\d{2}-\d{2}$/.test(form.due_date)) return setSubmitError("Enter a valid due date.");
    if (form.assigned_to && !projectMembers.some((member) => member.id === form.assigned_to)) return setSubmitError("Choose a team member assigned to this project.");

    setSubmitting(true);
    setSubmitError("");
    const result = await onSave(form);
    if (!result.ok) setSubmitError(result.message);
    setSubmitting(false);
  }

  return (
    <Dialog title={task ? "Edit task" : "Create task"} onClose={() => { if (!submitting) onClose(); }} size="large">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        {teamMembersError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Team member choices could not be loaded. You can save this task without an assignee.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0"><label htmlFor="task-project" className="mb-1.5 block text-sm font-semibold text-slate-700">Project <span className="text-red-600">*</span></label><select id="task-project" required value={form.project_id} onChange={(event) => updateProject(event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"><option value="">Select a project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></div>
          <TaskField id="task-title" label="Task title" required value={form.title} onChange={(value) => updateField("title", value)} placeholder="Task title" />
          <div className="min-w-0"><label htmlFor="task-assignee" className="mb-1.5 block text-sm font-semibold text-slate-700">Assigned team member</label><select id="task-assignee" value={form.assigned_to} onChange={(event) => updateField("assigned_to", event.target.value)} disabled={!form.project_id || teamMembersError} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"><option value="">Unassigned</option>{projectMembers.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select>{form.project_id && !teamMembersError && projectMembers.length === 0 && <p className="mt-1 text-xs text-slate-500">No active team members are assigned to this project.</p>}</div>
          <div className="min-w-0"><label htmlFor="task-status" className="mb-1.5 block text-sm font-semibold text-slate-700">Status</label><select id="task-status" value={form.status} onChange={(event) => updateField("status", event.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">{TASK_STATUSES.map((taskStatus) => <option key={taskStatus} value={taskStatus}>{taskStatus}</option>)}</select></div>
          <TaskField id="task-due-date" label="Due date" type="date" value={form.due_date} onChange={(value) => updateField("due_date", value)} placeholder="" />
          <div className="min-w-0 sm:col-span-2"><label htmlFor="task-description" className="mb-1.5 block text-sm font-semibold text-slate-700">Description</label><textarea id="task-description" value={form.description} onChange={(event) => updateField("description", event.target.value)} rows={4} className="w-full resize-y rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100" placeholder="Task details or instructions" /></div>
        </div>
        {submitError && <p role="alert" className="flex items-start gap-2 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />{submitError}</p>}
        <div className="app-form-actions"><button type="button" disabled={submitting} onClick={onClose} className="app-button app-button-secondary">Cancel</button><button type="submit" disabled={submitting || projects.length === 0} className="app-button app-button-primary">{submitting ? "Saving…" : task ? "Save changes" : "Create task"}</button></div>
      </form>
    </Dialog>
  );
}

function TaskField({ id, label, value, onChange, type = "text", required = false, placeholder }: { id: string; label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; placeholder: string }) {
  return <div className="min-w-0"><label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}{required && <span className="text-red-600"> *</span>}</label><input id={id} name={id} type={type} required={required} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="app-control px-3 py-2.5 text-sm placeholder:text-slate-400" /></div>;
}

function TaskDetailField({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | null }) {
  return <div className="min-w-0"><dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">{icon}{label}</dt><dd className="mt-1 break-words text-sm text-slate-800">{value || "Not provided"}</dd></div>;
}

function formatDate(value: string) {
  const date = new Date(value.includes("T") ? value : `${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}
