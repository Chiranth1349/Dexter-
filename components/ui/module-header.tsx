import type { LucideIcon } from "lucide-react";
import { Plus } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";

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
