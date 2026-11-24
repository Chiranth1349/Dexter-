import type { ReactNode } from "react";

export function DirectoryToolbar({ title, summary, children, inline = false }: {
  title: string;
  summary: string;
  children: ReactNode;
  inline?: boolean;
}) {
  return (
    <div className={`app-directory-toolbar${inline ? " app-directory-toolbar-inline" : ""}`}>
      <div className="app-directory-toolbar-copy">
        <h2 className="text-sm font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">{summary}</p>
      </div>
      <div className="app-directory-controls">{children}</div>
    </div>
  );
}
