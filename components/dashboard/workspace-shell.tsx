"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type Dispatch, type ReactNode, type SetStateAction } from "react";
import {
  Bell, UserRound, Palette, BarChart3, BriefcaseBusiness, CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardList, ListChecks,
  FileText, LayoutDashboard, LogOut, Menu, Monitor, Moon, Package, Receipt, Settings, Sun, Target, Users, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { activityPreferenceKey, saveBrowserPreference, useBrowserPreference } from "@/lib/settings/browser-preferences";
import { ProfileAvatar } from "@/components/settings/profile-avatar";
import { canAccessRoute, hasPermission, isDeferredReleaseRoute } from "@/lib/auth/permissions";
import { GlobalSearch } from "./global-search";
import { NotificationDropdown } from "./notification-dropdown";
import { ProjectDetailDialog } from "./project-detail-dialog";
import type { DashboardActivity, DashboardIdentity, DashboardProject, SearchSelection } from "./types";

const navigation = [
  { label: "Overview", href: "/", icon: LayoutDashboard },
  { label: "Customers", href: "/customers", icon: Users },
  { label: "Sales Opportunities", href: "/sales-opportunities", icon: Target },
  { label: "Quotations", href: "/sales-quotations", icon: FileText },
  { label: "Tenders", href: "/tenders", icon: ClipboardList },
  { label: "Projects", href: "/projects", icon: BriefcaseBusiness },
  { label: "Tasks", href: "/tasks", icon: ListChecks },
  { label: "Site Visits", href: "/site-visits", icon: CalendarDays },
  { label: "Materials & Inventory", href: "/materials", icon: Package },
  { label: "Finance", href: "/finance", icon: Receipt },
  { label: "Reports", href: "/reports", icon: BarChart3 },
];

type ThemePreference = "system" | "light" | "dark";
const THEME_STORAGE_KEY = "gridline-theme";
const THEME_CHANGE_EVENT = "gridline-theme-change";

function savedThemePreference(): ThemePreference {
  const preference = document.documentElement.dataset.preference;
  return preference === "light" || preference === "dark" ? preference : "system";
}

function subscribeThemePreference(onChange: () => void) {
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

type DashboardWorkspaceValue = {
  identity: DashboardIdentity;
  projects: DashboardProject[];
  setProjects: Dispatch<SetStateAction<DashboardProject[]>>;
  activities: DashboardActivity[];
  setActivities: Dispatch<SetStateAction<DashboardActivity[]>>;
  activityAvailable: boolean;
  setActivityAvailable: Dispatch<SetStateAction<boolean>>;
  activityError: boolean;
  setActivityError: Dispatch<SetStateAction<boolean>>;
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
  const [projects, setProjects] = useState<DashboardProject[]>([]);
  const [activities, setActivities] = useState<DashboardActivity[]>([]);
  const mutedActivity = useBrowserPreference(activityPreferenceKey(identity.userId));
  const [activityAvailable, setActivityAvailable] = useState(false);
  const [activityError, setActivityError] = useState(false);
  const sidebarKey = `gridline-sidebar:${identity.userId}`;
  const savedSidebar = useBrowserPreference(sidebarKey, "expanded");
  const [temporarySidebar, setTemporarySidebar] = useState<boolean | null>(null);
  const sidebarCollapsed = temporarySidebar ?? (savedSidebar === "compact");
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [detailSelection, setDetailSelection] = useState<SearchSelection | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const notificationButton = useRef<HTMLButtonElement>(null);
  const appearanceButton = useRef<HTMLButtonElement>(null);
  const themePreference = useSyncExternalStore(subscribeThemePreference, savedThemePreference, () => "system");
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const mobileNavigationRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const visibleNavigation = navigation.filter((item) => {
    if (isDeferredReleaseRoute(item.href)) return false;
    if (item.href === "/tasks") return hasPermission(identity.roles, "tasks:read");
    if (item.href === "/site-visits") return hasPermission(identity.roles, "site_visits:read");
    return canAccessRoute(identity.roles, item.href);
  });
  const canOpenSettings = canAccessRoute(identity.roles, "/settings");
  const compactSidebar = sidebarCollapsed && !mobileNavigationOpen;

  function chooseTheme(preference: ThemePreference) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Keep the current-session choice when browser storage is unavailable.
    }
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: preference }));
  }
  useEffect(() => {
    if (!profileMenuOpen) return;

    profileMenuRef.current?.querySelector<HTMLElement>('[aria-checked="true"], [role="menuitem"]')?.focus();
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
  }, [profileMenuOpen, appearanceOpen]);

  function closeAccountMenu() {
    setProfileMenuOpen(false);
    setMobileNavigationOpen(false);
  }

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
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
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
      document.body.style.overflow = previousOverflow;
      (previousFocus ?? menuButton)?.focus();
    };
  }, [mobileNavigationOpen]);

  function selectProject(project: DashboardProject) {
    setDetailSelection({ type: "project", project });
  }

  const workspaceValue = useMemo<DashboardWorkspaceValue>(() => ({
    identity,
    projects,
    setProjects,
    activities,
    setActivities,
    activityAvailable,
    setActivityAvailable,
    activityError,
    setActivityError,
    selectProject,
  }), [identity, projects, activities, activityAvailable, activityError]);

  return (
    <DashboardWorkspaceContext.Provider value={workspaceValue}>
      <div className="app-shell">
        {mobileNavigationOpen && <button type="button" aria-label="Close navigation drawer" onClick={() => setMobileNavigationOpen(false)} className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] lg:hidden" />}

        <aside
          ref={mobileNavigationRef}
          id="dashboard-navigation"
          aria-label="Main navigation"
          className={`app-sidebar fixed left-0 top-0 z-20 h-dvh flex-col border-r transition-[width,transform] duration-200 motion-reduce:transition-none lg:flex lg:shadow-none ${mobileNavigationOpen ? "z-50 flex w-[min(18rem,calc(100vw-1.5rem))] translate-x-0" : "hidden -translate-x-full lg:translate-x-0"} ${sidebarCollapsed ? "lg:w-20" : "lg:w-64"}`}
        >
          <div className={`flex shrink-0 items-center border-b border-slate-100 ${compactSidebar ? "min-h-24 flex-col justify-center gap-1 px-2 py-2" : "h-20 justify-between px-5"}`}>
            <Link href="/" onClick={() => setMobileNavigationOpen(false)} aria-label="Gridline overview" className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-lg font-bold text-white">G</span>
              {!compactSidebar && <span className="min-w-0"><span className="block text-lg font-bold tracking-tight text-slate-900">GRIDLINE</span><span className="block truncate text-[9px] font-semibold tracking-[0.15em] text-slate-400">BUSINESS MANAGEMENT</span></span>}
            </Link>
            <button type="button" onClick={() => setMobileNavigationOpen(false)} aria-label="Close navigation" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 lg:hidden"><X size={19} aria-hidden="true" /></button>
            <button type="button" onClick={() => setTemporarySidebar(saveBrowserPreference(sidebarKey, sidebarCollapsed ? "expanded" : "compact") ? null : !sidebarCollapsed)} aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} className="hidden shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 lg:block">
              {sidebarCollapsed ? <ChevronRight size={17} aria-hidden="true" /> : <ChevronLeft size={17} aria-hidden="true" />}
            </button>
          </div>

          <div className={`flex-1 overflow-y-auto py-6 ${compactSidebar ? "px-2" : "px-3"}`}>
            {!compactSidebar && <p className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Workspace</p>}
            <nav aria-label="Workspace" className="space-y-1.5">
              {visibleNavigation.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href ||
                  (item.href === "/projects" && (pathname.startsWith("/projects/") || pathname === "/project-360"));
                return (
                  <Link key={item.href} href={item.href} onClick={() => setMobileNavigationOpen(false)} aria-current={active ? "page" : undefined} title={compactSidebar ? item.label : undefined} className={`app-nav-link group flex min-h-11 items-center gap-3 rounded-xl py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${compactSidebar ? "justify-center px-2" : "px-3.5"}`}>
                    <Icon size={18} className="shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />{!compactSidebar && <span>{item.label}</span>}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="shrink-0 border-t border-slate-100 p-3">
            {canOpenSettings && <Link href="/settings" onClick={() => setMobileNavigationOpen(false)} aria-current={pathname === "/settings" ? "page" : undefined} title={compactSidebar ? "Settings" : undefined} className={`app-nav-link flex min-h-11 items-center gap-3 rounded-xl py-2.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${compactSidebar ? "justify-center px-2" : "px-3.5"}`}>
              <Settings size={19} aria-hidden="true" />{!compactSidebar && <span>Settings</span>}
            </Link>}
            <div className="relative mt-2">
              <button
                ref={profileButtonRef}
                type="button"
                onClick={() => { setAppearanceOpen(false); setSignOutError(""); setProfileMenuOpen((open) => !open); }}
                aria-label={`User menu for ${identity.displayName}`}
                aria-haspopup="true"
                aria-expanded={profileMenuOpen}
                aria-controls="sidebar-profile-menu"
                title={compactSidebar ? `${identity.displayName} — ${identity.roleLabel}` : undefined}
                className={`flex w-full items-center gap-3 rounded-xl bg-slate-50 p-2.5 text-left transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${compactSidebar ? "justify-center" : ""}`}
              >
                <ProfileAvatar userId={identity.userId} initials={identity.initials} className="flex h-9 w-9 text-xs" />
                {!compactSidebar && <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800">{identity.displayName}</span><span className="block whitespace-normal break-words text-[10px] leading-4 text-slate-500">{identity.roleLabel}</span></span>}
                {!compactSidebar && <ChevronRight size={15} className={`shrink-0 text-slate-400 transition-transform ${profileMenuOpen ? "rotate-[-90deg]" : "rotate-90"}`} aria-hidden="true" />}
              </button>
              {profileMenuOpen && (
                <div ref={profileMenuRef} id="sidebar-profile-menu" role="menu" aria-label={appearanceOpen ? "Appearance" : "Account"} className={`account-menu absolute bottom-full z-[70] mb-2 max-h-[calc(100dvh-5.5rem)] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-xl ${compactSidebar ? "left-0" : "inset-x-0 lg:w-[19rem]"}`}
                  onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== profileButtonRef.current) setProfileMenuOpen(false); }}
                  onKeyDown={(event) => {
                    if (event.key === "Escape" || (appearanceOpen && event.key === "ArrowLeft")) {
                      event.preventDefault();
                      event.stopPropagation();
                      if (appearanceOpen) {
                        setAppearanceOpen(false);
                        requestAnimationFrame(() => appearanceButton.current?.focus());
                      } else {
                        setProfileMenuOpen(false);
                        profileButtonRef.current?.focus();
                      }
                      return;
                    }
                    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)'));
                    const index = items.indexOf(document.activeElement as HTMLElement);
                    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }[event.key];
                    if (next !== undefined) {
                      event.preventDefault();
                      items[(next + items.length) % items.length]?.focus();
                    }
                  }}>
                  {appearanceOpen ? <>
                    <div className="account-menu-heading">
                      <button type="button" role="menuitem" aria-label="Back to account menu" onClick={() => { setAppearanceOpen(false); requestAnimationFrame(() => appearanceButton.current?.focus()); }}>
                        <ChevronLeft aria-hidden="true" /><span>Appearance</span>
                      </button>
                      <p>Choose how Gridline looks on this device.</p>
                    </div>
                    {([
                      ["light", "Light", "Bright interface", Sun],
                      ["dark", "Dark", "AMOLED black interface", Moon],
                      ["system", "System", "Follow device appearance", Monitor],
                    ] as const).map(([value, label, description, Icon]) => (
                      <button type="button" key={value} role="menuitemradio" aria-checked={themePreference === value} onClick={() => chooseTheme(value)}>
                        <span className="account-menu-icon"><Icon aria-hidden="true" /></span>
                        <span className="account-menu-copy"><span>{label}</span><small>{description}</small></span>
                        <span className="account-menu-indicator">{themePreference === value && <Check aria-label="Selected" />}</span>
                      </button>
                    ))}
                  </> : <>
                    <div className="account-menu-profile">
                      <span className="account-menu-avatar" aria-hidden="true">{identity.initials}</span>
                      <div className="min-w-0">
                        <strong>{identity.fullName || identity.displayName}</strong>
                        <small>{identity.email || "Email unavailable"}</small>
                        <small>{identity.roleLabel}</small>
                      </div>
                    </div>
                    {canOpenSettings && <>
                      <Link role="menuitem" href="/settings#profile-heading" onClick={closeAccountMenu}><span className="account-menu-icon"><UserRound aria-hidden="true" /></span><span className="account-menu-copy">My Profile</span></Link>
                      <Link role="menuitem" href="/settings" onClick={closeAccountMenu}><span className="account-menu-icon"><Settings aria-hidden="true" /></span><span className="account-menu-copy">Account Settings</span></Link>
                    </>}
                    <button type="button" ref={appearanceButton} role="menuitem" aria-haspopup="menu" onKeyDown={(event) => { if (event.key === "ArrowRight") setAppearanceOpen(true); }} onClick={() => setAppearanceOpen(true)}><span className="account-menu-icon"><Palette aria-hidden="true" /></span><span className="account-menu-copy">Appearance</span><ChevronRight className="account-menu-chevron" aria-hidden="true" /></button>
                    <button type="button" role="menuitem" onClick={() => {
                      closeAccountMenu();
                      requestAnimationFrame(() => {
                        notificationButton.current?.focus();
                        if (notificationButton.current?.getAttribute("aria-expanded") === "false") notificationButton.current.click();
                      });
                    }}><span className="account-menu-icon"><Bell aria-hidden="true" /></span><span className="account-menu-copy">Notifications</span></button>
                    <div role="separator" className="account-menu-separator" />
                  {signOutError && <p role="alert" className="mx-2 mt-2 rounded-lg bg-rose-50 px-2.5 py-2 text-xs text-rose-700">{signOutError}</p>}
                  <button type="button" role="menuitem" onClick={handleSignOut} disabled={signingOut} className="account-menu-logout">
                    <LogOut size={16} aria-hidden="true" />{signingOut ? "Logging out…" : "Logout"}
                  </button>
                  </>}
                </div>
              )}
            </div>
          </div>
        </aside>

        <main className={`min-h-screen min-w-0 transition-[margin] duration-300 motion-reduce:transition-none ${sidebarCollapsed ? "lg:ml-20" : "lg:ml-64"}`}>
          <header className="app-topbar sticky top-0 z-30 flex min-h-16 min-w-0 items-center gap-2 border-b px-3 py-3 sm:gap-3 sm:px-4 md:px-7">
            <button ref={menuButtonRef} type="button" onClick={() => setMobileNavigationOpen(true)} aria-label="Open navigation" aria-expanded={mobileNavigationOpen} aria-controls="dashboard-navigation" className="shrink-0 rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 lg:hidden"><Menu size={21} aria-hidden="true" /></button>
            {pathname === "/" ? <GlobalSearch projects={projects} onSelect={(selection) => setDetailSelection(selection)} /> : <div className="hidden min-w-0 flex-1 sm:block"><p className="text-sm font-semibold tracking-tight text-slate-800">Gridline Workspace</p><p className="mt-0.5 text-[11px] text-slate-500">Project operations</p></div>}
            <NotificationDropdown triggerRef={notificationButton} activities={activities.filter(activity => !mutedActivity.split(",").includes(activity.id.split(":")[0]))} available={activityAvailable} error={activityError} />
            <div aria-label={`Signed in as ${identity.displayName}`} title={identity.displayName}><ProfileAvatar userId={identity.userId} initials={identity.initials} className="hidden h-9 w-9 text-xs sm:flex" /></div>
          </header>

          {children}
        </main>

        <ProjectDetailDialog selection={detailSelection} projects={projects} onClose={() => setDetailSelection(null)} onSelectProject={selectProject} />
      </div>
    </DashboardWorkspaceContext.Provider>
  );
}
