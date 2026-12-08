/*
 * Plan tiers. Prices and caps match the app's pricing table (web/src/lib/plans.ts).
 * Amounts are in kobo, as Paystack expects.
 */
export const TIERS = ["Junior", "Senior", "Manager", "Partner"] as const;
export type Tier = (typeof TIERS)[number];
export type PaidTier = Exclude<Tier, "Junior">;
export const PAID_TIERS: PaidTier[] = ["Senior", "Manager", "Partner"];

export const PRICES: Record<PaidTier, number> = { Senior: 300_000, Manager: 500_000, Partner: 1_000_000 };

/** Largest monthly budget each plan may allocate (in NGN). */
export const BUDGET_CAP: Record<Tier, number> = { Junior: 500_000, Senior: 10_000_000, Manager: 100_000_000, Partner: Number.POSITIVE_INFINITY };

/** AI requests per user per day. Junior is "Basic RF AI", paid plans "Advanced". */
export const AI_LIMITS: Record<Tier, { plan: number; coach: number }> = {
  Junior: { plan: 10, coach: 20 },
  Senior: { plan: 30, coach: 200 },
  Manager: { plan: 60, coach: 500 },
  Partner: { plan: 100, coach: 1000 },
};

export const isPaidTier = (t: unknown): t is PaidTier => typeof t === "string" && (PAID_TIERS as string[]).includes(t);

/** Membership titles on the card (master AI script, section 16C); they follow the active plan. */
export const TITLES: Record<Tier, string> = { Junior: "The Rising Star", Senior: "The Achiever", Manager: "The Strategist", Partner: "The Legacy Member" };
