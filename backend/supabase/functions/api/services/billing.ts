import type { Deps } from "../context.ts";
import type { Subscription } from "../store.ts";
import { isPaidTier, PRICES, type PaidTier } from "./plans.ts";
import { paystack, type PsSubscription, type PsTransaction } from "./paystack.ts";

/*
 * Turns Paystack's view of a payment or subscription into our subscription
 * row. Both the redirect-back verify call and webhooks go through here, in any
 * order and any number of times, so every step is idempotent.
 */
const MONTH_MS = 31 * 24 * 3600 * 1000;

const meta = (m: unknown): Record<string, unknown> => {
  if (typeof m === "string") {
    try {
      return JSON.parse(m) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return m && typeof m === "object" ? (m as Record<string, unknown>) : {};
};
const planCodeOf = (t: PsTransaction) => (typeof t.plan === "string" ? t.plan : t.plan?.plan_code) || t.plan_object?.plan_code || undefined;
const date = (s: string | null | undefined) => (s ? new Date(s) : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findUser(deps: Deps, hint: { userId?: unknown; customerCode?: string; subscriptionCode?: string; email?: string }) {
  const { store } = deps;
  if (typeof hint.userId === "string" && UUID.test(hint.userId) && (await store.getProfile(hint.userId))) return hint.userId;
  const bySub = await store.findSubscriptionUser({ customerCode: hint.customerCode, subscriptionCode: hint.subscriptionCode });
  if (bySub) return bySub;
  return hint.email ? await store.userIdByEmail(hint.email) : undefined;
}

/** A successful charge: the first payment of a plan or a monthly renewal. */
export async function applyCharge(deps: Deps, tx: PsTransaction) {
  if (tx.status !== "success") return { applied: false as const, reason: tx.status };
  const ps = paystack(deps);
  const { store } = deps;
  const m = meta(tx.metadata);
  const payment = await store.getPayment(tx.reference);

  const tier: PaidTier | undefined = (await ps.tierForPlan(planCodeOf(tx))) ?? (isPaidTier(m.tier) ? m.tier : undefined) ?? (payment && isPaidTier(payment.tier) ? payment.tier : undefined);
  if (!tier) return { applied: false as const, reason: "unknown_plan" };
  if (tx.currency !== "NGN" || tx.amount < PRICES[tier]) return { applied: false as const, reason: "amount_mismatch" };

  const userId = payment?.userId ?? (await findUser(deps, { userId: m.user_id, customerCode: tx.customer?.customer_code, email: tx.customer?.email }));
  if (!userId) return { applied: false as const, reason: "unknown_user" };

  const paidAt = date(tx.paid_at) ?? new Date();
  if (payment) await store.updatePayment(tx.reference, { status: "success", paidAt });
  else await store.insertPayment({ reference: tx.reference, userId, tier, amount: tx.amount, currency: tx.currency, status: "success", paidAt });

  // Prefer Paystack's own next billing date when the subscription already exists.
  let sub: PsSubscription | undefined;
  const planCode = (await ps.planCodes())[tier];
  const customer = tx.customer?.id ?? tx.customer?.customer_code;
  if (customer) {
    sub = (await ps.subscriptionsFor(customer).catch(() => []))
      .filter((s) => s.plan?.plan_code === planCode && (s.status === "active" || s.status === "non-renewing"))
      .sort((a, b) => (date(b.next_payment_date)?.getTime() ?? 0) - (date(a.next_payment_date)?.getTime() ?? 0))[0];
  }
  const periodEnd = date(sub?.next_payment_date) ?? new Date(paidAt.getTime() + MONTH_MS);

  const existing = await store.getSubscription(userId);
  // Never move a paid period backwards (webhooks can arrive out of order).
  const end = existing?.tier === tier && existing.currentPeriodEnd && existing.currentPeriodEnd > periodEnd ? existing.currentPeriodEnd : periodEnd;
  await store.upsertSubscription({
    userId,
    tier,
    status: "active",
    planCode,
    customerCode: tx.customer?.customer_code ?? existing?.customerCode ?? null,
    subscriptionCode: sub?.subscription_code ?? (existing?.tier === tier ? existing.subscriptionCode : null),
    emailToken: sub?.email_token ?? (existing?.tier === tier ? existing.emailToken : null),
    currentPeriodEnd: end,
  });
  if (sub) await retireOldSubscription(deps, existing, sub.subscription_code);
  return { applied: true as const, tier, userId };
}

/** Moving to another plan: stop billing the previous subscription. */
async function retireOldSubscription(deps: Deps, previous: Subscription | undefined, newCode: string) {
  if (!previous?.subscriptionCode || previous.subscriptionCode === newCode || !previous.emailToken) return;
  if (previous.status !== "active" && previous.status !== "attention") return;
  await paystack(deps)
    .disableSubscription(previous.subscriptionCode, previous.emailToken)
    .catch((e) => console.error("Could not disable previous subscription", previous.subscriptionCode, e));
}

/** subscription.create / not_renew / disable, invoice.* */
export async function applySubscriptionEvent(deps: Deps, event: string, data: Record<string, unknown>) {
  const { store } = deps;
  const ps = paystack(deps);
  const s = (event.startsWith("invoice.") ? data.subscription : data) as PsSubscription | undefined;
  const customer = (data.customer ?? s?.customer) as PsSubscription["customer"];
  if (!s?.subscription_code) return { applied: false as const, reason: "no_subscription" };

  const userId = await findUser(deps, { subscriptionCode: s.subscription_code, customerCode: customer?.customer_code, email: customer?.email });
  if (!userId) return { applied: false as const, reason: "unknown_user" };
  const existing = await store.getSubscription(userId);

  if (event === "subscription.create") {
    const tier = await ps.tierForPlan(s.plan?.plan_code);
    if (!tier) return { applied: false as const, reason: "unknown_plan" };
    await store.upsertSubscription({
      userId,
      tier,
      status: "active",
      planCode: s.plan!.plan_code!,
      customerCode: customer?.customer_code ?? existing?.customerCode ?? null,
      subscriptionCode: s.subscription_code,
      emailToken: s.email_token ?? null,
      currentPeriodEnd: date(s.next_payment_date) ?? existing?.currentPeriodEnd ?? new Date(Date.now() + MONTH_MS),
    });
    await retireOldSubscription(deps, existing, s.subscription_code);
    return { applied: true as const, tier, userId };
  }

  // The rest only concern the subscription we currently track.
  if (!existing || existing.subscriptionCode !== s.subscription_code) return { applied: false as const, reason: "not_current" };
  const status: Subscription["status"] | null =
    event === "subscription.not_renew" ? "non-renewing" : event === "subscription.disable" ? "cancelled" : event === "invoice.payment_failed" ? "attention" : event === "invoice.update" && (data.paid === true || data.status === "success") ? "active" : null;
  if (!status) return { applied: false as const, reason: "ignored" };
  const next = date(s.next_payment_date);
  await store.updateSubscription(userId, { status, ...(status === "active" && next && (!existing.currentPeriodEnd || next > existing.currentPeriodEnd) ? { currentPeriodEnd: next } : {}) });
  return { applied: true as const, userId, status };
}
