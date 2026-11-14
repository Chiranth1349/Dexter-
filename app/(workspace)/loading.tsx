export default function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-7 p-4 sm:p-6 md:p-8">
      <span className="sr-only">Loading dashboard data</span>
      <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}
      </div>
      <div className="h-96 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}
