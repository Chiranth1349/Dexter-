"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BarChart3, BriefcaseBusiness, ChevronLeft, ChevronRight, ClipboardList,
  FileText, LayoutDashboard, LogOut, Menu, Package, Receipt, Settings, Users, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { CreateProjectModal } from "./create-project-modal";
import { GlobalSearch } from "./global-search";
import { NotificationDropdown } from "./notification-dropdown";
import { ProjectDetailDialog } from "./project-detail-dialog";
import { sampleActivities, sampleProjects } from "./sample-data";
import type { DashboardIdentity, DashboardProject, SearchSelection } from "./types";

const navigation = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Customers", href: "/customers", icon: Users },
  { label: "Sales & Quotations", href: "/sales-quotations", icon: FileText },
  { label: "Tenders", href: "/tenders", icon: ClipboardList },
  { label: "Projects", href: "/projects", icon: BriefcaseBusiness },
  { label: "Materials", href: "/materials", icon: Package },
  { label: "Finance", href: "/finance", icon: Receipt },
  { label: "Reports", href: "/reports", icon: BarChart3 },
];

type DashboardWorkspaceValue = {
  identity: DashboardIdentity;
  projects: DashboardProject[];
  temporaryProjects: DashboardProject[];
  openCreateProject: () => void;
  selectProject: (project: DashboardProject) => void;
};

const DashboardWorkspaceContext = createContext<DashboardWorkspaceValue | null>(null);

export function useDashboardWorkspace() {
  const value = useContext(DashboardWorkspaceContext);
  if (!value) throw new Error("useDashboardWorkspace must be used inside WorkspaceShell.");
  return value;
}

