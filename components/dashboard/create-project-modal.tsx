"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, CalendarDays, MapPin } from "lucide-react";
import { Dialog } from "./dialog";
import type { DashboardProject } from "./types";

type ProjectForm = {
  name: string;
  client: string;
  location: string;
  startDate: string;
  description: string;
};

type FieldErrors = Partial<Record<keyof ProjectForm, string>>;

type CreateProjectModalProps = {
  customers: string[];
  onClose: () => void;
  onCreate: (project: Omit<DashboardProject, "id">) => Promise<void>;
};

const emptyForm: ProjectForm = { name: "", client: "", location: "", startDate: "", description: "" };

export function CreateProjectModal({ customers, onClose, onCreate }: CreateProjectModalProps) {
  const [form, setForm] = useState<ProjectForm>(emptyForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function updateField(field: keyof ProjectForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setSubmitError("");
  }

  function validate(): FieldErrors {
    const nextErrors: FieldErrors = {};
    if (!form.name.trim()) nextErrors.name = "Enter a project name.";
    if (!form.client) nextErrors.client = "Select a customer.";
    if (!form.location.trim()) nextErrors.location = "Enter the project location.";
    if (!form.startDate) nextErrors.startDate = "Choose a start date.";
    return nextErrors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setSubmitError("");
    try {
      await onCreate({
        name: form.name.trim(),
        client: form.client,
        location: form.location.trim(),
        startDate: form.startDate,
        description: form.description.trim() || undefined,
        status: "Planning",
      });
      setForm(emptyForm);
      onClose();
    } catch {
      setSubmitError("The project could not be added. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog title="Create a project" onClose={() => { if (!submitting) onClose(); }}>
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          This project is temporary for this session and will disappear when you reload the page.
        </div>

        <Field label="Project name" error={errors.name}>
          <input
            id="project-name"
            name="name"
            value={form.name}
            onChange={(event) => updateField("name", event.target.value)}
            required
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "project-name-error" : undefined}
            autoComplete="off"
            className={inputClass(Boolean(errors.name))}
            placeholder="e.g. Warehouse lighting upgrade"
          />
        </Field>

        <Field label="Customer" error={errors.client}>
          <select
            id="project-customer"
            name="client"
            value={form.client}
            onChange={(event) => updateField("client", event.target.value)}
            required
            aria-required="true"
            aria-invalid={Boolean(errors.client)}
            aria-describedby={errors.client ? "project-customer-error" : undefined}
            className={inputClass(Boolean(errors.client))}
          >
            <option value="">Choose an available customer</option>
            {customers.map((customer) => <option key={customer} value={customer}>{customer}</option>)}
          </select>
          {customers.length === 0 && <p className="mt-1 text-xs text-amber-700">There are no customer records available to select.</p>}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project location" error={errors.location}>
            <div className="relative">
              <MapPin size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="project-location"
                name="location"
                value={form.location}
                onChange={(event) => updateField("location", event.target.value)}
                required
                aria-required="true"
                aria-invalid={Boolean(errors.location)}
                aria-describedby={errors.location ? "project-location-error" : undefined}
                autoComplete="street-address"
                className={`${inputClass(Boolean(errors.location))} pl-9`}
                placeholder="City or site address"
              />
            </div>
          </Field>

          <Field label="Start date" error={errors.startDate}>
            <div className="relative">
              <CalendarDays size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                id="project-start-date"
                name="startDate"
                type="date"
                value={form.startDate}
                onChange={(event) => updateField("startDate", event.target.value)}
                required
                aria-required="true"
                aria-invalid={Boolean(errors.startDate)}
                aria-describedby={errors.startDate ? "project-start-date-error" : undefined}
                className={`${inputClass(Boolean(errors.startDate))} pl-9`}
              />
            </div>
          </Field>
        </div>

        <Field label="Description (optional)">
          <textarea
            id="project-description"
            name="description"
            value={form.description}
            onChange={(event) => updateField("description", event.target.value)}
            maxLength={600}
            rows={3}
            className={`${inputClass(false)} resize-y`}
            placeholder="Add a short project overview"
          />
        </Field>

        {submitError && <p role="alert" className="flex items-start gap-2 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />{submitError}</p>}

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={submitting} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
            Cancel
          </button>
          <button type="submit" disabled={submitting || customers.length === 0} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">
            {submitting ? "Adding project…" : "Add temporary project"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  const id = label === "Project name" ? "project-name" : label === "Customer" ? "project-customer" : label === "Project location" ? "project-location" : label === "Start date" ? "project-start-date" : "project-description";
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</label>
      {children}
      {error && <p id={errorId} className="mt-1.5 text-xs font-medium text-red-700">{error}</p>}
    </div>
  );
}

function inputClass(invalid: boolean) {
  return `w-full rounded-xl border bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100 ${invalid ? "border-red-400" : "border-slate-200"}`;
}
