export default function TasksLoading() {
  return (
    <div role="status" aria-live="polite" className="app-page space-y-6">
      <span className="sr-only">Loading tasks</span>
      <div className="h-16 max-w-sm animate-pulse rounded-xl bg-slate-200" />
      <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white" />
    </div>
  );
}
