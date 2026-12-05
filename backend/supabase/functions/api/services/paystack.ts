import type { Deps } from "../context.ts";
import { ApiError } from "../lib/errors.ts";
import { PAID_TIERS, PRICES, type PaidTier } from "./plans.ts";

/*
 * Paystack REST client (https://paystack.com/docs/api). Amounts are in kobo.
 * Subscriptions: initialize a transaction with a plan code; once the customer
 * pays, Paystack creates the subscription and renews it monthly, telling us via
 * webhooks.
 */
export type PsCustomer = { id?: number; customer_code?: string; email?: string };
export type PsPlan = { id?: number; name?: string; plan_code?: string; amount?: number; interval?: string; currency?: string; is_deleted?: boolean };
export type PsTransaction = {
  status: string;
  reference: string;
  amount: number;
  currency: string;
  paid_at?: string | null;
  customer?: PsCustomer;
  plan?: string | PsPlan | null;
  plan_object?: PsPlan;
  metadata?: unknown;
};
export type PsSubscription = {
  subscription_code: string;
  email_token?: string;
  status?: string;
  next_payment_date?: string | null;
  plan?: PsPlan;
  customer?: PsCustomer;
};

const planCache = new Map<string, Promise<Record<PaidTier, string>>>();

export function paystack(deps: Deps) {
  const { env } = deps;
  const base = env.PAYSTACK_API_BASE.replace(/\/$/, "");

  async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    if (!env.PAYSTACK_SECRET_KEY) throw new ApiError(503, "billing_unavailable", "Payments are not set up on this server yet.");
    let res: Response;
    try {
      res = await deps.fetch(`${base}${path}`, {
        method,
        headers: { authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new ApiError(502, "billing_unreachable", "Could not reach Paystack. Try again.");
    }
    const json = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
    if (!res.ok || json.status === false) {
      console.error("Paystack error", method, path, res.status, json.message);
      throw new ApiError(res.status === 404 ? 404 : 502, "billing_error", json.message || `Paystack returned ${res.status}`);
    }
    return json.data as T;
  }

  /** Paystack plan codes per tier: from env, else found (or created) by name. Cached per process. */
  function planCodes(): Promise<Record<PaidTier, string>> {
    const key = `${base}|${env.PAYSTACK_SECRET_KEY?.slice(-6)}`;
    let p = planCache.get(key);
    if (!p) {
      p = (async () => {
        const fromEnv: Partial<Record<PaidTier, string | undefined>> = { Senior: env.PAYSTACK_PLAN_SENIOR, Manager: env.PAYSTACK_PLAN_MANAGER, Partner: env.PAYSTACK_PLAN_PARTNER };
        const existing = PAID_TIERS.every((t) => fromEnv[t]) ? [] : await call<PsPlan[]>("GET", "/plan?perPage=100");
        const out = {} as Record<PaidTier, string>;
        for (const tier of PAID_TIERS) {
          const name = `RAYFOLIO ${tier}`;
          const found = fromEnv[tier] ?? existing.find((x) => x.name === name && x.interval === "monthly" && x.amount === PRICES[tier] && x.currency === "NGN" && !x.is_deleted)?.plan_code;
          out[tier] = found ?? (await call<PsPlan>("POST", "/plan", { name, amount: PRICES[tier], interval: "monthly", currency: "NGN", description: `RAYFOLIO ${tier} plan, billed monthly` })).plan_code!;
        }
        return out;
      })();
      planCache.set(key, p);
      p.catch(() => planCache.delete(key));
    }
    return p;
  }

  return {
    planCodes,
    async tierForPlan(code: string | undefined | null): Promise<PaidTier | undefined> {
      if (!code) return undefined;
      const codes = await planCodes();
      return PAID_TIERS.find((t) => codes[t] === code);
    },
    initialize: (input: { email: string; amount: number; plan: string; reference: string; callbackUrl: string; metadata: Record<string, unknown> }) =>
      call<{ authorization_url: string; access_code: string; reference: string }>("POST", "/transaction/initialize", {
        email: input.email,
        amount: input.amount,
        plan: input.plan,
        currency: "NGN",
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
      }),
    verify: (reference: string) => call<PsTransaction>("GET", `/transaction/verify/${encodeURIComponent(reference)}`),
    subscriptionsFor: (customer: number | string) => call<PsSubscription[]>("GET", `/subscription?customer=${encodeURIComponent(String(customer))}&perPage=50`),
    disableSubscription: (code: string, token: string) => call<unknown>("POST", "/subscription/disable", { code, token }),
    manageLink: (code: string) => call<{ link: string }>("GET", `/subscription/${encodeURIComponent(code)}/manage/link`),
  };
}

/** Paystack signs each webhook body with HMAC-SHA512 of the secret key (hex). */
export async function validSignature(secret: string | undefined, rawBody: string, signature: string | undefined) {
  if (!secret || !signature || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody)));
  const got = signature.toLowerCase().match(/../g)!.map((h) => parseInt(h, 16));
  // Constant-time compare.
  let diff = expected.length ^ got.length;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ (got[i] ?? 0);
  return diff === 0;
}
