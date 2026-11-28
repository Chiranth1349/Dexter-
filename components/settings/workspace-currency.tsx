"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { CURRENCY_STORAGE_KEY, DEFAULT_CURRENCY, MANUAL_RATE_STORAGE_KEY, RATE_MODE_STORAGE_KEY, RATE_STORAGE_KEY, fetchAutomaticRate, moneyFormatter, parseSavedRate, savedCurrency, selectUsdInrRate, type Currency, type RateMode, type UsdInrRate } from "@/lib/settings/currency";
import { saveBrowserPreference, useBrowserPreference } from "@/lib/settings/browser-preferences";

type CurrencyMode = "browser" | "workspace" | "unavailable";
const CurrencyContext = createContext<{ currency: Currency; mode: CurrencyMode; rate: UsdInrRate | null; stale: boolean; rateMode: RateMode; refreshStatus: string }>({
  currency: DEFAULT_CURRENCY, mode: "browser", rate: null, stale: false, rateMode: "automatic", refreshStatus: "unavailable",
});

export function WorkspaceCurrencyProvider({ configured, unavailable, children }: {
  configured: Currency | null; unavailable: boolean; children: ReactNode;
}) {
  const browserCurrency = useBrowserPreference(CURRENCY_STORAGE_KEY, DEFAULT_CURRENCY);
  const savedMode = useBrowserPreference(RATE_MODE_STORAGE_KEY, "automatic");
  const rateMode: RateMode = savedMode === "manual" ? "manual" : "automatic";
  const automaticRate = parseSavedRate(useBrowserPreference(RATE_STORAGE_KEY));
  const manual = parseSavedRate(useBrowserPreference(MANUAL_RATE_STORAGE_KEY));
  const rate = selectUsdInrRate(rateMode, automaticRate, manual);
  const [refreshStatus, setRefreshStatus] = useState("unavailable");
  const stale = rateMode === "automatic" && refreshStatus === "stale";
  useEffect(() => {
    if (rateMode !== "automatic") return;
    const cached = parseSavedRate(localStorage.getItem(RATE_STORAGE_KEY) || "");
    const fresh = cached && Date.now() - Date.parse(cached.fetchedAt) < 24 * 60 * 60 * 1000;
    if (fresh) { queueMicrotask(() => setRefreshStatus("current")); return; }
    const controller = new AbortController();
    queueMicrotask(() => setRefreshStatus("refreshing"));
    fetchAutomaticRate((url) => fetch(url, { signal: controller.signal }))
      .then(next => {
        saveBrowserPreference(RATE_STORAGE_KEY, JSON.stringify(next)); setRefreshStatus("current");
      }).catch(error => { if (error?.name !== "AbortError") setRefreshStatus("stale"); });
    return () => controller.abort();
  }, [rateMode]);
  const currency = configured ?? (unavailable ? DEFAULT_CURRENCY : savedCurrency(browserCurrency));
  const mode = configured ? "workspace" : unavailable ? "unavailable" : "browser";
  return <CurrencyContext.Provider value={{ currency, mode, rate, stale, rateMode, refreshStatus }}>{children}</CurrencyContext.Provider>;
}

export function useWorkspaceCurrency() {
  return useContext(CurrencyContext);
}

export function useMoney() {
  const { currency, rate } = useWorkspaceCurrency();
  return moneyFormatter(currency, rate);
}
