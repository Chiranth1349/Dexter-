import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";

export function ComingSoon({ title, description, icon: Icon }: { title: string; description: string; icon: LucideIcon }) {
  return (
    <div className="app-page space-y-6">
      <section>
        <PageHeading title={title} description={description} />
      </section>
      <section className="relative mx-auto flex min-h-[360px] max-w-3xl flex-col items-center justify-center overflow-hidden rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm sm:min-h-[440px] sm:px-12">
        <div aria-hidden="true" className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-blue-50" />
        <div aria-hidden="true" className="absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-slate-50" />
        <span className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 ring-1 ring-blue-100"><Icon size={29} strokeWidth={1.8} aria-hidden="true" /></span>
        <span className="relative mt-6 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-800"><ArrowUpRight size={13} aria-hidden="true" /> Coming soon</span>
        <h3 className="relative mt-4 text-xl font-bold text-slate-900 sm:text-2xl">{title} is in development</h3>
        <p className="relative mt-7 text-xs font-medium text-slate-400">Development status: Planned</p>
      </section>
    </div>
  );
}
