export default function ProjectWorkspaceLoading() {
  return <div className="app-page space-y-6" role="status"><span className="sr-only">Loading project workspace</span><div className="h-24 animate-pulse rounded-2xl bg-slate-200" /><div className="grid gap-4 lg:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-2xl bg-white" />)}</div><div className="h-96 animate-pulse rounded-2xl bg-white" /></div>;
}
