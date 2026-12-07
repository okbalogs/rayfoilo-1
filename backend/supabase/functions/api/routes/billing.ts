import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context.ts";
import { requireUser } from "../lib/auth.ts";
import { rateLimit } from "../lib/ratelimit.ts";
import { sha256 } from "../lib/crypto.ts";
import { ApiError } from "../lib/errors.ts";
import { body } from "../lib/validate.ts";
import { applyCharge, applySubscriptionEvent } from "../services/billing.ts";
import { planOf } from "../services/entitlements.ts";
import { paystack, validSignature, type PsTransaction } from "../services/paystack.ts";
import { BUDGET_CAP, PAID_TIERS, PRICES } from "../services/plans.ts";
import { allowedOrigins } from "../lib/origins.ts";

export const billing = new Hono<AppEnv>()
  .get("/plans", (c) =>
    c.json({
      currency: "NGN",
      plans: [
        { tier: "Junior", amount: 0, budgetCap: BUDGET_CAP.Junior },
        ...PAID_TIERS.map((tier) => ({ tier, amount: PRICES[tier] / 100, interval: "monthly", budgetCap: Number.isFinite(BUDGET_CAP[tier]) ? BUDGET_CAP[tier] : null })),
      ],
    }),
  )

  /** Starts a Paystack checkout for a monthly plan. The app opens `authorizationUrl`. */
  .post("/checkout", requireUser, rateLimit("checkout", 10, 600, "user"), async (c) => {
    const input = await body(c, z.object({ tier: z.enum(PAID_TIERS as [string, ...string[]]), callbackUrl: z.string().url().optional() }));
    const tier = input.tier as (typeof PAID_TIERS)[number];
    const { store, env } = c.var.deps;
    const user = c.var.user;
    const current = await planOf(store, user.id);
    if (current.tier === tier && current.renews) throw new ApiError(409, "already_subscribed", `You're already on ${tier}.`);

    // Only send people back to our own site or app.
    const callbackUrl = input.callbackUrl ?? `${env.APP_URL.replace(/\/$/, "")}/billing`;
    if (!allowedOrigins(env).includes(new URL(callbackUrl).origin)) throw new ApiError(400, "invalid_callback", "callbackUrl must be on the RAYFOLIO site.");

    const ps = paystack(c.var.deps);
    const plan = (await ps.planCodes())[tier];
    const reference = `rf_${crypto.randomUUID().replace(/-/g, "")}`;
    await store.insertPayment({ reference, userId: user.id, tier, amount: PRICES[tier] });
    const init = await ps.initialize({ email: user.email, amount: PRICES[tier], plan, reference, callbackUrl, metadata: { user_id: user.id, tier } });
    return c.json({ authorizationUrl: init.authorization_url, accessCode: init.access_code, reference });
  })

  /**
   * Called when the customer lands back from Paystack. Public on purpose: the
   * browser that finishes checkout may not be signed in (e.g. the app opened the
   * system browser). It only ever confirms our own references with Paystack.
   */
  .post("/verify", rateLimit("verify", 30, 60), async (c) => {
    const { reference } = await body(c, z.object({ reference: z.string().regex(/^rf_[a-f0-9]{32}$/) }));
    const { store } = c.var.deps;
    const payment = await store.getPayment(reference);
    if (!payment) throw new ApiError(404, "unknown_reference", "We couldn't find that payment.");
    if (payment.status === "success") return c.json({ status: "success", tier: payment.tier });

    const tx = await paystack(c.var.deps).verify(reference);
    if (tx.status === "success") {
      const r = await applyCharge(c.var.deps, tx);
      if (!r.applied) throw new ApiError(402, "payment_not_applied", "The payment didn't match the plan. Contact support with your reference.", { reason: r.reason });
      return c.json({ status: "success", tier: r.tier });
    }
    if (tx.status === "failed" || tx.status === "abandoned") await store.updatePayment(reference, { status: tx.status });
    return c.json({ status: tx.status });
  })

  /** Stops renewal. The plan stays until the end of the paid month. */
  .post("/cancel", requireUser, rateLimit("cancel", 10, 600, "user"), async (c) => {
    const { store } = c.var.deps;
    const sub = await store.getSubscription(c.var.user.id);
    if (!sub?.subscriptionCode || !sub.emailToken || (sub.status !== "active" && sub.status !== "attention")) throw new ApiError(409, "no_subscription", "You don't have a plan that renews.");
    await paystack(c.var.deps).disableSubscription(sub.subscriptionCode, sub.emailToken);
    await store.updateSubscription(c.var.user.id, { status: "non-renewing" });
    return c.json({ plan: await planOf(store, c.var.user.id) });
  })

  /** A Paystack page where the customer can update their card. */
  .get("/manage", requireUser, rateLimit("manage", 20, 600, "user"), async (c) => {
    const sub = await c.var.deps.store.getSubscription(c.var.user.id);
    if (!sub?.subscriptionCode) throw new ApiError(409, "no_subscription", "You don't have a paid plan.");
    const { link } = await paystack(c.var.deps).manageLink(sub.subscriptionCode);
    return c.json({ url: link });
  })

  /** Paystack webhooks. Dashboard URL: https://<project>.supabase.co/functions/v1/api/v1/billing/webhook */
  .post("/webhook", async (c) => {
    const { env, store } = c.var.deps;
    const raw = await c.req.text();
    if (!(await validSignature(env.PAYSTACK_SECRET_KEY, raw, c.req.header("x-paystack-signature")))) throw new ApiError(401, "bad_signature", "Invalid signature.");
    let payload: { event?: string; data?: Record<string, unknown> };
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new ApiError(400, "invalid_json", "Invalid JSON.");
    }
    const event = payload.event ?? "unknown";
    const id = await sha256(raw);
    if (!(await store.recordWebhook(id, event))) return c.json({ ok: true, duplicate: true });

    try {
      const data = payload.data ?? {};
      const result =
        event === "charge.success"
          ? await applyCharge(c.var.deps, data as unknown as PsTransaction)
          : event.startsWith("subscription.") || event.startsWith("invoice.")
            ? await applySubscriptionEvent(c.var.deps, event, data)
            : { applied: false, reason: "ignored" };
      return c.json({ ok: true, ...result });
    } catch (e) {
      // Let Paystack retry: forget we saw it.
      await store.forgetWebhook(id);
      throw e;
    }
  });