export function WorkspaceShell({ identity, children }: { identity: DashboardIdentity; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [projects, setProjects] = useState(sampleProjects);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [detailSelection, setDetailSelection] = useState<SearchSelection | null>(null);
  const [feedback, setFeedback] = useState("");
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const mobileNavigationRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const customerNames = useMemo(() => Array.from(new Set(projects.map((project) => project.client))), [projects]);
  const compactSidebar = sidebarCollapsed && !mobileNavigationOpen;
  const currentPage = [...navigation, { label: "Settings", href: "/settings", icon: Settings }].find((item) => item.href === pathname) ?? navigation[0];

  useEffect(() => {
    if (!profileMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !profileMenuRef.current?.contains(event.target) && !profileButtonRef.current?.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    }
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileMenuOpen(false);
        profileButtonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileMenuOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError("");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        setSignOutError("Unable to log out. Please try again.");
        setSigningOut(false);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setSignOutError("Unable to log out. Please try again.");
      setSigningOut(false);
    }
  }

  useEffect(() => {
    if (!mobileNavigationOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const menuButton = menuButtonRef.current;
    mobileNavigationRef.current?.querySelector<HTMLElement>("a[href], button:not([disabled])")?.focus();

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileNavigationOpen(false);
        return;
      }
      if (event.key !== "Tab" || !mobileNavigationRef.current) return;
      const focusable = Array.from(mobileNavigationRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"))
        .filter((element) => element.getClientRects().length > 0);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      (previousFocus ?? menuButton)?.focus();
    };
  }, [mobileNavigationOpen]);

  async function addTemporaryProject(project: Omit<DashboardProject, "id">) {
    setProjects((current) => [{ ...project, id: `temporary-${crypto.randomUUID()}`, source: "temporary" }, ...current]);
    setFeedback("Project added for this session only. It will disappear when you reload the page.");
  }

  function selectProject(project: DashboardProject) {
    setDetailSelection({ type: "project", project });
  }

  const workspaceValue = useMemo<DashboardWorkspaceValue>(() => ({
    identity,
    projects,
    temporaryProjects: projects.filter((project) => project.source === "temporary"),
    openCreateProject: () => setCreateProjectOpen(true),
    selectProject,
  }), [identity, projects]);

  return (
    <DashboardWorkspaceContext.Provider value={workspaceValue}>
      <div className="min-h-screen bg-[#f5f7fb] text-slate-800">
        {mobileNavigationOpen && <button type="button" aria-label="Close navigation drawer" onClick={() => setMobileNavigationOpen(false)} className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] lg:hidden" />}

        <aside
          ref={mobileNavigationRef}
          id="dashboard-navigation"
          aria-label="Main navigation"
          className={`fixed left-0 top-0 z-20 h-dvh flex-col border-r border-slate-200 bg-white shadow-xl transition-[width,transform] duration-300 motion-reduce:transition-none lg:flex lg:shadow-none ${mobileNavigationOpen ? "z-50 flex w-72 translate-x-0" : "hidden -translate-x-full lg:translate-x-0"} ${sidebarCollapsed ? "lg:w-20" : "lg:w-64"}`}
        >
          <div className={`flex h-20 shrink-0 items-center border-b border-slate-100 ${compactSidebar ? "justify-center px-3" : "justify-between px-5"}`}>
            <Link href="/" onClick={() => setMobileNavigationOpen(false)} aria-label="Gridline overview" className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-lg font-bold text-white">G</span>
              {!compactSidebar && <span className="min-w-0"><span className="block text-lg font-bold tracking-tight text-slate-900">GRIDLINE</span><span className="block truncate text-[9px] font-semibold tracking-[0.15em] text-slate-400">BUSINESS MANAGEMENT</span></span>}
            </Link>
            <button type="button" onClick={() => setMobileNavigationOpen(false)} aria-label="Close navigation" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 lg:hidden"><X size={19} aria-hidden="true" /></button>
            <button type="button" onClick={() => setSidebarCollapsed((value) => !value)} aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} className="hidden rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 lg:block">
              {sidebarCollapsed ? <ChevronRight size={17} aria-hidden="true" /> : <ChevronLeft size={17} aria-hidden="true" />}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-6">
            {!compactSidebar && <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Workspace</p>}
            <nav aria-label="Workspace" className="space-y-1">
              {navigation.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link key={item.href} href={item.href} onClick={() => setMobileNavigationOpen(false)} aria-current={active ? "page" : undefined} title={compactSidebar ? item.label : undefined} className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${compactSidebar ? "justify-center" : ""} ${active ? "bg-blue-50 font-semibold text-blue-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"}`}>
                    <Icon size={19} aria-hidden="true" />{!compactSidebar && <span>{item.label}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="shrink-0 border-t border-slate-100 p-3">
            <Link href="/settings" onClick={() => setMobileNavigationOpen(false)} aria-current={pathname === "/settings" ? "page" : undefined} title={compactSidebar ? "Settings" : undefined} className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${compactSidebar ? "justify-center" : ""} ${pathname === "/settings" ? "bg-blue-50 font-semibold text-blue-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"}`}>
              <Settings size={19} aria-hidden="true" />{!compactSidebar && <span>Settings</span>}
            </Link>
            <div className="relative mt-2">
              <button
                ref={profileButtonRef}
                type="button"
                onClick={() => { setSignOutError(""); setProfileMenuOpen((open) => !open); }}
                aria-label={`User menu for ${identity.displayName}`}
                aria-haspopup="true"
                aria-expanded={profileMenuOpen}
                aria-controls="sidebar-profile-menu"
                title={compactSidebar ? `${identity.displayName} — ${identity.roleLabel}` : undefined}
                className={`flex w-full items-center gap-3 rounded-xl bg-slate-50 p-2.5 text-left transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${compactSidebar ? "justify-center" : ""}`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">{identity.initials}</span>
                {!compactSidebar && <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800">{identity.displayName}</span><span className="block whitespace-normal break-words text-[10px] leading-4 text-slate-500">{identity.roleLabel}</span></span>}
                {!compactSidebar && <ChevronRight size={15} className={`shrink-0 text-slate-400 transition-transform ${profileMenuOpen ? "rotate-[-90deg]" : "rotate-90"}`} aria-hidden="true" />}
              </button>
              {profileMenuOpen && (
                <div ref={profileMenuRef} id="sidebar-profile-menu" role="menu" aria-label="User profile options" className={`absolute bottom-full z-[70] mb-2 rounded-xl border border-slate-200 bg-white p-2 shadow-xl ${compactSidebar ? "left-0 w-64" : "inset-x-0"}`}>
                  <div className="border-b border-slate-100 px-3 py-2.5">
                    <p className="truncate text-sm font-semibold text-slate-900">{identity.displayName}</p>
                    <p className="mt-0.5 break-words text-xs text-slate-500">{identity.roleLabel}</p>
                  </div>
                  {signOutError && <p role="alert" className="mx-2 mt-2 rounded-lg bg-rose-50 px-2.5 py-2 text-xs text-rose-700">{signOutError}</p>}
                  <button type="button" role="menuitem" onClick={handleSignOut} disabled={signingOut} className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-700 transition hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-wait disabled:opacity-60">
                    <LogOut size={16} aria-hidden="true" />{signingOut ? "Logging out…" : "Logout"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </aside>

        <main className={`min-h-screen transition-[margin] duration-300 motion-reduce:transition-none ${sidebarCollapsed ? "lg:ml-20" : "lg:ml-64"}`}>
          <header className="sticky top-0 z-30 flex min-h-18 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur md:px-7">
            <button ref={menuButtonRef} type="button" onClick={() => setMobileNavigationOpen(true)} aria-label="Open navigation" aria-expanded={mobileNavigationOpen} aria-controls="dashboard-navigation" className="shrink-0 rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 lg:hidden"><Menu size={21} aria-hidden="true" /></button>
            <div className="hidden shrink-0 sm:block"><p className="text-[11px] text-slate-400">Workspace / {currentPage.label}</p><h1 className="text-base font-bold text-slate-900">{currentPage.label === "Overview" ? "Dashboard" : currentPage.label}</h1></div>
            {pathname === "/" ? <GlobalSearch projects={projects} onSelect={(selection) => setDetailSelection(selection)} /> : <div className="min-w-0 flex-1 sm:hidden"><p className="truncate text-sm font-semibold text-slate-800">{currentPage.label}</p></div>}
            <NotificationDropdown activities={sampleActivities} align={pathname === "/" ? "right" : "left"} />
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 sm:flex" aria-label={`Signed in as ${identity.displayName}`} title={identity.displayName}>{identity.initials}</div>
          </header>

          {children}
        </main>

        {feedback && <div role="status" aria-live="polite" className="fixed bottom-4 left-4 right-4 z-[60] mx-auto flex max-w-xl items-start justify-between gap-4 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm text-emerald-800 shadow-lg sm:left-auto sm:right-6"><span>{feedback}</span><button type="button" onClick={() => setFeedback("")} aria-label="Dismiss message" className="rounded-md p-1 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><X size={16} aria-hidden="true" /></button></div>}
        {createProjectOpen && <CreateProjectModal customers={customerNames} onClose={() => setCreateProjectOpen(false)} onCreate={addTemporaryProject} />}
        <ProjectDetailDialog selection={detailSelection} projects={projects} onClose={() => setDetailSelection(null)} onSelectProject={selectProject} />
      </div>
    </DashboardWorkspaceContext.Provider>
  );
}
