import type { AuthError } from "@supabase/supabase-js";
import type { Blueprint } from "./allocation";
import type { PlanTier } from "./plans";
import { readDevice } from "./device";
import { AUTH_STORAGE_KEY, siteUrl, supabase, SUPABASE_KEY, SUPABASE_URL } from "./supabase";

/*
 * Everything the app asks of the backend (backend/supabase):
 *  - Supabase Auth: sign-up, sign-in, password change and reset.
 *  - The database, through Row Level Security: the synced vault.
 *  - The `api` Edge Function: profile + plan, Grok, Paystack, exchange rates, account deletion.
 */
export type ServerUser = { id: string; email: string; firstName: string; lastName: string; phone?: string };
export type ServerPlan = { tier: PlanTier; status: "free" | "active" | "non-renewing" | "attention" | "cancelled"; renews: boolean; currentPeriodEnd: string | null; canManage: boolean };
/** The RAYFOLIO membership card, as the server sees it (the ID is only ever made there). */
export type Membership = {
  memberId: string;
  name: string;
  tier: PlanTier;
  title: string;
  memberSince: string;
  publicVerify: boolean;
  history: { tier: PlanTier; title: string; at: string }[];
};
export type VerifiedMember = { memberId: string; name: string; tier: PlanTier; title: string; memberSince: string; valid: true };
export type Session = { user: ServerUser; plan: ServerPlan };
export type VaultData = { accounts: unknown[]; activeId: string | null; [k: string]: unknown };
export type Vault = { version: number; data: VaultData | null; updatedAt: string | null };

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
  get field() {
    return typeof this.extra.field === "string" ? this.extra.field : undefined;
  }
  /** No answer at all: offline, server down, timeout. */
  get offline() {
    return this.status === 0;
  }
}

/** True if this device holds a Supabase session (read synchronously). */
export const hasSession = () => !!readDevice(AUTH_STORAGE_KEY);

/** Deep link the Android app registers (AndroidManifest.xml) for OAuth returns. */
export const NATIVE_CALLBACK = "com.rayfolio.app://login-callback";

const OFFLINE = () => new ApiError("Can't reach RAYFOLIO. Check your connection.", 0, "offline");

function authError(e: AuthError): ApiError {
  const code = e.code ?? "";
  if (e.status === 0 || /fetch|network/i.test(e.message)) return OFFLINE();
  if (code === "invalid_credentials") return new ApiError("That email and password don't match.", 401, "invalid_credentials");
  if (code === "email_not_confirmed") return new ApiError("Confirm your email first: open the link we sent you.", 401, "email_not_confirmed");
  if (code === "user_already_exists" || code === "email_exists") return new ApiError("An account with this email already exists. Log in instead.", 409, "email_taken", { field: "email" });
  if (code === "weak_password") return new ApiError(e.message || "Choose a stronger password.", 400, "weak_password", { field: "password" });
  if (code.startsWith("over_") || e.status === 429) return new ApiError("Too many attempts. Try again in a few minutes.", 429, "rate_limited");
  return new ApiError(e.message || "Something went wrong. Try again.", e.status ?? 400, code || "auth_error");
}

