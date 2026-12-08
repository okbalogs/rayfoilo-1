import { Hono } from "hono";
import type { AppEnv } from "../context.ts";
import { rateLimit } from "../lib/ratelimit.ts";

/** Units per 1 USD. Used when the live source is unavailable. */
export const FALLBACK_RATES: Record<string, number> = { NGN: 1650, USD: 1, GBP: 0.79, EUR: 0.92, CAD: 1.36, KES: 129, GHS: 15.4, ZAR: 18.2 };
const CODES = Object.keys(FALLBACK_RATES);
const TTL = 6 * 3600 * 1000;

let cache: { at: number; body: { base: "USD"; rates: Record<string, number>; source: "live" | "fallback"; updatedAt: string } } | null = null;

/** Exchange rates for the currencies the app supports, cached for six hours. */
export const fx = new Hono<AppEnv>().get("/", rateLimit("fx", 60, 60), async (c) => {
  const { env, fetch } = c.var.deps;
  if (!cache || Date.now() - cache.at > TTL) {
    try {
      const res = await fetch(env.FX_RATES_URL, { signal: AbortSignal.timeout(8000) });
      const json = (await res.json()) as { rates?: Record<string, number> };
      const rates = Object.fromEntries(CODES.map((k) => [k, json.rates?.[k]]).filter(([, v]) => typeof v === "number" && v > 0));
      if (!res.ok || Object.keys(rates).length !== CODES.length) throw new Error("incomplete rates");
      cache = { at: Date.now(), body: { base: "USD", rates, source: "live", updatedAt: new Date().toISOString() } };
      // The database converts with these when it checks the plan allocation limit.
      await c.var.deps.store.saveFxRates(rates).catch((e) => console.warn("Couldn't store live rates", e));
    } catch {
      // Retry the live source in 10 minutes rather than six hours.
      cache = { at: Date.now() - TTL + 10 * 60 * 1000, body: cache?.body ?? { base: "USD", rates: FALLBACK_RATES, source: "fallback", updatedAt: new Date().toISOString() } };
    }
  }
  c.header("cache-control", "public, max-age=3600");
  return c.json(cache.body);
});

export const resetFxCache = () => {
  cache = null;
};
