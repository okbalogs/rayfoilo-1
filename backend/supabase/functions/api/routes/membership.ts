import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context.ts";
import type { Store } from "../store.ts";
import { requireUser } from "../lib/auth.ts";
import { ApiError } from "../lib/errors.ts";
import { rateLimit } from "../lib/ratelimit.ts";
import { body } from "../lib/validate.ts";
import { planOf } from "../services/entitlements.ts";
import { TITLES, type Tier } from "../services/plans.ts";

/*
 * RAYFOLIO Membership ID and card (the last onboarding step). The ID is made only by the
 * database (claim_membership); the title always follows the plan the server sees as active.
 */

/** The member's card data, recording a plan change in the history when there is one. */
async function cardFor(store: Store, userId: string) {
  const m = await store.getMembership(userId);
  if (!m) return null;
  const [{ tier }, profile, history] = await Promise.all([planOf(store, userId), store.getProfile(userId), store.tierHistory(userId)]);
  let hist = history;
  if (hist[0]?.tier !== tier) {
    await store.addTierHistory(userId, tier);
    hist = [{ tier, at: new Date() }, ...history];
  }
  return {
    memberId: m.memberId,
    name: [profile?.firstName, profile?.lastName].filter(Boolean).join(" ").trim() || "RAYFOLIO member",
    tier,
    title: TITLES[tier],
    memberSince: m.createdAt.toISOString(),
    publicVerify: m.publicVerify,
    history: hist.map((h) => ({ tier: h.tier, title: TITLES[h.tier], at: h.at.toISOString() })),
  };
}

export const membership = new Hono<AppEnv>()
  .use(requireUser)
  .get("/", async (c) => c.json({ membership: await cardFor(c.var.deps.store, c.var.user.id) }))

  /** Makes the Membership ID the first time; afterwards returns the same one. */
  .post("/", rateLimit("membership", 10, 3600, "user"), async (c) => {
    const { store } = c.var.deps;
    const { tier } = await planOf(store, c.var.user.id);
    await store.claimMembership(c.var.user.id, tier);
    return c.json({ membership: await cardFor(store, c.var.user.id) });
  })

  .patch("/", async (c) => {
    const { publicVerify } = await body(c, z.object({ publicVerify: z.boolean() }));
    const { store } = c.var.deps;
    if (!(await store.getMembership(c.var.user.id))) throw new ApiError(404, "no_membership", "You don't have a Membership ID yet.");
    await store.setMembershipVisibility(c.var.user.id, publicVerify);
    return c.json({ membership: await cardFor(store, c.var.user.id) });
  });

const MEMBER_ID = /^RF-\d{4}-[A-HJ-NP-Z2-9]{6}$/;

/**
 * Public check behind the card's QR code. Shows that the membership is real and nothing
 * else: first name and last initial, plan, title, member since. Never balances, wallets,
 * transactions, email or phone. Members can switch it off.
 */
export const verify = new Hono<AppEnv>().get("/:memberId", rateLimit("verify", 30, 60, "ip"), async (c) => {
  const id = c.req.param("memberId").trim().toUpperCase();
  const notFound = new ApiError(404, "not_found", "No public RAYFOLIO membership matches this ID.");
  if (!MEMBER_ID.test(id)) throw notFound;
  const { store } = c.var.deps;
  const m = await store.findMembership(id);
  if (!m || !m.publicVerify) throw notFound;
  const [{ tier }, profile] = await Promise.all([planOf(store, m.userId), store.getProfile(m.userId)]);
  const first = profile?.firstName?.trim() || "RAYFOLIO";
  const initial = profile?.lastName?.trim()?.[0];
  return c.json({
    memberId: m.memberId,
    name: initial ? `${first} ${initial.toUpperCase()}.` : first,
    tier: tier as Tier,
    title: TITLES[tier],
    memberSince: m.createdAt.toISOString().slice(0, 10),
    valid: true,
  });
});
