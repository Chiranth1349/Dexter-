"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, Check, CheckCheck, Clock3 } from "lucide-react";
import type { DashboardActivity } from "./types";

type Notification = DashboardActivity & { id: string; read: boolean };

export function NotificationDropdown({ activities, align = "right" }: { activities: DashboardActivity[]; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>(() =>
    activities.map((activity, index) => ({ ...activity, id: `notification-${index + 1}`, read: index > 1 }))
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const unreadCount = useMemo(() => notifications.filter((notification) => !notification.read).length, [notifications]);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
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

  function markRead(id: string) {
    setNotifications((current) => current.map((notification) => notification.id === id ? { ...notification, read: true } : notification));
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        aria-controls="notification-panel"
        className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[9px] font-bold leading-none text-white">{unreadCount}</span>}
      </button>

      {open && (
        <section id="notification-panel" aria-label="Notifications" className={`absolute ${align === "left" ? "right-0 sm:left-0 sm:right-auto" : "right-0"} top-[calc(100%+0.75rem)] z-40 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl`}>
          <header className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
            <div><h2 className="text-sm font-bold text-slate-900">Notifications</h2><p className="mt-0.5 text-xs text-slate-500">Sample activity for this session</p></div>
            <button type="button" onClick={() => setNotifications((current) => current.map((notification) => ({ ...notification, read: true })))} disabled={unreadCount === 0} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-50 disabled:cursor-default disabled:text-slate-300 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
              <CheckCheck size={14} aria-hidden="true" /> Mark all read
            </button>
          </header>

          {unreadCount === 0 ? (
            <div className="px-5 py-10 text-center">
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check size={19} aria-hidden="true" /></span>
              <p className="mt-3 text-sm font-semibold text-slate-800">You’re all caught up</p>
              <p className="mt-1 text-xs text-slate-500">There are no unread notifications.</p>
            </div>
          ) : (
            <ul className="max-h-[min(60vh,26rem)] divide-y divide-slate-100 overflow-y-auto">
              {notifications.map((notification) => (
                <li key={notification.id} className={`flex gap-3 px-4 py-3.5 ${notification.read ? "bg-white opacity-60" : "bg-blue-50/50"}`}>
                  <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${notification.read ? "bg-slate-100 text-slate-500" : "bg-blue-100 text-blue-700"}`}><Clock3 size={15} aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800">{notification.title}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-600">{notification.detail}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{notification.time}</p>
                    {!notification.read && <button type="button" onClick={() => markRead(notification.id)} className="mt-1.5 rounded-md text-xs font-semibold text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">Mark as read</button>}
                  </div>
                  {!notification.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Unread" />}
                </li>
              ))}
            </ul>
          )}
          <footer className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-400">Notifications are stored in local component state only.</footer>
        </section>
      )}
    </div>
  );
}
