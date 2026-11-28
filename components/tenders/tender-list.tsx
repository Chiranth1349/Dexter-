"use client";
import { useMoney, useWorkspaceCurrency } from "@/components/settings/workspace-currency";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CalendarClock, ClipboardList, Pencil, Search, Trash2 } from "lucide-react";
import { Dialog } from "@/components/dashboard/dialog";
import { DirectoryToolbar } from "@/components/ui/directory-toolbar";
import { ModuleHeader } from "@/components/ui/module-header";
import { TENDER_STATUSES } from "@/lib/statuses";
import { createTender, deleteTender, updateTender, type TenderInput, type TenderResult } from "@/app/(workspace)/tenders/actions";

import { deleteTenderDocument, uploadTenderDocument } from "@/app/(workspace)/tenders/actions";
import { type TenderDocument } from "@/lib/tenders/documents";

export type TenderRecord = { id: string; tender_number: string; title: string; description: string | null; issuing_organization: string; customer_id: string | null; project_id: string | null; submission_deadline: string; estimated_amount: number | string; quoted_amount: number | string; status: string; owner_id: string; created_at: string; updated_at: string; tender_documents: TenderDocument[] };
type CustomerOption = { id: string; name: string };
type ProjectOption = { id: string; name: string; customer_id: string | null };

