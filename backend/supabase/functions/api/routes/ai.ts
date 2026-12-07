import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../context.ts";
import type { Store } from "../store.ts";
import { requireUser } from "../lib/auth.ts";
import { rateLimit } from "../lib/ratelimit.ts";
import { ApiError } from "../lib/errors.ts";
import { body } from "../lib/validate.ts";
import { coachWithGrok } from "../services/coach.ts";
import { planOf } from "../services/entitlements.ts";
import { AiError } from "../services/grok.ts";
import { planWithGrok } from "../services/planner.ts";
import { AI_LIMITS, BUDGET_CAP } from "../services/plans.ts";

const money = z.number().finite().min(0).max(1e12);
const str = (max: number) => z.string().trim().max(max);

const PlanReq = z.object({
  budget: z.number().finite().positive().max(1e11),
  currency: z.string().regex(/^[A-Z]{3}$/),
  occupation: str(80).min(1),
  activities: z.array(str(40)).max(13).optional(),
  businessType: str(160).optional(),
  context: z.array(str(80)).max(12).optional(),
  notes: str(500).optional(),
  account: z.object({ name: str(60), kind: z.enum(["Personal", "Business"]) }).optional(),
  otherAccounts: z
    .array(
      z.object({
        name: str(60),
        kind: z.enum(["Personal", "Business"]),
        occupation: str(80),
        currency: z.string().regex(/^[A-Z]{3}$/),
        budget: money,
        wallets: z.array(str(40)).max(12),
      }),
    )
    .max(8)
    .optional(),
});

const CoachReq = z.object({
  message: str(600).min(1),
  history: z.array(z.object({ who: z.enum(["me", "ai"]), text: str(1500) })).max(20).default([]),
  snapshot: z.object({
    accountName: str(60),
    currency: z.string().regex(/^[A-Z]{3}$/),
    occupation: str(80),
    budget: money,
    mainWallet: z.number().finite(),
    score: z.number().min(0).max(100),
    pillars: z.array(z.object({ label: str(40), value: z.number(), max: z.number() })).max(10),
    wallets: z.array(z.object({ name: str(40), planned: money, balance: z.number().finite() })).max(40),
    goals: z.array(z.object({ name: str(40), target: money, saved: money, frequency: str(20) })).max(20),
    spendingByCategory: z.array(z.object({ category: str(40), amount: money })).max(20),
    kind: z.enum(["Personal", "Business"]).optional(),
    otherProfiles: z.array(z.object({ name: str(60), kind: z.enum(["Personal", "Business"]) })).max(10).optional(),
  }),
});

const aiFailure = (e: unknown): never => {
  if (e instanceof AiError) throw new ApiError(e.status === 503 ? 503 : 502, "ai_unavailable", e.message);
  throw e;
};

/** Counts one AI request for today and refuses past the plan's daily limit. */
async function quota(store: Store, userId: string, kind: "plan" | "coach", limit: number) {
  const used = await store.takeAiQuota(userId, kind);
  if (used > limit) {
    throw new ApiError(429, "ai_limit", kind === "coach" ? `You've used today's ${limit} coach messages. Upgrade for more, or come back tomorrow.` : "You've reached today's limit for AI plans. Try again tomorrow.", { limit });
  }
  return { used, limit };
}

export const ai = new Hono<AppEnv>()
  .use(requireUser)
  // Short bursts on top of the daily limits keep scripted abuse (and AI costs) in check.
  .post("/plan", rateLimit("ai-plan", 6, 60, "user"), async (c) => {
    const input = await body(c, PlanReq);
    const { store } = c.var.deps;
    const { tier } = await planOf(store, c.var.user.id);
    await quota(store, c.var.user.id, "plan", AI_LIMITS[tier].plan);
    const plan = await planWithGrok(c.var.deps, input).catch(aiFailure);
    return c.json(plan);
  })

  .post("/coach", rateLimit("ai-coach", 12, 60, "user"), async (c) => {
    const input = await body(c, CoachReq);
    const { store } = c.var.deps;
    const [{ tier }, profile] = await Promise.all([planOf(store, c.var.user.id), store.getProfile(c.var.user.id)]);
    const q = await quota(store, c.var.user.id, "coach", AI_LIMITS[tier].coach);
    const cap = BUDGET_CAP[tier];
    const plan = { tier, allocationLimit: Number.isFinite(cap) ? cap : null };
    const { reply, actions } = await coachWithGrok(c.var.deps, { ...input, firstName: profile?.firstName || "there", plan }).catch(aiFailure);
    return c.json({ reply, actions, remaining: Math.max(0, q.limit - q.used) });
  });
