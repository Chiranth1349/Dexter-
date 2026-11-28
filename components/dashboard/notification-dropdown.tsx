"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Bell, Check, CheckCheck, Clock3 } from "lucide-react";
import type { DashboardActivity } from "./types";

function formatActivityDate(value: string) {
  const date = new Date(value.includes("T") ? value : `${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

export function NotificationDropdown({ triggerRef, activities, available, error }: {
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  activities: DashboardActivity[];
  available: boolean;
  error: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number; width: number; maxHeight: number } | null>(null);
  const notifications = activities.map((activity) => ({ ...activity, read: readIds.has(activity.id) }));
  const unreadCount = useMemo(() => notifications.filter((notification) => !notification.read).length, [notifications]);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target) && !panelRef.current?.contains(event.target)) setOpen(false);
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function updatePosition() {
    const bounds = triggerRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const width = Math.min(368, window.innerWidth - 24);
    const left = Math.max(12, Math.min(bounds.right - width, window.innerWidth - width - 12));
    const below = window.innerHeight - bounds.bottom - 20;
    const top = below >= 220 ? bounds.bottom + 8 : Math.max(12, bounds.top - Math.min(420, window.innerHeight - 24) - 8);
    setPosition({ left, top, width, maxHeight: Math.max(80, window.innerHeight - top - 12) });
  }

  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  });

  function markRead(id: string) {
    setReadIds((current) => new Set(current).add(id));
  }

  const emptyMessage = error
    ? "Recent activity could not be loaded."
    : !available
      ? "Activity data is unavailable for your current permissions."
      : notifications.length === 0
        ? "No recent activity is recorded in the available data."
        : "You’re all caught up.";

  return (
    <div ref={containerRef} className="relative">
      <button ref={triggerRef} type="button" onClick={() => { updatePosition(); setOpen((value) => !value); }} aria-label={unreadCount ? `Recent activity, ${unreadCount} unread` : "Recent activity"} aria-expanded={open} aria-controls="notification-panel" className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[9px] font-bold leading-none text-white">{unreadCount}</span>}
      </button>

      {open && position && createPortal(<section ref={panelRef} id="notification-panel" aria-label="Recent activity" style={position} className="fixed z-[100] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
          <div><h2 className="text-sm font-bold text-slate-900">Recent activity</h2><p className="mt-0.5 text-xs text-slate-500">Based on accessible project records</p></div>
          <button type="button" onClick={() => setReadIds((current) => new Set([...current, ...activities.map(({ id }) => id)]))} disabled={unreadCount === 0} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50 disabled:cursor-default disabled:text-slate-300 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><CheckCheck size={14} aria-hidden="true" />Mark all read</button>
        </header>

        {unreadCount === 0 ? <div className="min-h-0 overflow-y-auto px-5 py-10 text-center"><span className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full ${available && !error ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-500"}`}>{available && !error ? <Check size={19} aria-hidden="true" /> : <Clock3 size={18} aria-hidden="true" />}</span><p className="mt-3 text-sm font-semibold text-slate-800">{emptyMessage}</p>{!available && <p className="mt-1 text-xs text-slate-500">No activity is fabricated when source records are unavailable.</p>}</div>
          : <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">{notifications.map((notification) => <li key={notification.id} className={`flex gap-3 px-4 py-3.5 ${notification.read ? "bg-white opacity-60" : "bg-blue-50/50"}`}><span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${notification.read ? "bg-slate-100 text-slate-500" : "bg-blue-100 text-blue-700"}`}><Clock3 size={15} aria-hidden="true" /></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">{notification.title}</p><p className="mt-0.5 truncate text-xs text-slate-600">{notification.detail}</p><p className="mt-1 text-[11px] text-slate-400">{formatActivityDate(notification.occurredAt)}</p>{!notification.read && <button type="button" onClick={() => markRead(notification.id)} className="mt-1.5 rounded-md text-xs font-semibold text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">Mark as read</button>}</div>{!notification.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Unread" />}</li>)}</ul>}
        <footer className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">Dates reflect record creation or event dates.</footer>
      </section>, document.body)}
    </div>
  );
}
