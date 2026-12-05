import { assert, assertEquals, assertMatch } from "@std/assert";
import { effectiveTier } from "../services/entitlements.ts";
import { setup, sign, type Call } from "./helpers.ts";

/** A small stateful Paystack: plans, transactions, subscriptions. */
function fakePaystack() {
  const plans: { name: string; plan_code: string; amount: number; interval: string; currency: string; id: number }[] = [];
  const tx = new Map<string, { status: string; amount: number; plan: string; metadata: unknown; email: string }>();
  const subs: { subscription_code: string; email_token: string; status: string; next_payment_date: string; plan: { plan_code: string }; customer: { id: number; customer_code: string } }[] = [];
  const disabled: string[] = [];
  const customer = { id: 77, customer_code: "CUS_tola", email: "tola@example.com" };
  const ok = (data: unknown) => ({ json: { status: true, message: "ok", data } });

  const handler = (c: Call) => {
    if (!c.url.startsWith("https://api.paystack.co")) return undefined;
    const path = c.url.slice("https://api.paystack.co".length);
    const b = c.body as Record<string, unknown>;
    if (c.method === "GET" && path.startsWith("/plan")) return ok(plans);
    if (c.method === "POST" && path === "/plan") {
      const p = { ...(b as { name: string; amount: number; interval: string; currency: string }), plan_code: `PLN_${plans.length + 1}`, id: plans.length + 1 };
      plans.push(p);
      return ok(p);
    }
    if (c.method === "POST" && path === "/transaction/initialize") {
      tx.set(b.reference as string, { status: "abandoned", amount: b.amount as number, plan: b.plan as string, metadata: b.metadata, email: b.email as string });
      return ok({ authorization_url: `https://checkout.paystack.com/${b.reference}`, access_code: "acc_1", reference: b.reference });
    }
    if (c.method === "GET" && path.startsWith("/transaction/verify/")) {
      const ref = decodeURIComponent(path.split("/").pop()!);
      const t = tx.get(ref);
      if (!t) return { status: 404, json: { status: false, message: "Transaction reference not found" } };
      return ok({ status: t.status, reference: ref, amount: t.amount, currency: "NGN", paid_at: "2026-12-05T10:00:00.000Z", customer, plan: t.plan, metadata: t.metadata });
    }
    if (c.method === "GET" && path.startsWith("/subscription?")) return ok(subs);
    if (c.method === "POST" && path === "/subscription/disable") {
      disabled.push(b.code as string);
      const s = subs.find((x) => x.subscription_code === b.code);
      if (s) s.status = "non-renewing";
      return ok(null);
    }
    if (c.method === "GET" && path.endsWith("/manage/link")) return ok({ link: "https://paystack.com/manage/xyz" });
    return undefined;
  };

  /** Customer completes checkout: Paystack marks the charge paid and creates the subscription. */
  const pay = (reference: string, next = "2027-01-05T10:00:00.000Z") => {
    const t = tx.get(reference)!;
    t.status = "success";
    const sub = { subscription_code: `SUB_${subs.length + 1}`, email_token: `tok_${subs.length + 1}`, status: "active", next_payment_date: next, plan: { plan_code: t.plan }, customer };
    subs.push(sub);
    return sub;
  };
  return { handler, plans, pay, disabled, customer };
}

