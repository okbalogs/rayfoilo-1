import { createApp } from "../app.ts";
import { loadEnv } from "../env.ts";
import type { AuthedUser, Membership, Payment, Profile, Store, Subscription } from "../store.ts";
import type { Tier } from "../services/plans.ts";

export type Call = { method: string; url: string; headers: Record<string, string>; body: unknown };
export type Handler = (call: Call) => { status?: number; json: unknown } | undefined;
export const SECRET = "sk_test_fake";

/** In-memory Store with a few users; tokens are `token-<email>`. */
export function memoryStore() {
  const users = new Map<string, Omit<AuthedUser, "hasPassword"> & { password: string | null; profile: Profile }>();
  const subs = new Map<string, Subscription>();
  const payments = new Map<string, Payment>();
  const hooks = new Set<string>();
  const quota = new Map<string, number>();
  const limits = new Map<string, number>();
  const deleted: string[] = [];
  const members = new Map<string, Membership>();
  const history = new Map<string, { tier: Tier; at: Date }[]>();
  const fxSaved: Record<string, number>[] = [];
  let seq = 0;
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  const store: Store = {
    userFromToken: async (t) => {
      const u = [...users.values()].find((x) => `token-${x.email}` === t);
      return u ? { id: u.id, email: u.email, hasPassword: u.password !== null } : null;
    },
    checkPassword: async (email, pw) => [...users.values()].some((u) => u.email === email && u.password === pw),
    deleteUser: async (id) => {
      users.delete(id);
      subs.delete(id);
      deleted.push(id);
    },
    userIdByEmail: async (email) => [...users.values()].find((u) => u.email === email.toLowerCase())?.id,
    getProfile: async (id) => users.get(id)?.profile ?? null,
    updateProfile: async (id, p) => {
      const u = users.get(id)!;
      u.profile = { ...u.profile, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) };
      return u.profile;
    },
    getSubscription: async (id) => (subs.has(id) ? { ...subs.get(id)! } : undefined),
    findSubscriptionUser: async ({ customerCode, subscriptionCode }) =>
      [...subs.values()].find((s) => (subscriptionCode && s.subscriptionCode === subscriptionCode) || (customerCode && s.customerCode === customerCode))?.userId,
    upsertSubscription: async (s) => void subs.set(s.userId, { ...s }),
    updateSubscription: async (id, p) => {
      const s = subs.get(id);
      if (s) subs.set(id, { ...s, ...p });
    },
    getPayment: async (r) => (payments.has(r) ? { ...payments.get(r)! } : undefined),
    insertPayment: async (p) => {
      if (!payments.has(p.reference)) payments.set(p.reference, { currency: "NGN", status: "pending", paidAt: null, ...p });
    },
    updatePayment: async (r, p) => {
      const x = payments.get(r);
      if (x) payments.set(r, { ...x, ...p });
    },
    recordWebhook: async (id) => (hooks.has(id) ? false : (hooks.add(id), true)),
    forgetWebhook: async (id) => void hooks.delete(id),
    claimMembership: async (id, tier) => {
      if (!members.has(id)) {
        seq += 1;
        members.set(id, { memberId: `RF-2026-MEMB${A[seq % 32]}${A[Math.floor(seq / 32) % 32]}`, publicVerify: true, createdAt: new Date() });
        history.set(id, [{ tier, at: new Date() }]);
      }
      return { ...members.get(id)! };
    },
    getMembership: async (id) => (members.has(id) ? { ...members.get(id)! } : undefined),
    findMembership: async (memberId) => {
      const e = [...members.entries()].find(([, m]) => m.memberId === memberId);
      return e ? { ...e[1], userId: e[0] } : undefined;
    },
    setMembershipVisibility: async (id, v) => {
      const m = members.get(id);
      if (m) m.publicVerify = v;
    },
    tierHistory: async (id) => [...(history.get(id) ?? [])].reverse(),
    addTierHistory: async (id, tier) => void history.set(id, [...(history.get(id) ?? []), { tier, at: new Date() }]),
    saveFxRates: async (r) => void fxSaved.push(r),
    takeAiQuota: async (id, kind) => {
      const k = `${id}:${kind}`;
      quota.set(k, (quota.get(k) ?? 0) + 1);
      return quota.get(k)!;
    },
    takeRateLimit: async (key) => {
      limits.set(key, (limits.get(key) ?? 0) + 1);
      return limits.get(key)!;
    },
  };

  /** password null: a Google-only user. */
  const addUser = (email: string, firstName = "Tola", password: string | null = "secret123") => {
    const id = crypto.randomUUID();
    users.set(id, { id, email, password, profile: { firstName, lastName: "Ade", phone: null } });
    return { id, token: `token-${email}` };
  };
  /** Starts a new rate-limit window for every key. */
  const resetLimits = () => limits.clear();
  return { store, addUser, users, subs, payments, deleted, resetLimits, members, fxSaved };
}

export function setup(envOverrides: Record<string, string> = {}, ...handlers: Handler[]) {
  const env = loadEnv({
    SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    APP_URL: "https://rayfolio.test",
    XAI_API_KEY: "xai-test",
    PAYSTACK_SECRET_KEY: SECRET,
    ...envOverrides,
  });
  const mem = memoryStore();
  const calls: Call[] = [];
  const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const call: Call = { method: init?.method ?? "GET", url: String(input), headers: Object.fromEntries(new Headers(init?.headers).entries()), body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    for (const h of handlers) {
      const r = h(call);
      if (r) return new Response(JSON.stringify(r.json), { status: r.status ?? 200, headers: { "content-type": "application/json" } });
    }
    throw new TypeError(`fetch failed: no fake for ${call.method} ${call.url}`);
  }) as typeof fetch;
  const app = createApp({ env, store: mem.store, fetch: fakeFetch });

  const req = async (method: string, path: string, opts: { token?: string; body?: unknown; headers?: Record<string, string>; raw?: string } = {}) => {
    const res = await app.request(`/api${path}`, {
      method,
      headers: { ...(opts.body !== undefined || opts.raw ? { "content-type": "application/json" } : {}), ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}), ...opts.headers },
      body: opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    });
    const text = await res.text();
    // deno-lint-ignore no-explicit-any
    return { status: res.status, json: (text ? JSON.parse(text) : null) as any, headers: res.headers };
  };
  return { ...mem, env, calls, req };
}

export async function sign(raw: string, secret = SECRET) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
