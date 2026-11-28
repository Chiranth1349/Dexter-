"use client";

import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";

function subscribeDesktop(callback: () => void) {
  const media = window.matchMedia("(min-width: 768px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function isDesktop() {
  return window.matchMedia("(min-width: 768px)").matches;
}

export function DirectoryToolbar({ title, summary, children, inline = false }: {
  title: string;
  summary: string;
  children: ReactNode;
  inline?: boolean;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const desktop = useSyncExternalStore(subscribeDesktop, isDesktop, () => false);
  const controlsId = useId();
  return (
    <div className={`app-directory-toolbar${inline ? " app-directory-toolbar-inline" : ""}`}>
      <div className="app-directory-toolbar-copy">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">{summary}</p>
      </div>
      <button type="button" className="app-mobile-filter-toggle app-button app-button-secondary w-full justify-center" aria-expanded={mobileOpen} aria-controls={mobileOpen ? controlsId : undefined} onClick={() => setMobileOpen(open => !open)}>
        <SlidersHorizontal size={16} aria-hidden="true" />{mobileOpen ? "Hide filters" : "Apply filters"}
      </button>
      {(desktop || mobileOpen) && <div id={controlsId} className="app-directory-controls" data-mobile-open={mobileOpen}>{children}</div>}
      {mobileOpen && <button type="button" className="app-mobile-filter-done app-button app-button-primary w-full justify-center" onClick={() => setMobileOpen(false)}>Show results</button>}
    </div>
  );
}
