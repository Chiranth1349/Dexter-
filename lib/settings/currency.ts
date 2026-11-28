export type Currency = "INR" | "USD";
export const DEFAULT_CURRENCY: Currency = "INR";
export const CURRENCY_STORAGE_KEY = "gridline-workspace-currency";
export const RATE_STORAGE_KEY = "gridline-usd-inr-rate";
export const RATE_MODE_STORAGE_KEY = "gridline-exchange-rate-mode";
export const MANUAL_RATE_STORAGE_KEY = "gridline-manual-usd-inr-rate";
export type RateMode = "automatic" | "manual";
export type UsdInrRate = { rate: number; date: string; source: string; fetchedAt: string };

export function isCurrency(value: unknown): value is Currency {
  return value === "INR" || value === "USD";
}

export function currencyLocale(currency: Currency) {
  return currency === "INR" ? "en-IN" : "en-US";
}

export function savedCurrency(value: unknown): Currency {
  return isCurrency(value) ? value : DEFAULT_CURRENCY;
}

const formats = {
  INR: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }),
  USD: new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }),
};

export function isUsdInrRate(value: unknown): value is UsdInrRate {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<UsdInrRate>;
  return typeof candidate.rate === "number" && Number.isFinite(candidate.rate) && candidate.rate > 0 &&
    typeof candidate.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(candidate.date) &&
    (candidate.source === "Frankfurter" || candidate.source === "Manual") && typeof candidate.fetchedAt === "string";
}
export function parseSavedRate(value: string): UsdInrRate | null {
  try { const parsed: unknown = JSON.parse(value); return isUsdInrRate(parsed) ? parsed : null; }
  catch { return null; }
}
export function manualRate(value: string, now = new Date()): UsdInrRate | null {
  const text = value.trim();
  const rate = Number(text);
  if (!/^\d+(\.\d{1,2})?$/.test(text) || !Number.isFinite(rate) || rate <= 0) return null;
  return { rate: Number(rate.toFixed(2)), date: now.toISOString().slice(0, 10), source: "Manual", fetchedAt: now.toISOString() };
}
export function selectUsdInrRate(mode: RateMode, automatic: UsdInrRate | null, manual: UsdInrRate | null): UsdInrRate | null {
  return mode === "manual" ? manual : automatic;
}
export async function fetchAutomaticRate(fetcher: typeof fetch = fetch): Promise<UsdInrRate> {
  const response = await fetcher("https://api.frankfurter.dev/v2/rate/usd/inr");
  if (!response.ok) throw new Error("Rate unavailable");
  const value: unknown = await response.json();
  const row = value as { rate?: unknown; date?: unknown };
  const next = { rate: row?.rate, date: row?.date, source: "Frankfurter", fetchedAt: new Date().toISOString() };
  if (!isUsdInrRate(next)) throw new Error("Invalid rate response");
  return next;
}
export function convertInr(amount: number, currency: Currency, rate: UsdInrRate | null): number | null {
  if (!Number.isFinite(amount)) return null;
  return currency === "INR" ? amount : rate ? Math.round(amount / rate.rate * 100) / 100 : null;
}
export function moneyFormatter(currency: Currency, rate: UsdInrRate | null = null) {
  return (value: number | string | null) => {
    if (value === null || (typeof value === "string" && !value.trim())) return "—";
    const amount = Number(value);
    const converted = convertInr(amount, currency, rate); return converted === null ? "Rate unavailable" : formats[currency].format(converted);
  };
}
