export default function CustomersLoading() {
  return (
    <div role="status" aria-live="polite" className="space-y-6 p-4 sm:p-6 md:p-8">
      <span className="sr-only">Loading customers</span>
      <div className="h-16 max-w-sm animate-pulse rounded-xl bg-slate-200" />
      <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}
