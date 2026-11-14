"use client";

import {
  BarChart3, BriefcaseBusiness, CheckCircle2, CircleDollarSign,
  Clock3, FileText, Plus, Users,
} from "lucide-react";
import { ProjectTable } from "./project-table";
import { useDashboardWorkspace } from "./workspace-shell";
import { sampleActivities } from "./sample-data";
import type { DashboardData } from "./types";

export function DashboardClient({ data }: { data: DashboardData }) {
  const { identity, temporaryProjects, openCreateProject, selectProject } = useDashboardWorkspace();
  const displayName = identity?.displayName || "User";
  const recentProjects = [...data.recentProjects, ...temporaryProjects];
  const statistics = [
    { title: "Total Customers", value: data.customerCountError || data.customerCount === null ? "Unavailable" : data.customerCount.toLocaleString(), caption: data.customerCountError ? "Could not load customer count" : "Visible to your account", icon: Users, tone: "blue" },
    { title: "Total Projects", value: data.projectCountError || data.projectCount === null ? "Unavailable" : data.projectCount.toLocaleString(), caption: data.projectCountError ? "Could not load project count" : "Visible to your account", icon: BriefcaseBusiness, tone: "violet" },
    { title: "Pending Quotations", value: "Coming soon", caption: "Quotation data is not connected", icon: FileText, tone: "amber" },
    { title: "Total Revenue", value: "Coming soon", caption: "Finance data is not connected", icon: CircleDollarSign, tone: "emerald" },
  ];

  return (
    <div className="space-y-7 p-4 sm:p-6 md:p-8">
      <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold text-blue-700">Friday, November 13, 2026</p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">Welcome back, {displayName}</h2>
          <p className="mt-2 text-sm text-slate-500">Here&apos;s what&apos;s happening with your business today.</p>
        </div>
        <button type="button" onClick={openCreateProject} className="inline-flex items-center justify-center gap-2 self-start rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 sm:self-auto">
          <Plus size={18} aria-hidden="true" /> Create New Project
        </button>
      </section>

      <section aria-label="Business summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statistics.map((stat) => {
          const Icon = stat.icon;
          return (
            <article key={stat.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none">
              <div className="flex items-center justify-between gap-3"><p className="text-sm font-medium text-slate-500">{stat.title}</p><span className={`rounded-xl p-3 ${stat.tone === "violet" ? "bg-violet-50 text-violet-700" : stat.tone === "amber" ? "bg-amber-50 text-amber-700" : stat.tone === "emerald" ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}><Icon size={20} aria-hidden="true" /></span></div>
              <p className="mt-4 text-3xl font-bold tracking-tight text-slate-900">{stat.value}</p>
              <p className={`mt-2 text-xs ${stat.caption.includes("Could not") ? "font-semibold text-rose-700" : "text-slate-500"}`} role={stat.caption.includes("Could not") ? "status" : undefined}>{stat.caption}</p>
            </article>
          );
        })}
      </section>

      <section className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between px-1">
            <p className="text-xs text-slate-400">Database projects visible to your account</p>
            <a href="#project-table" className="rounded-md text-xs font-semibold text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">View all</a>
          </div>
          {data.recentProjectsError && <p role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">Recent projects could not be loaded. Please try again later.</p>}
          {data.customerLookupError && <p role="status" className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Some project customer names are unavailable under your current access.</p>}
          <ProjectTable projects={recentProjects} onSelectProject={selectProject} loadError={data.recentProjectsError} />
        </div>

        <section aria-labelledby="recent-activity-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5"><h2 id="recent-activity-heading" className="font-bold text-slate-900">Sample Activity</h2><p className="mt-1 text-xs text-slate-500">Illustrative entries; not connected to live data</p></div>
          <ul className="space-y-5 p-5">
            {sampleActivities.map((activity, index) => (
              <li key={`${activity.title}-${activity.detail}`} className="flex gap-3">
                <span className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${index === 0 ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>{index === 0 ? <CheckCircle2 size={18} aria-hidden="true" /> : <Clock3 size={17} aria-hidden="true" />}</span>
                <span className="min-w-0"><span className="block text-sm font-semibold text-slate-800">{activity.title}</span><span className="mt-1 block truncate text-xs text-slate-500">{activity.detail}</span><span className="mt-1 block text-[11px] text-slate-400">{activity.time}</span></span>
              </li>
            ))}
          </ul>
        </section>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <article className="flex items-center justify-between gap-4 rounded-2xl bg-blue-700 p-6 text-white shadow-sm"><div><p className="text-sm text-blue-100">Project Management</p><h2 className="mt-2 text-xl font-bold">Stay on top of every project.</h2><p className="mt-2 text-xs text-blue-100">Track progress, teams and resources.</p></div><BriefcaseBusiness size={40} className="shrink-0 opacity-70" aria-hidden="true" /></article>
        <article className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><div><p className="text-sm text-slate-500">Business Analytics</p><h2 className="mt-2 text-xl font-bold text-slate-900">Make smarter decisions.</h2><p className="mt-2 text-xs text-slate-500">Monitor business performance and profitability.</p></div><BarChart3 size={40} className="shrink-0 text-blue-700" aria-hidden="true" /></article>
      </section>

      <footer className="border-t border-slate-200 pt-5 text-center text-xs text-slate-400">Dexter {"\u00D7"} Gridline Technologies {"\u00B7"} Sales &amp; Project Management System {"\u00B7"} 2026</footer>
    </div>
  );
}
