export default function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" className="app-page space-y-7">
      <span className="sr-only">Loading dashboard data</span>
      <div className="flex items-center justify-between gap-4"><div className="space-y-3"><div className="h-3 w-32 animate-pulse rounded bg-slate-200" /><div className="h-8 w-64 max-w-[70vw] animate-pulse rounded-lg bg-slate-200" /><div className="h-4 w-80 max-w-[85vw] animate-pulse rounded bg-slate-100" /></div><div className="hidden h-11 w-36 animate-pulse rounded-xl bg-slate-200 sm:block" /></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 7 }, (_, index) => <div key={index} className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}</div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">{Array.from({ length: 3 }, (_, index) => <div key={index} className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}</div>
      <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">{Array.from({ length: 2 }, (_, index) => <div key={index} className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}</div>
    </div>
  );
}