export function TenderList({ tenders, customers, projects, referenceTime, permissions, schemaUnavailable = false, loadError = false }: { tenders: TenderRecord[]; customers: CustomerOption[]; projects: ProjectOption[]; referenceTime: string; permissions: { create: boolean; update: boolean; delete: boolean }; schemaUnavailable?: boolean; loadError?: boolean }) {
  const money = useMoney();
  const router = useRouter();
  const [query, setQuery] = useState(""); const [status, setStatus] = useState(""); const [customer, setCustomer] = useState(""); const [deadline, setDeadline] = useState("");
  const [selectedTender, setDetails] = useState<TenderRecord | null>(null); const [formTarget, setFormTarget] = useState<TenderRecord | null | undefined>(undefined); const [deleting, setDeleting] = useState<TenderRecord | null>(null);
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const customerName = (id: string | null) => customers.find((item) => item.id === id)?.name ?? (id ? "Unavailable customer" : "No customer");
  const needle = query.trim().toLowerCase();
  const filtered = tenders.filter((tender) => (!status || tender.status === status) && (!customer || tender.customer_id === customer) && (!deadline || deadlineState(tender.submission_deadline, referenceTime) === deadline) && (!needle || [tender.tender_number, tender.title, tender.issuing_organization, customerName(tender.customer_id)].some((value) => value.toLowerCase().includes(needle))));

  const details = selectedTender ? tenders.find(tender => tender.id === selectedTender.id) : undefined;

  async function save(input: TenderInput): Promise<TenderResult> { const result = formTarget ? await updateTender(formTarget.id, input) : await createTender(input); if (result.ok) { setFormTarget(undefined); setNotice(formTarget ? "Tender updated." : "Tender created."); router.refresh(); } return result; }
  async function remove() { if (!deleting) return; setBusy(true); setError(""); const result = await deleteTender(deleting.id); setBusy(false); if (!result.ok) return setError(result.message); setDeleting(null); setNotice("Tender deleted."); router.refresh(); }

  return <div className="app-page space-y-6">
    <ModuleHeader title="Tenders" description="Track bid preparation, deadlines, customers, submissions and outcomes." countLabel="Tender count" count={schemaUnavailable || loadError ? "—" : tenders.length} icon={ClipboardList} action={permissions.create && !schemaUnavailable && !loadError ? { label: "Create tender", disabled: schemaUnavailable, onClick: () => setFormTarget(null) } : undefined} />
    {notice && <p role="status" className="app-feedback app-feedback-success">{notice}</p>}
    {schemaUnavailable ? <MigrationState /> : <section className="app-card" aria-label="Tender records">
      <DirectoryToolbar title="Tender directory" summary={loadError ? "Records are unavailable" : `Showing ${filtered.length} of ${tenders.length} tenders`}>
        <label className="app-filter-control relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><span className="sr-only">Search tenders</span><input type="search" className="app-control py-2.5 pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tenders" /></label>
        <Filter label="status" value={status} onChange={setStatus} all="All statuses" options={TENDER_STATUSES.map((value) => ({ id: value, name: value }))} />
        <Filter label="customer" value={customer} onChange={setCustomer} all="All customers" options={customers} />
        <Filter label="deadline" value={deadline} onChange={setDeadline} all="All deadlines" options={[{ id: "Overdue", name: "Overdue" }, { id: "Due soon", name: "Due within 7 days" }, { id: "Upcoming", name: "Upcoming" }]} />
        {(query || status || customer || deadline) && <button type="button" className="app-button app-button-secondary" onClick={() => { setQuery(""); setStatus(""); setCustomer(""); setDeadline(""); }}>Clear filters</button>}
      </DirectoryToolbar>
      {loadError ? <Empty text="Tenders could not be loaded" /> : filtered.length === 0 ? <Empty text={tenders.length ? "No tenders match the selected filters" : "No tenders yet"} /> : <div className="app-table-scroll" tabIndex={0} role="region" aria-label="Tender directory; scroll horizontally to view all columns"><table className="app-data-table w-full min-w-[1050px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-4">Tender</th><th className="p-4">Organization / customer</th><th className="p-4">Deadline</th><th className="p-4">Status</th><th className="p-4">Estimated / quoted</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{filtered.map((tender) => <tr key={tender.id} tabIndex={0} className="cursor-pointer border-t border-slate-100 hover:bg-blue-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600" onClick={() => setDetails(tender)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setDetails(tender); } }}><th className="p-4"><span className="block font-semibold text-slate-900">{tender.title}</span><span className="text-xs text-slate-500">{tender.tender_number}</span></th><td className="p-4 text-slate-700">{tender.issuing_organization}<span className="block text-xs text-slate-500">{customerName(tender.customer_id)}</span></td><td className="p-4"><Deadline value={tender.submission_deadline} status={tender.status} /></td><td className="p-4"><StatusBadge value={tender.status} /></td><td className="p-4 text-slate-700">{money(tender.estimated_amount)} / {money(tender.quoted_amount)}</td><td className="p-4"><div className="flex justify-end">{permissions.update && <button type="button" aria-label={`Edit ${tender.title}`} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-blue-700 focus-visible:ring-2 focus-visible:ring-blue-600" onClick={(event) => { event.stopPropagation(); setFormTarget(tender); }}><Pencil size={16} /></button>}{permissions.delete && <button type="button" aria-label={`Delete ${tender.title}`} className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-red-700 focus-visible:ring-2 focus-visible:ring-red-600" onClick={(event) => { event.stopPropagation(); setDeleting(tender); setError(""); }}><Trash2 size={16} /></button>}</div></td></tr>)}</tbody></table></div>}
    </section>}
    {details && <Dialog title="Tender details" onClose={() => setDetails(null)}><div className="space-y-4"><div><p className="text-xs font-semibold text-blue-700">{details.tender_number}</p><h3 className="text-xl font-bold text-slate-900">{details.title}</h3><p className="text-sm text-slate-600">{details.issuing_organization}</p></div><div className="flex flex-wrap gap-2"><StatusBadge value={details.status} /><Deadline value={details.submission_deadline} status={details.status} /></div><p className="text-sm leading-6 text-slate-600">{details.description || "No description provided."}</p><dl className="grid grid-cols-2 gap-4"><Detail label="Customer" value={customerName(details.customer_id)} /><Detail label="Submission deadline" value={formatDateTime(details.submission_deadline)} /><Detail label="Estimated amount" value={money(details.estimated_amount)} /><Detail label="Quoted amount" value={money(details.quoted_amount)} /></dl><TenderDocuments tender={details} writable={permissions.update} onChange={() => router.refresh()} /></div></Dialog>}
    {formTarget !== undefined && <TenderForm item={formTarget} customers={customers} projects={projects} onClose={() => setFormTarget(undefined)} onSave={save} />}
    {deleting && <Dialog title="Delete tender?" onClose={() => !busy && setDeleting(null)}><p className="text-sm text-slate-600">Delete <strong className="text-slate-900">{deleting.title}</strong>? This cannot be undone.</p>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="app-form-actions mt-5"><button type="button" disabled={busy} className="app-button app-button-secondary" onClick={() => setDeleting(null)}>Cancel</button><button type="button" disabled={busy} className="app-button app-button-danger" onClick={remove}>{busy ? "Deleting…" : "Delete tender"}</button></div></Dialog>}
  </div>;
}

