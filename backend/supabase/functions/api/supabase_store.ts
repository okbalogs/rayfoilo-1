import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Env } from "./env.ts";
import type { Membership, Payment, Store, Subscription } from "./store.ts";
import type { Tier } from "./services/plans.ts";

type MemberRow = { user_id?: string; member_id: string; public_verify: boolean; created_at: string };
const toMember = (r: MemberRow): Membership => ({ memberId: r.member_id, publicVerify: r.public_verify, createdAt: new Date(r.created_at) });

type SubRow = { user_id: string; tier: Subscription["tier"]; status: Subscription["status"]; plan_code: string | null; customer_code: string | null; subscription_code: string | null; email_token: string | null; current_period_end: string | null };

const toSub = (r: SubRow): Subscription => ({
  userId: r.user_id,
  tier: r.tier,
  status: r.status,
  planCode: r.plan_code,
  customerCode: r.customer_code,
  subscriptionCode: r.subscription_code,
  emailToken: r.email_token,
  currentPeriodEnd: r.current_period_end ? new Date(r.current_period_end) : null,
});
const subRow = (s: Partial<Subscription>) =>
  Object.fromEntries(
    Object.entries({
      user_id: s.userId,
      tier: s.tier,
      status: s.status,
      plan_code: s.planCode,
      customer_code: s.customerCode,
      subscription_code: s.subscriptionCode,
      email_token: s.emailToken,
      current_period_end: s.currentPeriodEnd === undefined ? undefined : (s.currentPeriodEnd?.toISOString() ?? null),
    }).filter(([, v]) => v !== undefined),
  );