async function accessToken() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Calls the `api` Edge Function. */
async function fn<T>(method: string, path: string, opts: { body?: unknown; auth?: boolean; timeoutMs?: number } = {}): Promise<T> {
  const token = opts.auth === false ? null : await accessToken();
  if (opts.auth !== false && !token) throw new ApiError("Sign in to continue.", 401, "unauthenticated");
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/api${path}`, {
      method,
      headers: { apikey: SUPABASE_KEY, ...(opts.body !== undefined && { "content-type": "application/json" }), ...(token && { authorization: `Bearer ${token}` }) },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000),
    });
  } catch (e) {
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) throw new ApiError("The server took too long to answer.", 0, "timeout");
    throw OFFLINE();
  }
  if (res.status === 204) return undefined as T;
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { code = "error", message = `Request failed (${res.status})`, ...extra } = json?.error ?? {};
    throw new ApiError(message, res.status, code, extra);
  }
  return json as T;
}

export const api = {
  /** Returns null when Supabase wants the email confirmed first. */
  async signup(b: { firstName: string; lastName: string; email: string; phone?: string; password: string }): Promise<Session | null> {
    const { data, error } = await supabase.auth.signUp({
      email: b.email,
      password: b.password,
      options: { data: { first_name: b.firstName, last_name: b.lastName, phone: b.phone ?? "" }, emailRedirectTo: `${siteUrl()}/signin` },
    });
    if (error) throw authError(error);
    // With confirmations on, an existing email comes back as a user with no identities. Answer exactly
    // as for a new sign-up ("check your email"), so the form can't be used to find out who has an account.
    if (data.user && data.user.identities?.length === 0) return null;
    if (!data.session) return null;
    return api.me();
  },
  async signin(b: { email: string; password: string }): Promise<Session> {
    const { error } = await supabase.auth.signInWithPassword(b);
    if (error) throw authError(error);
    return api.me();
  },
  /** After an email link signed the user in on this page. */
  async sessionFromLink(): Promise<Session | null> {
    const { data } = await supabase.auth.getSession();
    return data.session ? api.me() : null;
  },
  /** Which sign-in providers are switched on in Supabase (public auth settings). */
  async providers(): Promise<{ google: boolean }> {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY }, signal: AbortSignal.timeout(8000) });
      const json = (await res.json()) as { external?: Record<string, boolean> };
      return { google: !!json.external?.google };
    } catch {
      return { google: false };
    }
  },
  /**
   * Google sign-in. On the website the page goes to Google and comes back to /signin,
   * which finishes the sign-in (returns null here). In the Android app Google opens in the
   * system browser and returns through the com.rayfolio.app://login-callback deep link.
   */
  async signInWithGoogle(): Promise<Session | null> {
    if (process.env.NEXT_PUBLIC_NATIVE !== "1") {
      const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/signin` } });
      if (error) throw authError(error);
      return null;
    }
    const [{ App }, { Browser }] = await Promise.all([import("@capacitor/app"), import("@capacitor/browser")]);
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: NATIVE_CALLBACK, skipBrowserRedirect: true } });
    if (error || !data.url) throw error ? authError(error) : new ApiError("Couldn't start Google sign-in.", 400, "oauth_error");
    const url = await new Promise<string>((resolve, reject) => {
      const subs: { remove: () => Promise<void> }[] = [];
      const done = (fn: () => void) => {
        subs.forEach((s) => void s.remove());
        fn();
      };
      void App.addListener("appUrlOpen", ({ url }) => url.startsWith(NATIVE_CALLBACK) && done(() => resolve(url))).then((s) => subs.push(s));
      void Browser.addListener("browserFinished", () => done(() => reject(new ApiError("Google sign-in was cancelled.", 0, "cancelled")))).then((s) => subs.push(s));
      void Browser.open({ url: data.url, presentationStyle: "popover" });
    });
    void Browser.close().catch(() => {});
    const params = new URLSearchParams(url.split("#")[1] ?? url.split("?")[1] ?? "");
    const err = params.get("error_description");
    if (err) throw new ApiError(err, 400, "oauth_error");
    const access_token = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (!access_token || !refresh_token) throw new ApiError("Google sign-in didn't complete. Try again.", 400, "oauth_error");
    const set = await supabase.auth.setSession({ access_token, refresh_token });
    if (set.error) throw authError(set.error);
    return api.me();
  },
  async signout() {
    await supabase.auth.signOut({ scope: "local" });
  },
  me: () => fn<Session>("GET", "/v1/me"),
  updateMe: (b: Partial<Pick<ServerUser, "firstName" | "lastName" | "phone">>) => fn<{ user: ServerUser }>("PATCH", "/v1/me", { body: b }),
  /** Checks the current password, sets the new one and signs out other devices. */
  async changePassword(b: { current: string; next: string }) {
    const { data } = await supabase.auth.getUser();
    const email = data.user?.email;
    if (!email) throw new ApiError("Sign in to continue.", 401, "unauthenticated");
    const check = await supabase.auth.signInWithPassword({ email, password: b.current });
    if (check.error) throw check.error.code === "invalid_credentials" ? new ApiError("Your current password is not right.", 400, "wrong_password", { field: "current" }) : authError(check.error);
    const { error } = await supabase.auth.updateUser({ password: b.next });
    if (error) throw authError(error);
    await supabase.auth.signOut({ scope: "others" });
  },
  async requestPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/reset-password` });
    if (error) throw authError(error);
  },
  async setNewPassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw authError(error);
  },
  /** Password users confirm with their password; Google-only users with the word DELETE. */
  deleteAccount: (b: { password: string } | { confirm: string }) => fn<void>("DELETE", "/v1/me", { body: b }),
  /** False for people who only sign in with Google: they have no password to change or confirm with. */
  async hasPassword() {
    const { data } = await supabase.auth.getSession();
    const meta = data.session?.user.app_metadata;
    const providers = (meta?.providers as string[] | undefined) ?? [meta?.provider ?? "email"];
    return providers.includes("email");
  },

  async getVault(): Promise<Vault> {
    if (!(await accessToken())) throw new ApiError("Sign in to continue.", 401, "unauthenticated");
    const { data, error } = await supabase.from("vaults").select("version,data,updated_at").maybeSingle();
    if (error) throw error.message?.match(/fetch|network/i) ? OFFLINE() : new ApiError(error.message, 500, error.code || "db_error");
    return data ? { version: data.version, data: data.data as VaultData, updatedAt: data.updated_at } : { version: 0, data: null, updatedAt: null };
  },
  /** Compare-and-swap write; a stale baseVersion throws 409 version_conflict with the current copy. */
  async putVault(baseVersion: number, data: VaultData): Promise<{ version: number }> {
    if (!(await accessToken())) throw new ApiError("Sign in to continue.", 401, "unauthenticated");
    const { data: r, error } = await supabase.rpc("save_vault", { base_version: baseVersion, new_data: data });
    if (error) {
      if (error.message?.match(/fetch|network/i)) throw OFFLINE();
      if (error.code === "28000" || error.code === "42501") throw new ApiError("Your session has ended. Sign in again.", 401, "session_expired");
      throw new ApiError(error.message, 400, error.code || "db_error");
    }
    const res = r as { ok: boolean; version: number; data?: VaultData; updatedAt?: string; reason?: string; tier?: PlanTier };
    if (!res.ok && res.reason === "allocation_limit")
      throw new ApiError("That change goes over your plan's allocation limit.", 409, "allocation_limit", { version: res.version, data: res.data ?? null, tier: res.tier });
    if (!res.ok) throw new ApiError("Your data changed on another device.", 409, "version_conflict", { version: res.version, data: res.data ?? null });
    return { version: res.version };
  },

  aiPlan: (b: import("./ai").PlanRequest) =>
    fn<{ summary: string; blueprints: Blueprint[]; model: string }>("POST", "/v1/ai/plan", { body: b, timeoutMs: 30_000 }),
  aiCoach: (b: { message: string; history: { who: "me" | "ai"; text: string }[]; snapshot: unknown }) => fn<{ reply: string; actions?: import("./coachActions").CoachAction[]; remaining: number }>("POST", "/v1/ai/coach", { body: b, timeoutMs: 30_000 }),

  checkout: (tier: PlanTier, callbackUrl?: string) => fn<{ authorizationUrl: string; reference: string }>("POST", "/v1/billing/checkout", { body: { tier, callbackUrl } }),
  verifyPayment: (reference: string) => fn<{ status: string; tier?: PlanTier }>("POST", "/v1/billing/verify", { body: { reference }, auth: false }),
  cancelPlan: () => fn<{ plan: ServerPlan }>("POST", "/v1/billing/cancel"),
  manageBilling: () => fn<{ url: string }>("GET", "/v1/billing/manage"),

  getMembership: () => fn<{ membership: Membership | null }>("GET", "/v1/membership").then((r) => r.membership),
  claimMembership: () => fn<{ membership: Membership }>("POST", "/v1/membership").then((r) => r.membership),
  setMembershipVisibility: (publicVerify: boolean) => fn<{ membership: Membership }>("PATCH", "/v1/membership", { body: { publicVerify } }).then((r) => r.membership),
  verifyMember: (memberId: string) => fn<VerifiedMember>("GET", `/v1/verify/${encodeURIComponent(memberId)}`, { auth: false, timeoutMs: 10_000 }),

  health: () => fn<{ ok: boolean; ai: string | false; billing: boolean }>("GET", "/health", { auth: false, timeoutMs: 8000 }),
  fx: () => fn<{ base: "USD"; rates: Record<string, number>; source: string }>("GET", "/v1/fx", { auth: false, timeoutMs: 8000 }),
};
