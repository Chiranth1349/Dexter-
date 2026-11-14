"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { Building2, Mail, MapPin, Phone, Search, UserRound, Users, X } from "lucide-react";
import { Dialog } from "@/components/dashboard/dialog";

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

export function CustomerList({ customers, loadError }: { customers: CustomerRecord[]; loadError: boolean }) {
  const [query, setQuery] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const filteredCustomers = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return customers;
    return customers.filter((customer) => [customer.name, customer.company_name, customer.contact_person, customer.email, customer.phone]
      .some((value) => value?.toLocaleLowerCase().includes(normalized)));
  }, [customers, query]);

  function handleRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, customer: CustomerRecord) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelectedCustomer(customer);
    }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 md:p-8">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div><p className="text-xs font-semibold text-blue-700">Workspace / Customers</p><h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Customers</h2><p className="mt-2 text-sm text-slate-500">Customer records visible to your account.</p></div>
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><Users size={19} aria-hidden="true" /></span>
          <span><span className="block text-xs font-medium text-slate-500">Customer count</span><span className="block text-xl font-bold text-slate-900">{loadError ? "—" : customers.length}</span></span>
        </div>
      </section>

      <section aria-label="Customer records" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div><h3 className="font-bold text-slate-900">Customer directory</h3><p className="mt-1 text-xs text-slate-500">{loadError ? "Records are unavailable" : `Showing ${filteredCustomers.length} of ${customers.length} customers`}</p></div>
          <label className="relative w-full sm:max-w-xs"><span className="sr-only">Search customers</span><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, company or contact" className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-9 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear customer search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><X size={15} aria-hidden="true" /></button>}</label>
        </div>

        {loadError ? (
          <div role="alert" className="px-5 py-14 text-center"><p className="text-sm font-semibold text-red-800">Customers could not be loaded</p><p className="mt-1 text-xs text-slate-500">Please refresh and try again. Your access is governed by your account’s database permissions.</p></div>
        ) : customers.length === 0 ? (
          <div className="px-5 py-14 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Users size={20} aria-hidden="true" /></span><p className="mt-3 text-sm font-semibold text-slate-800">No customer records yet</p><p className="mt-1 text-xs text-slate-500">Customers available to your account will appear here.</p></div>
        ) : filteredCustomers.length === 0 ? (
          <div className="px-5 py-12 text-center"><p className="text-sm font-semibold text-slate-800">No matching customers</p><p className="mt-1 text-xs text-slate-500">Try another name, company or contact detail.</p><button type="button" onClick={() => setQuery("")} className="mt-3 rounded-lg px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50">Clear search</button></div>
        ) : (
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Customer directory; scroll horizontally to view all columns">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-400"><tr><th scope="col" className="px-5 py-3.5">Customer</th><th scope="col" className="px-5 py-3.5">Contact person</th><th scope="col" className="px-5 py-3.5">Email</th><th scope="col" className="px-5 py-3.5">Phone</th><th scope="col" className="px-5 py-3.5"><span className="sr-only">Details</span></th></tr></thead>
              <tbody>
                {filteredCustomers.map((customer) => (
                  <tr key={customer.id} tabIndex={0} aria-label={`${customer.name}${customer.company_name ? `, ${customer.company_name}` : ""}. Open customer details.`} onClick={() => setSelectedCustomer(customer)} onKeyDown={(event) => handleRowKeyDown(event, customer)} className="cursor-pointer border-t border-slate-100 transition hover:bg-blue-50/50 focus-visible:bg-blue-50 focus-visible:outline-none">
                    <th scope="row" className="px-5 py-4 text-left"><span className="block font-semibold text-slate-800">{customer.name}</span>{customer.company_name && <span className="mt-0.5 block text-xs text-slate-500">{customer.company_name}</span>}</th>
                    <td className="px-5 py-4 text-slate-600">{customer.contact_person || "—"}</td>
                    <td className="px-5 py-4 text-slate-600">{customer.email || "—"}</td>
                    <td className="px-5 py-4 text-slate-600">{customer.phone || "—"}</td>
                    <td className="px-5 py-4 text-right text-slate-400"><span aria-hidden="true">›</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!loadError && customers.length > 0 && <footer className="border-t border-slate-100 px-5 py-3 text-xs text-slate-400">Customer records are loaded from Supabase and filtered by the current database permissions.</footer>}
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