function TenderDocuments({ tender, writable, onChange }: {
  tender: TenderRecord; writable: boolean; onChange: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const pending = useRef(false);
  async function run(operation: () => Promise<TenderResult>, success: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await operation();
      setMessage(result.ok ? success : result.message);
    } catch {
      setMessage("The document operation could not be confirmed.");
    } finally {
      onChange();
      pending.current = false;
      setBusy(false);
    }
  }

  return <section className="space-y-3 border-t border-slate-200 pt-4" aria-label="Tender documents">
    <h3 className="text-sm font-semibold">Documents</h3>
    {tender.tender_documents.length ? <ul className="space-y-2">
      {tender.tender_documents.map(document => <li key={document.id} className="flex items-center justify-between gap-3">
        <a className="break-all text-sm text-blue-700 underline" href={`/tenders/documents/${document.id}`} download>
          {document.file_name}
        </a>
        {writable && <button className="app-button app-button-secondary" type="button" disabled={busy}
          onClick={() => {
            if (window.confirm(`Remove ${document.file_name}?`)) {
              void run(() => deleteTenderDocument(tender.id, document.id), "Document removed.");
            }
          }}>Remove</button>}
      </li>)}
    </ul> : <p className="text-sm text-slate-600">No documents attached.</p>}
    {writable && <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      const host = event.currentTarget;
      const form = new FormData(host);
      void run(async () => {
        const result = await uploadTenderDocument(tender.id, form);
        if (result.ok) host.reset();
        return result;
      }, "Document uploaded.");
    }}>
      <label className="block text-sm">PDF up to 900 KiB
        <input className="app-control block w-full p-2" type="file" name="document" accept=".pdf,application/pdf" required disabled={busy} />
      </label>
      <button className="app-button app-button-secondary" type="submit" disabled={busy}>Upload PDF</button>
    </form>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}

