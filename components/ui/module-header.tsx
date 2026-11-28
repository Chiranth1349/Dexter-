"use client";

import { useSyncExternalStore } from "react";
import type { LucideIcon } from "lucide-react";
import { Plus } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";

function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function isDesktop() {
  return window.matchMedia("(min-width: 768px)").matches;
}

export function ModuleHeader({
  title,
  description,
  countLabel,
  count,
  icon: Icon,
  action,
}: {
  title: string;
  description: string;
  countLabel: string;
  count: string | number;
  icon: LucideIcon;
  action?: { label: string; onClick: () => void; disabled?: boolean };
}) {
  const desktop = useSyncExternalStore(subscribeDesktop, isDesktop, () => false);
  if (!desktop) {
    return <section className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h1 className="app-page-title min-w-0">{title}</h1>
        {action && <button type="button" aria-label={action.label} disabled={action.disabled} onClick={action.onClick} className="app-button app-button-primary shrink-0 px-3 text-xs"><Plus size={16} aria-hidden="true" />{action.label.split(" ")[0]}</button>}
      </div>
      <p className="app-page-description">{description}</p>
      <p className="mt-2 text-xs font-medium text-slate-500">{countLabel}: {count}</p>
    </section>;
  }
  return (
    <section className="app-module-header">
      <PageHeading title={title} description={description} />
      <div className="app-module-header-actions">
        <div className="app-count-card">
          <span className="app-count-card-icon"><Icon size={19} aria-hidden="true" /></span>
          <span className="min-w-0">
            <span className="app-count-card-label">{countLabel}</span>
            <span className="app-count-card-value">{count}</span>
          </span>
        </div>
        {action && (
          <button type="button" disabled={action.disabled} onClick={action.onClick} className="app-button app-button-primary app-module-action">
            <Plus size={17} aria-hidden="true" />{action.label}
          </button>
        )}
      </div>
    </section>
  );
}
