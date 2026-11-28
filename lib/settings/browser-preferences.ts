"use client";

import { useSyncExternalStore } from "react";

export const activityCategories = [
  ["project", "Projects"], ["task", "Tasks"], ["site-visit", "Site visits"],
  ["expense", "Expenses"], ["customer", "Customers"],
] as const;

const preferenceEvent = "gridline-settings-preference";
function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(preferenceEvent, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(preferenceEvent, listener);
  };
}

export function useBrowserPreference(key: string, fallback = "") {
  return useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key) ?? fallback; }
    catch { return fallback; }
  }, () => fallback);
}

export function saveBrowserPreference(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
    window.dispatchEvent(new Event(preferenceEvent));
    return true;
  } catch {
    return false;
  }
}

export function activityPreferenceKey(userId: string) {
  return `gridline-muted-activity:${userId}`;
}