function check<T>(r: { data: T; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
}

/** Store backed by the project's database through the service role (bypasses RLS). */
export function supabaseStore(env: Env): Store {
  const opts = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin: SupabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, opts);

  return {
    async userFromToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      if (error || !data.user) return null;
      const providers = (data.user.app_metadata?.providers as string[] | undefined) ?? [data.user.app_metadata?.provider ?? "email"];
      return { id: data.user.id, email: data.user.email ?? "", hasPassword: providers.includes("email") };
    },
    async checkPassword(email, password) {
      // A throwaway client so the check doesn't touch any shared session.
      const anon = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts);
      const { data, error } = await anon.auth.signInWithPassword({ email, password });
      // End only the session this check created (local scope), never the user's others.
      if (data.session) await anon.auth.signOut({ scope: "local" }).catch(() => {});
      return !error && !!data.user;
    },
    async deleteUser(id) {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw new Error(`deleteUser: ${error.message}`);
    },
    async userIdByEmail(email) {
      return (check(await admin.rpc("user_id_by_email", { p_email: email }), "user_id_by_email") as string | null) ?? undefined;
    },

    async getProfile(id) {
      const r = check(await admin.from("profiles").select("first_name,last_name,phone").eq("id", id).maybeSingle(), "getProfile");
      return r ? { firstName: r.first_name, lastName: r.last_name, phone: r.phone } : null;
    },
    async updateProfile(id, p) {
      const patch = Object.fromEntries(Object.entries({ first_name: p.firstName, last_name: p.lastName, phone: p.phone }).filter(([, v]) => v !== undefined));
      const r = check(await admin.from("profiles").update(patch).eq("id", id).select("first_name,last_name,phone").single(), "updateProfile")!;
      return { firstName: r.first_name, lastName: r.last_name, phone: r.phone };
    },

    async getSubscription(userId) {
      const r = check(await admin.from("subscriptions").select("*").eq("user_id", userId).maybeSingle(), "getSubscription") as SubRow | null;
      return r ? toSub(r) : undefined;
    },
    async findSubscriptionUser({ customerCode, subscriptionCode }) {
      const ors = [subscriptionCode && `subscription_code.eq.${subscriptionCode}`, customerCode && `customer_code.eq.${customerCode}`].filter(Boolean).join(",");
      if (!ors) return undefined;
      const r = check(await admin.from("subscriptions").select("user_id").or(ors).limit(1), "findSubscriptionUser") as { user_id: string }[];
      return r[0]?.user_id;
    },
    async upsertSubscription(sub) {
      check(await admin.from("subscriptions").upsert({ ...subRow(sub), updated_at: new Date().toISOString() }, { onConflict: "user_id" }), "upsertSubscription");
    },
    async updateSubscription(userId, patch) {
      check(await admin.from("subscriptions").update({ ...subRow(patch), updated_at: new Date().toISOString() }).eq("user_id", userId), "updateSubscription");
    },

    async getPayment(reference) {
      const r = check(await admin.from("payments").select("*").eq("reference", reference).maybeSingle(), "getPayment");
      return r ? { reference: r.reference, userId: r.user_id, tier: r.tier, amount: Number(r.amount), currency: r.currency, status: r.status, paidAt: r.paid_at ? new Date(r.paid_at) : null } : undefined;
    },
    async insertPayment(p) {
      check(
        await admin.from("payments").upsert(
          { reference: p.reference, user_id: p.userId, tier: p.tier, amount: p.amount, currency: p.currency ?? "NGN", status: p.status ?? "pending", paid_at: p.paidAt?.toISOString() ?? null },
          { onConflict: "reference", ignoreDuplicates: true },
        ),
        "insertPayment",
      );
    },
    async updatePayment(reference, patch: Partial<Pick<Payment, "status" | "paidAt">>) {
      const row = Object.fromEntries(Object.entries({ status: patch.status, paid_at: patch.paidAt === undefined ? undefined : (patch.paidAt?.toISOString() ?? null) }).filter(([, v]) => v !== undefined));
      check(await admin.from("payments").update(row).eq("reference", reference), "updatePayment");
    },

    async recordWebhook(id, event) {
      const r = check(await admin.from("webhook_events").upsert({ id, event }, { onConflict: "id", ignoreDuplicates: true }).select("id"), "recordWebhook") as { id: string }[];
      return r.length > 0;
    },
    async forgetWebhook(id) {
      check(await admin.from("webhook_events").delete().eq("id", id), "forgetWebhook");
    },

    async claimMembership(userId, tier) {
      const rows = check(await admin.rpc("claim_membership", { p_user: userId, p_tier: tier }), "claim_membership") as MemberRow[];
      return toMember(rows[0]);
    },
    async getMembership(userId) {
      const r = check(await admin.from("memberships").select("member_id,public_verify,created_at").eq("user_id", userId).maybeSingle(), "getMembership") as MemberRow | null;
      return r ? toMember(r) : undefined;
    },
    async findMembership(memberId) {
      const r = check(await admin.from("memberships").select("user_id,member_id,public_verify,created_at").eq("member_id", memberId).maybeSingle(), "findMembership") as MemberRow | null;
      return r ? { ...toMember(r), userId: r.user_id! } : undefined;
    },
    async setMembershipVisibility(userId, publicVerify) {
      check(await admin.from("memberships").update({ public_verify: publicVerify }).eq("user_id", userId), "setMembershipVisibility");
    },
    async tierHistory(userId) {
      const rows = check(await admin.from("membership_history").select("tier,at").eq("user_id", userId).order("at", { ascending: false }).limit(50), "tierHistory") as { tier: Tier; at: string }[];
      return rows.map((r) => ({ tier: r.tier, at: new Date(r.at) }));
    },
    async addTierHistory(userId, tier) {
      check(await admin.from("membership_history").insert({ user_id: userId, tier }), "addTierHistory");
    },
    async saveFxRates(rates) {
      check(await admin.rpc("set_fx_rates", { p_rates: rates }), "set_fx_rates");
    },
    async takeAiQuota(userId, kind) {
      return check(await admin.rpc("take_ai_quota", { p_user: userId, p_kind: kind }), "take_ai_quota") as number;
    },
    async takeRateLimit(key, windowSeconds) {
      return check(await admin.rpc("take_rate_limit", { p_key: key, p_window_seconds: windowSeconds }), "take_rate_limit") as number;
    },
  };
}
