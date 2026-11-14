"use client";

import { useDashboardWorkspace } from "@/components/dashboard/workspace-shell";

export function SettingsProfile() {
  const { identity } = useDashboardWorkspace();

  return (
    <div className="space-y-6 p-4 sm:p-6 md:p-8">
      <section>
        <p className="text-xs font-semibold text-blue-700">Account</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Settings</h2>
        <p className="mt-2 text-sm text-slate-500">Your profile information and assigned application roles.</p>
      </section>

      {!identity.profileAvailable && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Your profile record is unavailable. Showing the authenticated account email where available.
        </div>
      )}

      <section aria-labelledby="profile-heading" className="max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-4 border-b border-slate-100 p-5 sm:p-6">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700">{identity.initials}</span>
          <div className="min-w-0"><h3 id="profile-heading" className="truncate text-lg font-bold text-slate-900">{identity.displayName}</h3><p className="mt-0.5 truncate text-sm text-slate-500">{identity.email ?? "Email unavailable"}</p></div>
        </div>
        <dl className="grid gap-x-8 gap-y-5 p-5 sm:grid-cols-2 sm:p-6">
          <ProfileField label="Full name" value={identity.fullName ?? "Not provided"} />
          <ProfileField label="Email address" value={identity.email ?? "Unavailable"} />
          <ProfileField label="Phone" value={identity.phone || "Not provided"} />
          <ProfileField label="Account status" value={identity.isActive === null ? "Unavailable" : identity.isActive ? "Active" : "Inactive"} />
          <ProfileField label="Profile created" value={identity.createdAt ? formatDate(identity.createdAt) : "Unavailable"} />
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">Assigned roles</dt>
            <dd className="mt-2 flex flex-wrap gap-2">
              {!identity.rolesAvailable ? <span className="text-sm text-slate-500">Roles unavailable</span> : identity.roles.length > 0 ? identity.roles.map((role) => <span key={role} className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">{role}</span>) : <span className="text-sm text-slate-500">No role assigned</span>}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

function ProfileField({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</dt><dd className="mt-1.5 break-words text-sm font-medium text-slate-800">{value}</dd></div>;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}