function TenderForm({ item, customers, projects, onClose, onSave }: { item: TenderRecord | null; customers: CustomerOption[]; projects: ProjectOption[]; onClose: () => void; onSave: (input: TenderInput) => Promise<TenderResult> }) {
  const { currency } = useWorkspaceCurrency();
  const [form, setForm] = useState<TenderInput>(() => item ? { title: item.title, description: item.description ?? "", issuing_organization: item.issuing_organization, customer_id: item.customer_id ?? "", project_id: item.project_id ?? "", submission_deadline: toLocalDateTime(item.submission_deadline), estimated_amount: Number(item.estimated_amount), quoted_amount: Number(item.quoted_amount), status: item.status } : { title: "", description: "", issuing_organization: "", customer_id: "", project_id: "", submission_deadline: "", estimated_amount: 0, quoted_amount: 0, status: "Draft" });
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const update = (key: keyof TenderInput, value: string | number) => { setForm((current) => ({ ...current, [key]: value })); setError(""); };
  async function submit(event: FormEvent) { event.preventDefault(); setBusy(true); const deadline = new Date(form.submission_deadline); if (!Number.isFinite(deadline.getTime())) { setError("Enter a valid submission deadline."); setBusy(false); return; } const result = await onSave({ ...form, submission_deadline: deadline.toISOString() }); if (!result.ok) setError(result.message); setBusy(false); }
  return <Dialog title={item ? "Edit tender" : "Create tender"} size="large" onClose={() => !busy && onClose()}><form onSubmit={submit} className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><Field label="Tender title"><input required className="app-control p-2.5" value={form.title} onChange={(event) => update("title", event.target.value)} /></Field><Field label="Issuing organization"><input required className="app-control p-2.5" value={form.issuing_organization} onChange={(event) => update("issuing_organization", event.target.value)} /></Field><Field label="Customer"><select className="app-control p-2.5" value={form.customer_id} onChange={(event) => setForm(current => { const customer = event.target.value; return { ...current, customer_id: customer, project_id: !customer || projects.some(project => project.id === current.project_id && project.customer_id === customer) ? current.project_id : "" }; })}><option value="">No customer association</option>{customers.map((value) => <option key={value.id} value={value.id}>{value.name}</option>)}</select></Field><Field label="Project"><select className="app-control p-2.5" value={form.project_id} onChange={(event) => update("project_id", event.target.value)}><option value="">No project association</option>{projects.filter((project) => !form.customer_id || project.customer_id === form.customer_id).map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></Field><Field label="Submission deadline"><input required type="datetime-local" className="app-control p-2.5" value={form.submission_deadline} onChange={(event) => update("submission_deadline", event.target.value)} /></Field><Field label="Status"><select className="app-control p-2.5" value={form.status} onChange={(event) => update("status", event.target.value)}>{TENDER_STATUSES.map((value) => <option key={value}>{value}</option>)}</select></Field><Field label={`Estimated amount (${currency})`}><input type="number" min="0" step="0.01" className="app-control p-2.5" value={form.estimated_amount} onChange={(event) => update("estimated_amount", Number(event.target.value))} /></Field><Field label={`Quoted amount (${currency})`}><input type="number" min="0" step="0.01" className="app-control p-2.5" value={form.quoted_amount} onChange={(event) => update("quoted_amount", Number(event.target.value))} /></Field></div><Field label="Description"><textarea rows={4} className="app-control p-2.5" value={form.description} onChange={(event) => update("description", event.target.value)} /></Field>{error && <p role="alert" className="flex gap-2 text-sm text-red-700"><AlertCircle size={17} />{error}</p>}<div className="app-form-actions"><button type="button" disabled={busy} className="app-button app-button-secondary" onClick={onClose}>Cancel</button><button type="submit" disabled={busy} className="app-button app-button-primary">{busy ? "Saving…" : "Save tender"}</button></div></form></Dialog>;
}

function Filter({ label, value, onChange, all, options }: { label: string; value: string; onChange: (value: string) => void; all: string; options: { id: string; name: string }[] }) { return <label className="app-filter-control"><span className="sr-only">Filter by {label}</span><select className="app-control px-3 py-2.5" value={value} onChange={(event) => onChange(event.target.value)}><option value="">{all}</option>{options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>; }
function Field({ label, children }: { label: string; children: ReactNode }) { return <label><span className="mb-1 block text-sm font-semibold text-slate-700">{label}</span>{children}</label>; }
function StatusBadge({ value }: { value: string }) { const styles: Record<string, string> = { Draft: "bg-slate-100 text-slate-700", Preparing: "bg-blue-100 text-blue-800", Submitted: "bg-violet-100 text-violet-800", Won: "bg-emerald-100 text-emerald-800", Lost: "bg-rose-100 text-rose-800", Withdrawn: "bg-amber-100 text-amber-800" }; return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${styles[value] ?? styles.Draft}`}>{value}</span>; }
function Deadline({ value, status }: { value: string; status: string }) { const state = deadlineState(value); const closed = ["Won", "Lost", "Withdrawn"].includes(status); const styles = closed ? "bg-slate-100 text-slate-600" : state === "Overdue" ? "bg-rose-100 text-rose-800" : state === "Due soon" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700"; return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}><CalendarClock size={13} />{closed ? formatDateTime(value) : `${state} · ${formatDateTime(value)}`}</span>; }
function deadlineState(value: string, referenceTime = new Date().toISOString()) { const difference = new Date(value).getTime() - new Date(referenceTime).getTime(); if (difference < 0) return "Overdue"; if (difference <= 7 * 24 * 60 * 60 * 1000) return "Due soon"; return "Upcoming"; }
function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="text-sm text-slate-900">{value}</dd></div>; }
function Empty({ text }: { text: string }) { return <div className="p-12 text-center text-sm font-semibold text-slate-600">{text}</div>; }
function MigrationState() { return <section className="app-card p-8 text-center"><AlertCircle className="mx-auto text-amber-600" /><h2 className="mt-3 font-bold text-slate-900">Tender migration required</h2><p className="mt-2 text-sm text-slate-600">Tender reads and writes remain disabled until the proposed database migration is reviewed and applied.</p></section>; }
function formatDateTime(value: string) { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(parsed); }
function toLocalDateTime(value: string) { const date = new Date(value); if (Number.isNaN(date.getTime())) return value.slice(0, 16); const offset = date.getTimezoneOffset() * 60_000; return new Date(date.getTime() - offset).toISOString().slice(0, 16); }
