import { currencyLocale, type Currency } from "./currency";

export type OriginalMoney = Readonly<{ amount: number; currency: Currency }>;
export type ExchangeRate = Readonly<{
  from: Currency;
  to: Currency;
  rate: number;
  effectiveDate: string;
  source: string;
}>;
export type ConvertedMoney = Readonly<{
  original: OriginalMoney;
  amount: number;
  currency: Currency;
  appliedRate: number;
  conversionDate: string | null;
  rateSource: string | null;
}>;

export function convertMoney(original: OriginalMoney, reportingCurrency: Currency, rate?: ExchangeRate): ConvertedMoney {
  if (!Number.isFinite(original.amount)) throw new Error("Invalid original amount");
  if (original.currency === reportingCurrency) {
    return { original, amount: original.amount, currency: reportingCurrency, appliedRate: 1, conversionDate: null, rateSource: null };
  }
  if (!rate || rate.from !== original.currency || rate.to !== reportingCurrency ||
      !Number.isFinite(rate.rate) || rate.rate <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(rate.effectiveDate) || !rate.source.trim()) {
    throw new Error("Verified exchange rate unavailable");
  }
  return { original, amount: Math.round((original.amount * rate.rate + Number.EPSILON) * 100) / 100,
    currency: reportingCurrency, appliedRate: rate.rate, conversionDate: rate.effectiveDate, rateSource: rate.source };
}

export function sumMoney(values: readonly ConvertedMoney[], currency: Currency): number {
  if (values.some((value) => value.currency !== currency)) throw new Error("Mixed currencies require conversion");
  return Math.round(values.reduce((sum, value) => sum + value.amount, 0) * 100) / 100;
}

export function formatMoney(value: OriginalMoney): string {
  return new Intl.NumberFormat(currencyLocale(value.currency), { style: "currency", currency: value.currency }).format(value.amount);
}
