
import {
  LayoutDashboard,
  Users,
  BriefcaseBusiness,
  FileText,
  ClipboardList,
  Package,
  Receipt,
  BarChart3,
  Settings,
  Search,
  Bell,
  Plus,
  ArrowUpRight,
  Clock3,
  CheckCircle2,
  CircleDollarSign,
  Menu,
} from "lucide-react";

const navigation = [
  { label: "Overview", icon: LayoutDashboard, active: true },
  { label: "Customers", icon: Users },
  { label: "Sales & Quotations", icon: FileText },
  { label: "Tenders", icon: ClipboardList },
  { label: "Projects", icon: BriefcaseBusiness },
  { label: "Materials", icon: Package },
  { label: "Finance", icon: Receipt },
  { label: "Reports", icon: BarChart3 },
];

const projects = [
  { name: "Commercial Building – HSR", client: "ABC Constructions", progress: 75, status: "Ongoing" },
  { name: "Electrical Infrastructure", client: "Metro Developers", progress: 48, status: "Ongoing" },
  { name: "Industrial Power Installation", client: "XYZ Industries", progress: 90, status: "Near completion" },
  { name: "Office Renovation", client: "Global Solutions", progress: 25, status: "Planning" },
];

const activities = [
  { title: "Project status updated", detail: "Commercial Building – HSR", time: "10 minutes ago" },
  { title: "New customer added", detail: "ABC Constructions", time: "1 hour ago" },
  { title: "Quotation prepared", detail: "QT-2026-014", time: "3 hours ago" },
  { title: "Site visit report submitted", detail: "Electrical Infrastructure", time: "Yesterday" },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-800">

      {/* SIDEBAR */}
      <aside className="fixed left-0 top-0 z-20 hidden h-screen w-64 flex-col border-r border-slate-200 bg-white lg:flex">

        <div className="flex h-20 items-center gap-3 border-b border-slate-100 px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-lg font-bold text-white">
            G
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">GRIDLINE</h1>
            <p className="text-[10px] font-semibold tracking-[2px] text-slate-400">BUSINESS MANAGEMENT</p>
          </div>
        </div>

        <div className="px-4 py-6">
          <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[2px] text-slate-400">
            Workspace
          </p>

          <nav className="space-y-1">
            {navigation.map((item) => (
              <a
                key={item.label}
                href="#"
                className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                  item.active
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <item.icon size={19} />
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="mt-auto border-t border-slate-100 p-4">
          <a href="#" className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-slate-500 hover:bg-slate-50">
            <Settings size={19} />
            Settings
          </a>

          <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700">
              AM
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">Administrator</p>
              <p className="text-xs text-slate-400">System Admin</p>
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="lg:ml-64">

        {/* TOP BAR */}
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur md:px-8">

          <div className="flex items-center gap-3">
            <button className="rounded-lg p-2 text-slate-500 lg:hidden">
              <Menu size={23} />
            </button>
            <div>
              <p className="text-xs text-slate-400">Workspace / Overview</p>
              <h2 className="text-lg font-bold text-slate-900">Dashboard</h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 md:flex">
              <Search size={17} className="text-slate-400" />
              <input
                placeholder="Search anything..."
                className="w-36 bg-transparent text-sm outline-none lg:w-48"
              />
            </div>

            <button className="relative rounded-xl border border-slate-200 p-2.5 text-slate-500">
              <Bell size={19} />
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-red-500" />
            </button>

            <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-700 sm:flex">
              AM
            </div>
          </div>
        </header>

        {/* DASHBOARD */}
        <div className="space-y-7 p-5 md:p-8">

          {/* WELCOME */}
          <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-medium text-blue-700">Friday, November 13, 2026</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
                Welcome back, Administrator
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Here's what's happening with your business today.
              </p>
            </div>

            <button className="flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800">
              <Plus size={18} />
              Create New Project
            </button>
          </section>

          {/* STATISTICS */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

            {[
              { title: "Total Customers", value: "128", change: "+12.5%", icon: Users, color: "blue" },
              { title: "Active Projects", value: "24", change: "+8.2%", icon: BriefcaseBusiness, color: "violet" },
              { title: "Pending Quotations", value: "16", change: "5 awaiting", icon: FileText, color: "amber" },
              { title: "Total Revenue", value: "₹48.5L", change: "+14.8%", icon: CircleDollarSign, color: "emerald" },
            ].map((stat) => (
              <div key={stat.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-500">{stat.title}</p>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <stat.icon size={21} className="text-blue-700" />
                  </div>
                </div>
                <h3 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">
                  {stat.value}
                </h3>
                <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-emerald-600">
                  <ArrowUpRight size={14} />
                  {stat.change}
                  <span className="font-normal text-slate-400">this month</span>
                </p>
              </div>
            ))}
          </section>

          {/* PROJECTS AND ACTIVITIES */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">

            {/* PROJECT TABLE */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white xl:col-span-2">
              <div className="flex items-center justify-between border-b border-slate-100 p-5">
                <div>
                  <h3 className="font-bold text-slate-900">Recent Projects</h3>
                  <p className="mt-1 text-xs text-slate-400">Monitor your ongoing work</p>
                </div>
                <button className="text-sm font-semibold text-blue-700">View all</button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-400">
                    <tr>
                      <th className="px-5 py-4 font-semibold">PROJECT</th>
                      <th className="px-5 py-4 font-semibold">CLIENT</th>
                      <th className="px-5 py-4 font-semibold">PROGRESS</th>
                      <th className="px-5 py-4 font-semibold">STATUS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {projects.map((project) => (
                      <tr key={project.name} className="border-t border-slate-100">
                        <td className="px-5 py-4 font-semibold text-slate-800">{project.name}</td>
                        <td className="px-5 py-4 text-slate-500">{project.client}</td>
                        <td className="min-w-32 px-5 py-4">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{ width: `${project.progress}%` }}
                              />
                            </div>
                            <span className="text-xs text-slate-500">{project.progress}%</span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className="whitespace-nowrap rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                            {project.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ACTIVITY */}
            <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 p-5">
                <h3 className="font-bold text-slate-900">Recent Activity</h3>
                <p className="mt-1 text-xs text-slate-400">Latest business updates</p>
              </div>

              <div className="space-y-5 p-5">
                {activities.map((activity, index) => (
                  <div key={index} className="flex gap-3">
                    <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                      {index === 0 ? <CheckCircle2 size={18} /> : <Clock3 size={18} />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800">{activity.title}</p>
                      <p className="mt-1 truncate text-xs text-slate-500">{activity.detail}</p>
                      <p className="mt-1 text-[11px] text-slate-400">{activity.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* BOTTOM INFO */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">

            <div className="flex items-center justify-between rounded-2xl bg-blue-700 p-6 text-white">
              <div>
                <p className="text-sm text-blue-100">Project Management</p>
                <h3 className="mt-2 text-xl font-bold">Stay on top of every project.</h3>
                <p className="mt-2 text-xs text-blue-100">Track progress, teams and resources.</p>
              </div>
              <BriefcaseBusiness size={42} className="shrink-0 opacity-70" />
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-6">
              <div>
                <p className="text-sm text-slate-400">Business Analytics</p>
                <h3 className="mt-2 text-xl font-bold text-slate-900">Make smarter decisions.</h3>
                <p className="mt-2 text-xs text-slate-500">Monitor business performance and profitability.</p>
              </div>
              <BarChart3 size={42} className="shrink-0 text-blue-700" />
            </div>

          </section>

          <footer className="border-t border-slate-200 pt-5 text-center text-xs text-slate-400">
            Dexter × Gridline Technologies · Sales & Project Management System · 2026
          </footer>

        </div>
      </main>
    </div>
  );
}
