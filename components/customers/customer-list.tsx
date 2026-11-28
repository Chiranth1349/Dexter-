"use client";

import { useMemo, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Building2, Mail, MapPin, Pencil, Phone, Plus, Search, Trash2, UserRound, Users, X } from "lucide-react";
import { Dialog } from "@/components/dashboard/dialog";
import { createCustomer, deleteCustomer, updateCustomer, type CustomerActionResult, type CustomerInput } from "@/app/(workspace)/customers/actions";

export type CustomerRecord = {
  id: string;
  name: string;
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  company_name: string | null;
  created_at: string | null;
};

type CustomerPermissions = { create: boolean; update: boolean; delete: boolean };
type CustomerFormValues = CustomerInput;

const emptyForm: CustomerFormValues = {
  name: "",
  company_name: "",
  contact_person: "",
  email: "",
  phone: "",
  address: "",
};

function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function isDesktop() {
  return window.matchMedia("(min-width: 768px)").matches;
}

export function CustomerList({
  customers,
  loadError,
  permissions,
}: {
  customers: CustomerRecord[];
  loadError: boolean;
  permissions: CustomerPermissions;
}) {
  const router = useRouter();
  const desktop = useSyncExternalStore(subscribeDesktop, isDesktop, () => false);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [formTarget, setFormTarget] = useState<CustomerRecord | null | undefined>(undefined);
  const [deletingCustomer, setDeletingCustomer] = useState<CustomerRecord | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState("");

  const filteredCustomers = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return customers;
    return customers.filter((customer) => [customer.name, customer.company_name, customer.email, customer.contact_person]
      .some((value) => value?.toLocaleLowerCase().includes(normalized)));
  }, [customers, query]);

  function handleRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, customer: CustomerRecord) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelectedCustomer(customer);
    }
  }

  async function confirmDelete() {
    if (!deletingCustomer) return;
    setDeleting(true);
    setDeleteError("");
    const result = await deleteCustomer(deletingCustomer.id);
    setDeleting(false);
    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }
    setDeletingCustomer(null);
    setNotice(`${deletingCustomer.name} was deleted.`);
    router.refresh();
  }

  async function saveCustomer(values: CustomerInput): Promise<CustomerActionResult> {
    const result = formTarget
      ? await updateCustomer(formTarget.id, values)
      : await createCustomer(values);
    if (result.ok) {
      const message = formTarget ? `${formTarget.name} was updated.` : `${values.name.trim()} was added.`;
      setFormTarget(undefined);
      setNotice(message);
      router.refresh();
    }
    return result;
  }

  return (
    <div className="app-page space-y-6">
      <header className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h1 className="app-page-title min-w-0">Customers</h1>
          {permissions.create && <button type="button" onClick={() => { setNotice(""); setFormTarget(null); }} className="app-button app-button-primary shrink-0 px-3 text-xs sm:text-sm"><Plus size={16} aria-hidden="true" />Add customer</button>}
        </div>
        <p className="app-page-description">Customer records visible to your account.</p>
        <p className="mt-2 text-xs font-medium text-slate-500">{loadError ? "Customer count unavailable" : `${customers.length} customers`}</p>
      </header>

      {notice && <p role="status" className="app-feedback app-feedback-success">{notice}</p>}

      <section aria-label="Customer records" className="app-card">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0"><h2 className="text-sm font-bold text-slate-900">Customer directory</h2><p className="mt-1 text-xs text-slate-500">{loadError ? "Records are unavailable" : `Showing ${filteredCustomers.length} of ${customers.length} customers`}</p></div>
            {!desktop && <button type="button" aria-expanded={searchOpen} onClick={() => { if (searchOpen) setQuery(""); setSearchOpen(!searchOpen); }} className="app-button app-button-secondary shrink-0 px-3 text-xs"><Search size={16} aria-hidden="true" />{searchOpen ? "Close" : "Search"}</button>}
            {desktop && <CustomerSearch query={query} onChange={setQuery} />}
          </div>
          {!desktop && searchOpen && <div className="mt-3"><CustomerSearch query={query} onChange={setQuery} mobile /></div>}
        </div>

        {loadError ? (
          <div role="alert" className="px-5 py-14 text-center"><p className="text-sm font-semibold text-red-800">Customers could not be loaded</p><p className="mt-1 text-xs text-slate-500">Please try loading the customer directory again.</p><button type="button" onClick={() => router.refresh()} className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">Retry</button></div>
        ) : customers.length === 0 ? (
          <div className="px-5 py-14 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Users size={20} aria-hidden="true" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No customer records yet</p><p className="mt-1 text-xs text-slate-500">Customers available to your account will appear here.</p>{permissions.create && <button type="button" onClick={() => setFormTarget(null)} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"><Plus size={16} aria-hidden="true" />Add the first customer</button>}</div>
        ) : filteredCustomers.length === 0 ? (
          <div className="px-5 py-12 text-center"><p className="text-sm font-semibold text-slate-800">No matching customers</p><p className="mt-1 text-xs text-slate-500">Try another name, company, email or contact person.</p><button type="button" onClick={() => setQuery("")} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Clear search</button></div>
        ) : (
          <div className="app-table-scroll" tabIndex={0} role="region" aria-label="Customer directory; scroll horizontally to view all columns">
            <table className="app-data-table w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr><th scope="col" className="px-5 py-3.5">Customer</th><th scope="col" className="px-5 py-3.5">Contact person</th><th scope="col" className="px-5 py-3.5">Email</th><th scope="col" className="px-5 py-3.5">Phone</th><th scope="col" className="px-5 py-3.5"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {filteredCustomers.map((customer) => (
                  <tr key={customer.id} tabIndex={0} aria-label={`${customer.name}${customer.company_name ? `, ${customer.company_name}` : ""}. Open customer details.`} onClick={() => setSelectedCustomer(customer)} onKeyDown={(event) => handleRowKeyDown(event, customer)} className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50 focus-visible:bg-blue-50 focus-visible:outline-none">
                    <th scope="row" className="px-5 py-4 text-left"><span className="block font-semibold text-slate-800">{customer.name}</span>{customer.company_name && <span className="mt-0.5 block text-xs text-slate-500">{customer.company_name}</span>}</th>
                    <td className="px-5 py-4 text-slate-600">{customer.contact_person || "—"}</td>
                    <td className="px-5 py-4 text-slate-600">{customer.email || "—"}</td>
                    <td className="px-5 py-4 text-slate-600">{customer.phone || "—"}</td>
                    <td className="px-5 py-4"><div className="flex justify-end gap-1">
                      {permissions.update && <button type="button" aria-label={`Edit ${customer.name}`} onClick={(event) => { event.stopPropagation(); setNotice(""); setFormTarget(customer); }} className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><Pencil size={16} aria-hidden="true" /></button>}
                      {permissions.delete && <button type="button" aria-label={`Delete ${customer.name}`} onClick={(event) => { event.stopPropagation(); setDeleteError(""); setDeletingCustomer(customer); }} className="rounded-lg p-2 text-slate-500 transition hover:bg-white hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"><Trash2 size={16} aria-hidden="true" /></button>}
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loadError && customers.length > 0 && <footer className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">Customer records are loaded from Supabase and filtered by your account access.</footer>}
      </section>

      {selectedCustomer && <Dialog title="Customer details" onClose={() => setSelectedCustomer(null)}>
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-2xl bg-blue-50 p-4"><span className="rounded-xl bg-white p-2 text-blue-700"><Building2 size={19} aria-hidden="true" /></span><div><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Customer</p><h3 className="mt-1 text-lg font-bold text-slate-900">{selectedCustomer.name}</h3>{selectedCustomer.company_name && <p className="mt-0.5 text-sm text-slate-600">{selectedCustomer.company_name}</p>}</div></div>
          <dl className="grid gap-4 sm:grid-cols-2">
            <DetailField icon={<UserRound size={15} />} label="Contact person" value={selectedCustomer.contact_person} />
            <DetailField icon={<Mail size={15} />} label="Email" value={selectedCustomer.email} />
            <DetailField icon={<Phone size={15} />} label="Phone" value={selectedCustomer.phone} />
            <DetailField icon={<MapPin size={15} />} label="Address" value={selectedCustomer.address} />
            {selectedCustomer.created_at && <DetailField icon={<Users size={15} />} label="Added" value={formatDate(selectedCustomer.created_at)} />}
          </dl>
        </div>
      </Dialog>}

      {formTarget !== undefined && <CustomerFormDialog key={formTarget?.id ?? "new-customer"} customer={formTarget} onClose={() => setFormTarget(undefined)} onSave={saveCustomer} />}

      {deletingCustomer && <Dialog title="Delete customer?" onClose={() => { if (!deleting) setDeletingCustomer(null); }}>
        <div className="space-y-4">
          <p className="text-sm leading-6 text-slate-600">This will permanently delete <strong className="text-slate-900">{deletingCustomer.name}</strong>. This action cannot be undone.</p>
          {deleteError && <p role="alert" className="flex items-start gap-2 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />{deleteError}</p>}
          <div className="app-form-actions">
            <button type="button" disabled={deleting} onClick={() => setDeletingCustomer(null)} className="app-button app-button-secondary">Cancel</button>
            <button type="button" disabled={deleting} onClick={confirmDelete} className="app-button app-button-danger">{deleting ? "Deleting…" : "Delete customer"}</button>
          </div>
        </div>
      </Dialog>}
    </div>
  );
}

function CustomerSearch({ query, onChange, mobile = false }: { query: string; onChange: (value: string) => void; mobile?: boolean }) {
  return <label className={`relative block ${mobile ? "w-full" : "w-64 max-w-[50%]"}`}>
    <span className="sr-only">Search customers by name, company, email or contact person</span>
    <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
    <input type="search" value={query} onChange={event => onChange(event.target.value)} placeholder="Search customers" className="app-control w-full py-2.5 pl-9 pr-9 text-sm" />
    {query && <button type="button" onClick={() => onChange("")} aria-label="Clear customer search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><X size={15} aria-hidden="true" /></button>}
  </label>;
}

function CustomerFormDialog({ customer, onClose, onSave }: { customer: CustomerRecord | null; onClose: () => void; onSave: (values: CustomerInput) => Promise<CustomerActionResult> }) {
  const [form, setForm] = useState<CustomerFormValues>(() => customer ? {
    name: customer.name,
    company_name: customer.company_name ?? "",
    contact_person: customer.contact_person ?? "",
    email: customer.email ?? "",
    phone: customer.phone ?? "",
    address: customer.address ?? "",
  } : emptyForm);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function updateField(field: keyof CustomerFormValues, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setSubmitError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.name.trim()) {
      setSubmitError("Enter a customer name.");
      return;
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setSubmitError("Enter a valid email address or leave the email blank.");
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    const result = await onSave(form);
    if (!result.ok) setSubmitError(result.message);
    setSubmitting(false);
  }

  return (
    <Dialog title={customer ? "Edit customer" : "Add customer"} onClose={() => { if (!submitting) onClose(); }} size="large">
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="customer-name" label="Customer name" required value={form.name} onChange={(value) => updateField("name", value)} placeholder="Customer or account name" />
          <FormField id="customer-company" label="Company" value={form.company_name} onChange={(value) => updateField("company_name", value)} placeholder="Company name" />
          <FormField id="customer-contact" label="Contact person" value={form.contact_person} onChange={(value) => updateField("contact_person", value)} placeholder="Full name" />
          <FormField id="customer-email" label="Email" type="email" value={form.email} onChange={(value) => updateField("email", value)} placeholder="name@example.com" />
          <FormField id="customer-phone" label="Phone" type="tel" value={form.phone} onChange={(value) => updateField("phone", value)} placeholder="Phone number" />
          <FormField id="customer-address" label="Address" value={form.address} onChange={(value) => updateField("address", value)} placeholder="Business address" />
        </div>

        {submitError && <p role="alert" className="flex items-start gap-2 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />{submitError}</p>}

        <div className="app-form-actions">
          <button type="button" disabled={submitting} onClick={onClose} className="app-button app-button-secondary">Cancel</button>
          <button type="submit" disabled={submitting} className="app-button app-button-primary">{submitting ? "Saving…" : customer ? "Save changes" : "Add customer"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function FormField({ id, label, value, onChange, type = "text", required = false, placeholder }: { id: string; label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean; placeholder: string }) {
  return <div className="min-w-0"><label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}{required && <span aria-hidden="true"> <span className="text-red-600">*</span></span>}</label><input id={id} name={id} type={type} required={required} aria-required={required} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="app-control px-3 py-2.5 text-sm placeholder:text-slate-400" /></div>;
}

function DetailField({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | null }) {
  return <div className="min-w-0"><dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">{icon}{label}</dt><dd className="mt-1 break-words text-sm text-slate-800">{value || "Not provided"}</dd></div>;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}
