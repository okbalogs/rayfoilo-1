export const CURRENCIES = {
  NGN: { symbol: "₦", name: "Nigerian Naira", perUsd: 1650 },
  USD: { symbol: "$", name: "US Dollar", perUsd: 1 },
  GBP: { symbol: "£", name: "British Pound", perUsd: 0.79 },
  EUR: { symbol: "€", name: "Euro", perUsd: 0.92 },
  CAD: { symbol: "CA$", name: "Canadian Dollar", perUsd: 1.36 },
  KES: { symbol: "KSh", name: "Kenyan Shilling", perUsd: 129 },
  GHS: { symbol: "GH₵", name: "Ghanaian Cedi", perUsd: 15.4 },
  ZAR: { symbol: "R", name: "South African Rand", perUsd: 18.2 },
} as const;

export type Currency = keyof typeof CURRENCIES;
export const CURRENCY_CODES = Object.keys(CURRENCIES) as Currency[];

/** Units per USD. Starts from the built-in table; replaced by live rates from the server when available. */
const perUsd: Record<Currency, number> = Object.fromEntries(CURRENCY_CODES.map((c) => [c, CURRENCIES[c].perUsd])) as Record<Currency, number>;

export function applyRates(rates: Record<string, number>) {
  for (const c of CURRENCY_CODES) if (typeof rates[c] === "number" && rates[c] > 0) perUsd[c] = rates[c];
}

/** How many units of `to` one unit of `from` buys (mid-market, zero spread). */
export function rate(from: Currency, to: Currency) {
  return perUsd[to] / perUsd[from];
}

export function convert(amount: number, from: Currency, to: Currency) {
  return amount * rate(from, to);
}

export function money(amount: number, currency: Currency = "NGN", opts: { compact?: boolean; sign?: boolean } = {}) {
  const sym = CURRENCIES[currency].symbol;
  const abs = Math.abs(amount);
  let body: string;
  if (opts.compact && abs >= 1_000_000) body = `${trim(abs / 1_000_000)}M`;
  else if (opts.compact && abs >= 10_000) body = `${trim(abs / 1_000)}k`;
  else
    body = abs.toLocaleString("en-NG", {
      maximumFractionDigits: currency === "NGN" || currency === "KES" ? 0 : 2,
      minimumFractionDigits: 0,
    });
  const sign = amount < 0 ? "−" : opts.sign && amount > 0 ? "+" : "";
  return `${sign}${sym}${body}`;
}

function trim(n: number) {
  return n.toFixed(n >= 100 ? 0 : 1).replace(/\.0$/, "");
}