Deno.test("Paystack billing", async (s) => {
  const ps = fakePaystack();
  const t = setup({}, ps.handler);
  const { token, id: userId } = t.addUser("tola@example.com");

  const webhook = async (event: string, data: unknown, secretOk = true) => {
    const raw = JSON.stringify({ event, data });
    return t.req("POST", "/v1/billing/webhook", { raw, headers: { "x-paystack-signature": secretOk ? await sign(raw) : await sign(raw, "wrong") } });
  };

  await s.step("lists plans publicly", async () => {
    const r = await t.req("GET", "/v1/billing/plans");
    assertEquals(r.json.plans.map((p: { tier: string; amount: number }) => [p.tier, p.amount]), [["Junior", 0], ["Senior", 3000], ["Manager", 5000], ["Partner", 10000]]);
  });

  let ref = "";
  await s.step("checkout creates the Paystack plans once and starts a subscription transaction", async () => {
    const r = await t.req("POST", "/v1/billing/checkout", { token, body: { tier: "Senior" } });
    assertEquals(r.status, 200, JSON.stringify(r.json));
    ref = r.json.reference;
    assertMatch(ref, /^rf_[a-f0-9]{32}$/);
    assertMatch(r.json.authorizationUrl, /^https:\/\/checkout\.paystack\.com\//);
    assertEquals(ps.plans.map((p) => [p.name, p.amount, p.interval]), [["RAYFOLIO Senior", 300000, "monthly"], ["RAYFOLIO Manager", 500000, "monthly"], ["RAYFOLIO Partner", 1000000, "monthly"]]);
    const init = t.calls.find((c) => c.url.endsWith("/transaction/initialize"))!;
    assertEquals(init.headers.authorization, "Bearer sk_test_fake");
    assertEquals((init.body as { metadata: unknown }).metadata, { user_id: userId, tier: "Senior" });
    assertEquals((init.body as { callback_url: string }).callback_url, "https://rayfolio.test/billing");
    // Plans are cached: a second checkout doesn't create more.
    await t.req("POST", "/v1/billing/checkout", { token, body: { tier: "Senior" } });
    assertEquals(ps.plans.length, 3);
  });

  await s.step("refuses callback URLs off our site", async () => {
    const r = await t.req("POST", "/v1/billing/checkout", { token, body: { tier: "Senior", callbackUrl: "https://evil.example/steal" } });
    assertEquals(r.json.error.code, "invalid_callback");
  });

  await s.step("verify before paying leaves the user on Junior", async () => {
    const r = await t.req("POST", "/v1/billing/verify", { body: { reference: ref } });
    assertEquals(r.json.status, "abandoned");
    assertEquals((await t.req("GET", "/v1/me", { token })).json.plan.tier, "Junior");
    assertEquals((await t.req("POST", "/v1/billing/verify", { body: { reference: "rf_" + "0".repeat(32) } })).status, 404);
  });

  await s.step("after paying, verify (no sign-in needed) activates Senior with Paystack's next date", async () => {
    ps.pay(ref);
    const r = await t.req("POST", "/v1/billing/verify", { body: { reference: ref } });
    assertEquals(r.json, { status: "success", tier: "Senior" });
    const me = (await t.req("GET", "/v1/me", { token })).json;
    assertEquals(me.plan.tier, "Senior");
    assertEquals(me.plan.renews, true);
    assertEquals(me.plan.currentPeriodEnd, "2027-01-05T10:00:00.000Z");
    assertEquals(me.plan.canManage, true);
    // Idempotent.
    assertEquals((await t.req("POST", "/v1/billing/verify", { body: { reference: ref } })).json.status, "success");
  });

  await s.step("webhooks: bad signatures are rejected, duplicates are processed once", async () => {
    assertEquals((await webhook("charge.success", {}, false)).status, 401);
    const data = { subscription_code: "SUB_1", email_token: "tok_1", status: "active", next_payment_date: "2027-01-05T10:00:00.000Z", plan: { plan_code: "PLN_1" }, customer: ps.customer };
    assertEquals((await webhook("subscription.create", data)).json.applied, true);
    assertEquals((await webhook("subscription.create", data)).json.duplicate, true);
  });

  await s.step("a renewal charge extends the paid period", async () => {
    const r = await webhook("charge.success", { status: "success", reference: "renewal_1", amount: 300000, currency: "NGN", paid_at: "2027-01-05T10:00:00.000Z", customer: ps.customer, plan: { plan_code: "PLN_1" } });
    assertEquals(r.json.applied, true, JSON.stringify(r.json));
    // The fake's subscription still says Jan 5, so the period never moves backwards.
    assertEquals((await t.req("GET", "/v1/me", { token })).json.plan.currentPeriodEnd, "2027-01-05T10:00:00.000Z");
  });

  await s.step("failed renewal flags the plan; cancel keeps it until the period ends", async () => {
    await webhook("invoice.payment_failed", { subscription: { subscription_code: "SUB_1" }, customer: ps.customer });
    assertEquals((await t.req("GET", "/v1/me", { token })).json.plan.status, "attention");
    const c = await t.req("POST", "/v1/billing/cancel", { token });
    assertEquals(c.status, 200, JSON.stringify(c.json));
    assertEquals(ps.disabled, ["SUB_1"]);
    assertEquals(c.json.plan.tier, "Senior");
    assertEquals(c.json.plan.renews, false);
    assertEquals((await t.req("POST", "/v1/billing/cancel", { token })).status, 409);
    assertEquals((await t.req("GET", "/v1/billing/manage", { token })).json.url, "https://paystack.com/manage/xyz");
  });

  await s.step("upgrading to Manager stops billing the old subscription", async () => {
    const r = await t.req("POST", "/v1/billing/checkout", { token, body: { tier: "Manager" } });
    const sub = ps.pay(r.json.reference, "2027-01-06T10:00:00.000Z");
    // Pretend the old one was still renewing.
    await webhook("subscription.create", { subscription_code: "SUB_1", email_token: "tok_1", status: "active", next_payment_date: "2027-01-05T10:00:00.000Z", plan: { plan_code: "PLN_1" }, customer: ps.customer, _again: 1 });
    ps.disabled.length = 0;
    assertEquals((await t.req("POST", "/v1/billing/verify", { body: { reference: r.json.reference } })).json.tier, "Manager");
    assertEquals(ps.disabled, ["SUB_1"]);
    const me = (await t.req("GET", "/v1/me", { token })).json.plan;
    assertEquals(me.tier, "Manager");
    assertEquals(me.currentPeriodEnd, sub.next_payment_date);
    assertEquals((await t.req("POST", "/v1/billing/checkout", { token, body: { tier: "Manager" } })).json.error.code, "already_subscribed");
  });

  await s.step("a charge below the plan price is not applied", async () => {
    const r = await webhook("charge.success", { status: "success", reference: "cheap_1", amount: 100, currency: "NGN", customer: ps.customer, plan: { plan_code: "PLN_3" } });
    assertEquals(r.json.reason, "amount_mismatch");
  });

  await s.step("entitlement runs out after the paid period (plus grace for active plans)", () => {
    const base = {};
    const end = new Date("2027-01-05T00:00:00Z");
    assertEquals(effectiveTier({ ...base, tier: "Senior" as const, status: "non-renewing", currentPeriodEnd: end }, new Date("2027-01-04T00:00:00Z")), "Senior");
    assertEquals(effectiveTier({ ...base, tier: "Senior" as const, status: "non-renewing", currentPeriodEnd: end }, new Date("2027-01-06T00:00:00Z")), "Junior");
    assertEquals(effectiveTier({ ...base, tier: "Senior" as const, status: "active", currentPeriodEnd: end }, new Date("2027-01-07T00:00:00Z")), "Senior");
    assertEquals(effectiveTier({ ...base, tier: "Senior" as const, status: "active", currentPeriodEnd: end }, new Date("2027-01-09T00:00:00Z")), "Junior");
    assertEquals(effectiveTier(undefined), "Junior");
  });

  await s.step("billing off: clear error", async () => {
    const off = setup({ PAYSTACK_SECRET_KEY: "" });
    const { token } = off.addUser("o@example.com");
    const r = await off.req("POST", "/v1/billing/checkout", { token, body: { tier: "Senior" } });
    assertEquals(r.status, 503);
    assertEquals(r.json.error.code, "billing_unavailable");
  });
});
